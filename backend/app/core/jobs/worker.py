import socket
import threading
from datetime import timedelta
from uuid import uuid4

import structlog
from sqlalchemy.orm import Session, sessionmaker

from app.core.jobs.queue import claim_next, mark_failed, mark_succeeded, release_stale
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
    ) -> None:
        self.session_factory = session_factory
        self.registry = registry
        self.poll_interval = poll_interval
        self.lock_timeout = lock_timeout
        self.worker_id = f"{socket.gethostname()}:{uuid4().hex[:8]}"
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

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
