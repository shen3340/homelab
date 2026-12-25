from fastapi import APIRouter

router = APIRouter(prefix="/api/private", tags=["private"])


@router.get("/access")
def private_access() -> dict[str, dict[str, bool]]:
    return {"data": {"tailnet": True}}
