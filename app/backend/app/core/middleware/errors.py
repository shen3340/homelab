from fastapi import Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


async def http_error_handler(request: Request, exception: StarletteHTTPException) -> JSONResponse:
    message = str(exception.detail) if exception.status_code < 500 else "Request failed"
    return JSONResponse(
        status_code=exception.status_code,
        content={"error": {"code": "http_error", "message": message}},
        headers=exception.headers,
    )


async def validation_error_handler(request: Request, exception: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content=jsonable_encoder({
            "error": {
                "code": "validation_error",
                "message": "Request validation failed",
                "details": exception.errors(),
            }
        }),
    )


async def unhandled_error_handler(request: Request, exception: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "internal_error", "message": "Internal server error"}},
    )
