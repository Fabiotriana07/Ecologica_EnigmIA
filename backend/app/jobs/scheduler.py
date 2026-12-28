"""Bucle de tareas periódicas que corre dentro del lifespan de FastAPI.

Cada tarea es una función síncrona que abre su propia sesión, es idempotente y registra lo que hace.
Solo corre con RUN_JOBS=true y un único worker (SQLite).
"""

import asyncio
import contextlib
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field

logger = logging.getLogger("app.jobs")


@dataclass
class Job:
    name: str
    func: Callable[[], object]
    every_seconds: int
    last_run: float = field(default=0.0)


_JOBS: list[Job] = []


def register_job(
    name: str, every_seconds: int
) -> Callable[[Callable[[], object]], Callable[[], object]]:
    def decorator(func: Callable[[], object]) -> Callable[[], object]:
        _JOBS.append(Job(name=name, func=func, every_seconds=every_seconds))
        return func

    return decorator


def registered_jobs() -> list[Job]:
    return list(_JOBS)


async def run_scheduler(stop: asyncio.Event, tick_seconds: int = 30) -> None:
    # Importa las tareas para que se registren.
    from app.jobs import tasks  # noqa: F401

    logger.info("scheduler iniciado", extra={"jobs": [j.name for j in _JOBS]})
    while not stop.is_set():
        now = time.monotonic()
        for job in _JOBS:
            if job.last_run and now - job.last_run < job.every_seconds:
                continue
            job.last_run = now
            try:
                result = await asyncio.to_thread(job.func)
                logger.info("job ejecutado", extra={"job": job.name, "result": result})
            except Exception:
                logger.exception("job falló", extra={"job": job.name})
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(stop.wait(), timeout=tick_seconds)
    logger.info("scheduler detenido")
