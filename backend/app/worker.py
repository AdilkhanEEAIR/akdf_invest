import signal
from types import FrameType

from app.core.config import get_settings
from app.core.db import Database
from app.core.logging import configure_logging
from app.main import build_registry, build_worker
from app.wiring import connect_modules


def main() -> None:
    settings = get_settings()
    connect_modules()
    configure_logging(settings)
    database = Database.from_url(settings.database_url)
    worker = build_worker(settings, database, build_registry(settings, database))

    def stop(_signal: int, _frame: FrameType | None) -> None:
        worker.stop()

    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)
    worker.start()
    while worker.is_running():
        worker.wait(settings.job_poll_interval_seconds)
    database.engine.dispose()


if __name__ == "__main__":
    main()
