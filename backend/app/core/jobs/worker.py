import socket
import threading
from datetime import date, timedelta
from uuid import uuid4

import structlog
from sqlalchemy.orm import Session, sessionmaker

from app.core import clock
from app.core.jobs.queue import (
    NewJob,
    claim_next,
    enqueue,
    mark_failed,
    mark_succeeded,
    release_stale,
)
from app.core.jobs.registry import JobRegistry, PermanentJobError

logger = structlog.get_logger()


class Worker:
    def __init__(
        self,
        session_factory: sessionmaker[Session],
        registry: JobRegistry,
        *,
        poll_interval: float,
        lock_timeout: timedelta,
        daily_kinds: tuple[str, ...] = (),
    ) -> None:
        self.session_factory = session_factory
        self.registry = registry
        self.poll_interval = poll_interval
        self.lock_timeout = lock_timeout
        self.worker_id = f"{socket.gethostname()}:{uuid4().hex[:8]}"
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self.daily_kinds = daily_kinds
        self._scheduled_on: date | None = None

    def schedule_daily(self) -> None:
        today = clock.utc_now().date()
        if self._scheduled_on == today or not self.daily_kinds:
            return
        with self.session_factory() as session:
            for kind in self.daily_kinds:
                prefix = kind.split(".", 1)[0]
                enqueue(
                    session,
                    NewJob(
                        kind=kind,
                        payload={"date": today.isoformat()},
                        max_attempts=1,
                        dedupe_key=f"{prefix}:{today.isoformat()}",
                    ),
                )
            session.commit()
        self._scheduled_on = today

    def run_once(self) -> bool:
        with self.session_factory() as session:
            release_stale(session, self.lock_timeout)
            job = claim_next(session, self.worker_id)
            if job is None:
                return False
            handler = self.registry.handler_for(job.kind)
            if handler is None:
                mark_failed(session, job, "job.unknown_kind", job.kind, permanent=True)
                return True
            try:
                result = handler(session, job)
            except PermanentJobError as error:
                session.rollback()
                mark_failed(session, job, error.code, str(error), permanent=True)
            except Exception as error:
                session.rollback()
                logger.warning("job.failed", kind=job.kind, job_id=str(job.id), error=str(error))
                mark_failed(session, job, "job.error", str(error), permanent=False)
            else:
                mark_succeeded(session, job, result)
            return True

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.schedule_daily()
                processed = self.run_once()
            except Exception as error:
                logger.error("worker.error", error=str(error))
                processed = False
            if not processed:
                self._stop.wait(self.poll_interval)

    def start(self) -> None:
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="job-worker", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=self.poll_interval * 2 + 1)

    def is_running(self) -> bool:
        return self._thread is not None and self._thread.is_alive() and not self._stop.is_set()

    def wait(self, seconds: float) -> None:
        self._stop.wait(seconds)
