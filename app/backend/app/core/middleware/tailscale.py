from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import Response

from app.core.security.tailscale import is_tailscale_client

PRIVATE_PREFIXES = ("/api/private", "/api/admin")


def is_private_path(path: str) -> bool:
    return any(path == prefix or path.startswith(f"{prefix}/") for prefix in PRIVATE_PREFIXES)


class TailscaleAccessMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if is_private_path(request.url.path):
            peer = request.client.host if request.client else None
            headers = {key.lower(): value for key, value in request.headers.items()}
            if not is_tailscale_client(peer, headers):
                return JSONResponse(
                    status_code=404,
                    content={"error": {"code": "not_found", "message": "Not Found"}},
                )
        return await call_next(request)
