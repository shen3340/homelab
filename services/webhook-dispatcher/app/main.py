# region Libraries

import asyncio
import hashlib
import hmac
import json
import logging
import os
from collections import deque
from typing import Any

import httpx
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Request

# endregion


# region Config

GITHUB_WEBHOOK_SECRET = os.environ["GITHUB_WEBHOOK_SECRET"]
GITHUB_REPOSITORY = os.getenv("GITHUB_REPOSITORY", "shen3340/homelab")
GITHUB_BRANCH = os.getenv("GITHUB_BRANCH", "refs/heads/main")
GITHUB_BRANCHES = {
    branch.strip()
    for branch in os.getenv("GITHUB_BRANCHES", GITHUB_BRANCH).split(",")
    if branch.strip()
}

PORTAINER_URL = os.environ["PORTAINER_URL"].rstrip("/")
PORTAINER_API_KEY = os.environ["PORTAINER_API_KEY"]

PORTAINER_TIMEOUT = float(os.getenv("PORTAINER_TIMEOUT", "10"))
MAX_PROCESSED_DELIVERIES = int(os.getenv("MAX_PROCESSED_DELIVERIES", "1000"))

CFBR_DEPLOYMENT_SECRET = os.environ["CFBR_DEPLOYMENT_SECRET"]
CFBR_STACK_NAME = os.getenv("CFBR_STACK_NAME", "cfbr")

processed_deliveries: set[str] = set()
processed_delivery_order: deque[str] = deque()

# endregion


# region Logging

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)

logger = logging.getLogger("webhook-dispatcher")

# endregion


# region FastAPI

app = FastAPI(
    title="Homelab GitOps Webhook Dispatcher",
    docs_url="/docs",
    redoc_url="/redoc",
)

# endregion


# region Helpers


def verify_cfbr_deployment_key(provided_key: str | None) -> bool:
    """Validate the shared secret used by the CFBR deployment workflow."""

    if not provided_key:
        return False

    return hmac.compare_digest(
        CFBR_DEPLOYMENT_SECRET,
        provided_key,
    )


