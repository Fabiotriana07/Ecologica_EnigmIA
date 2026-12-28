import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi.errors import RateLimitExceeded

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.core.logging import RequestContextMiddleware, SecurityHeadersMiddleware, configure_logging
from app.core.rate_limit import limiter, rate_limit_handler


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    stop = asyncio.Event()
    task: asyncio.Task[None] | None = None
    if settings.run_jobs and settings.env != "test":
        from app.jobs.scheduler import run_scheduler

        task = asyncio.create_task(run_scheduler(stop))
    yield
    stop.set()
    if task:
        with suppress(asyncio.CancelledError):
            await task


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(
        title=f"{settings.app_name} API",
        version="1.0.0",
        description="API del marketplace de electrodomésticos y electrónicos de segunda mano.",
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url=None,
    )

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
    register_exception_handlers(app)

    # El último middleware agregado es el más externo.
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(RequestContextMiddleware)

    app.include_router(api_router)

    settings.media_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/media", StaticFiles(directory=settings.media_dir), name="media")
    return app


app = create_app()