def verify_signature(payload: bytes, signature: str | None) -> bool:
    """Validate GitHub X-Hub-Signature-256."""

    if not signature:
        return False

    if not signature.startswith("sha256="):
        return False

    expected = hmac.new(
        GITHUB_WEBHOOK_SECRET.encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()

    provided = signature.removeprefix("sha256=")

    return hmac.compare_digest(expected, provided)


def extract_changed_paths(payload: dict[str, Any]) -> set[str]:
    """Collect added, modified, and removed paths across all commits."""

    paths: set[str] = set()

    for commit in payload.get("commits", []):
        for key in ("added", "modified", "removed"):
            for path in commit.get(key, []):
                if isinstance(path, str):
                    paths.add(path)

    return paths


def get_affected_stacks(paths: set[str], ref: str) -> set[str]:
    """
    Map changed paths to stacks according to the branch that owns them.

    The homepage stack tracks the homepage branch. Existing infrastructure
    stacks continue tracking main, so homepage feature work must never trigger
    redeploys of unrelated stacks such as the Discord bot.
    """

    stacks: set[str] = set()

    if ref == "refs/heads/homepage":
        if any(
            path.startswith("app/") or path in {"package.json", ".dockerignore"}
            for path in paths
        ):
            stacks.add("homepage")
        return stacks

    if ref != "refs/heads/main":
        return stacks

    managed_roots = {"stacks", "services"}

    for path in paths:
        parts = path.split("/")

        if len(parts) < 2 or parts[0] not in managed_roots:
            continue

        stack_name = parts[1].strip()

        if stack_name:
            stacks.add(stack_name)

    return stacks


def is_duplicate_delivery(delivery_id: str) -> bool:
    """Return True if delivery was already processed."""

    if delivery_id in processed_deliveries:
        return True

    processed_deliveries.add(delivery_id)
    processed_delivery_order.append(delivery_id)

    while len(processed_delivery_order) > MAX_PROCESSED_DELIVERIES:
        oldest = processed_delivery_order.popleft()
        processed_deliveries.discard(oldest)

    return False


async def get_portainer_stacks(
    client: httpx.AsyncClient,
) -> list[dict[str, Any]]:
    """Retrieve stacks from Portainer."""

    response = await client.get(
        f"{PORTAINER_URL}/api/stacks",
    )

    if response.status_code != 200:
        logger.error(
            "Portainer stack discovery failed status=%s response=%s",
            response.status_code,
            response.text[:500],
        )

        response.raise_for_status()

    stacks = response.json()

    if not isinstance(stacks, list):
        raise TypeError("Portainer /api/stacks returned unexpected data")

    logger.info(
        "Discovered Portainer stacks count=%s",
        len(stacks),
    )

    return stacks


def find_portainer_stack(
    stacks: list[dict[str, Any]],
    stack_name: str,
) -> dict[str, Any] | None:
    """Find a Portainer stack from an already retrieved stack list."""

    return next(
        (stack for stack in stacks if stack.get("Name") == stack_name),
        None,
    )


async def redeploy_portainer_stack(
    client: httpx.AsyncClient,
    stack: dict[str, Any],
    max_attempts: int = 3,
) -> bool:
    """Pull latest Git state and redeploy a Portainer Git stack."""

    stack_id = stack.get("Id")
    stack_name = stack.get("Name")
    endpoint_id = stack.get("EndpointId")

    if not stack_id:
        logger.error(
            "Portainer stack missing ID stack=%s",
            stack_name,
        )
        return False

    if not endpoint_id:
        logger.error(
            "Portainer stack missing endpoint ID stack=%s id=%s",
            stack_name,
            stack_id,
        )
        return False

    git_config = stack.get("GitConfig")

    if not git_config:
        logger.warning(
            "Stack is not Git-backed stack=%s id=%s",
            stack_name,
            stack_id,
        )
        return False

    url = f"{PORTAINER_URL}/api/stacks/{stack_id}/git/redeploy?endpointId={endpoint_id}"

    payload = {
        "repullImageAndRedeploy": True,
        "prune": False,
    }

    delays = [0, 1, 3]

    for attempt in range(1, max_attempts + 1):
        logger.info(
            "Redeploying Portainer stack=%s id=%s endpoint=%s attempt=%s/%s",
            stack_name,
            stack_id,
            endpoint_id,
            attempt,
            max_attempts,
        )

        try:
            response = await client.put(
                url,
                json=payload,
            )

            if 200 <= response.status_code < 300:
                logger.info(
                    "Portainer redeploy succeeded stack=%s id=%s status=%s",
                    stack_name,
                    stack_id,
                    response.status_code,
                )
                return True

            logger.warning(
                "Portainer redeploy failed "
                "stack=%s id=%s attempt=%s/%s "
                "status=%s response=%s",
                stack_name,
                stack_id,
                attempt,
                max_attempts,
                response.status_code,
                response.text[:500],
            )

        except httpx.RequestError as exc:
            logger.warning(
                "Portainer redeploy request failed "
                "stack=%s id=%s attempt=%s/%s "
                "error=%s detail=%s",
                stack_name,
                stack_id,
                attempt,
                max_attempts,
                type(exc).__name__,
                str(exc),
            )

        if attempt < max_attempts:
            delay = delays[attempt]

            logger.info(
                "Retrying Portainer stack=%s in %s seconds",
                stack_name,
                delay,
            )

            await asyncio.sleep(delay)

    logger.error(
        "Portainer redeploy permanently failed stack=%s id=%s attempts=%s",
        stack_name,
        stack_id,
        max_attempts,
    )

    return False


async def deploy_stack_by_name(stack_name: str) -> bool:
    """Find a Portainer stack by name and repull/redeploy it."""

    headers = {
        "X-API-Key": PORTAINER_API_KEY,
        "Accept": "application/json",
    }

    async with httpx.AsyncClient(
        timeout=PORTAINER_TIMEOUT,
        follow_redirects=False,
        verify=False,
        headers=headers,
    ) as client:
        stacks = await get_portainer_stacks(client)

        stack = find_portainer_stack(
            stacks=stacks,
            stack_name=stack_name,
        )

        if not stack:
            logger.warning(
                "No Portainer stack found stack=%s",
                stack_name,
            )
            return False

        if not stack.get("GitConfig"):
            logger.warning(
                "Portainer stack is not Git-backed stack=%s id=%s",
                stack_name,
                stack.get("Id"),
            )
            return False

        return await redeploy_portainer_stack(
            client=client,
            stack=stack,
        )


async def process_github_deployments(
    affected_stacks: set[str],
    delivery_id: str,
    commit_sha: str,
) -> None:
    """Deploy all affected Portainer stacks concurrently."""

    headers = {
        "X-API-Key": PORTAINER_API_KEY,
        "Accept": "application/json",
    }

    triggered: list[str] = []
    failed: list[str] = []
    unregistered: list[str] = []

    async with httpx.AsyncClient(
        timeout=PORTAINER_TIMEOUT,
        follow_redirects=False,
        verify=False,
        headers=headers,
    ) as client:
        # Fetch Portainer stacks once.
        stacks = await get_portainer_stacks(client)

        async def deploy_one(stack_name: str) -> None:
            try:
                stack = find_portainer_stack(
                    stacks=stacks,
                    stack_name=stack_name,
                )

                if not stack:
                    logger.warning(
                        "No Portainer stack found stack=%s",
                        stack_name,
                    )
                    unregistered.append(stack_name)
                    return

                if not stack.get("GitConfig"):
                    logger.warning(
                        "Portainer stack is not Git-backed stack=%s id=%s",
                        stack_name,
                        stack.get("Id"),
                    )
                    failed.append(stack_name)
                    return

                success = await redeploy_portainer_stack(
                    client=client,
                    stack=stack,
                )

                if success:
                    triggered.append(stack_name)
                else:
                    failed.append(stack_name)

            except Exception:
                logger.exception(
                    "Unexpected deployment error stack=%s",
                    stack_name,
                )
                failed.append(stack_name)

        # Deploy every affected stack concurrently.
        await asyncio.gather(
            *[deploy_one(stack_name) for stack_name in sorted(affected_stacks)]
        )

    logger.info(
        "Background deployment complete "
        "delivery=%s commit=%s triggered=%s failed=%s unregistered=%s",
        delivery_id,
        commit_sha,
        sorted(triggered),
        sorted(failed),
        sorted(unregistered),
    )


# endregion


# region Routes


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "healthy"}


@app.post("/webhook/github")
async def github_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_github_event: str | None = Header(default=None),
    x_github_delivery: str | None = Header(default=None),
    x_hub_signature_256: str | None = Header(default=None),
) -> dict[str, Any]:
    body = await request.body()

    if not x_github_delivery:
        logger.warning("Missing GitHub delivery ID")
        raise HTTPException(
            status_code=400,
            detail="Missing delivery ID",
        )

    delivery_id = x_github_delivery

    logger.info(
        "Received GitHub webhook delivery=%s event=%s",
        delivery_id,
        x_github_event,
    )

    if not verify_signature(body, x_hub_signature_256):
        logger.warning(
            "Invalid GitHub signature delivery=%s",
            delivery_id,
        )
        raise HTTPException(
            status_code=403,
            detail="Invalid signature",
        )

    if is_duplicate_delivery(delivery_id):
        logger.info(
            "Ignoring duplicate GitHub delivery=%s",
            delivery_id,
        )

        return {
            "status": "ignored",
            "reason": "duplicate_delivery",
            "delivery_id": delivery_id,
        }

    if x_github_event != "push":
        logger.info(
            "Ignoring GitHub event delivery=%s event=%s",
            delivery_id,
            x_github_event,
        )

        return {
            "status": "ignored",
            "reason": "unsupported_event",
        }

    try:
        payload: dict[str, Any] = json.loads(body)
    except json.JSONDecodeError:
        logger.warning(
            "Invalid JSON delivery=%s",
            delivery_id,
        )
        raise HTTPException(
            status_code=400,
            detail="Invalid JSON",
        )

    repository = payload.get("repository", {}).get("full_name")

    if repository != GITHUB_REPOSITORY:
        logger.warning(
            "Ignoring unexpected repository delivery=%s repository=%s",
            delivery_id,
            repository,
        )

        return {
            "status": "ignored",
            "reason": "unexpected_repository",
        }

    ref = payload.get("ref")

    if ref not in GITHUB_BRANCHES:
        logger.info(
            "Ignoring non-target branch delivery=%s ref=%s allowed=%s",
            delivery_id,
            ref,
            sorted(GITHUB_BRANCHES),
        )

        return {
            "status": "ignored",
            "reason": "unexpected_branch",
        }

    commit_sha = payload.get("after", "unknown")

    changed_paths = extract_changed_paths(payload)

    logger.info(
        "GitHub push delivery=%s repository=%s ref=%s commit=%s paths=%s",
        delivery_id,
        repository,
        ref,
        commit_sha,
        sorted(changed_paths),
    )

    affected_stacks = get_affected_stacks(changed_paths, ref)

    if not affected_stacks:
        logger.info(
            "No stack changes delivery=%s",
            delivery_id,
        )

        return {
            "status": "ok",
            "delivery_id": delivery_id,
            "commit": commit_sha,
            "changed_paths": sorted(changed_paths),
            "affected_stacks": [],
            "deployment_status": "not_required",
        }

    logger.info(
        "Affected stacks delivery=%s stacks=%s",
        delivery_id,
        sorted(affected_stacks),
    )

    background_tasks.add_task(
        process_github_deployments,
        affected_stacks=affected_stacks,
        delivery_id=delivery_id,
        commit_sha=commit_sha,
    )

    logger.info(
        "Deployment jobs queued delivery=%s commit=%s stacks=%s",
        delivery_id,
        commit_sha,
        sorted(affected_stacks),
    )

    return {
        "status": "accepted",
        "delivery_id": delivery_id,
        "commit": commit_sha,
        "changed_paths": sorted(changed_paths),
        "affected_stacks": sorted(affected_stacks),
        "deployment_status": "scheduled",
    }


@app.post("/deploy/cfbr")
async def deploy_cfbr(
    x_cfbr_deployment_key: str | None = Header(default=None),
) -> dict[str, Any]:
    """Redeploy CFBR after a successful GHCR build."""

    if not verify_cfbr_deployment_key(x_cfbr_deployment_key):
        logger.warning("Invalid CFBR deployment key")
        raise HTTPException(
            status_code=403,
            detail="Invalid deployment key",
        )

    success = await deploy_stack_by_name(CFBR_STACK_NAME)

    if not success:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to redeploy Portainer stack: {CFBR_STACK_NAME}",
        )

    return {
        "status": "ok",
        "stack": CFBR_STACK_NAME,
        "repull_image": True,
    }


# endregion
