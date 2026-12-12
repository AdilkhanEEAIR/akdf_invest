from sqlalchemy.orm import Session

from app.core.jobs.public import Job, NewJob, enqueue
from app.modules.applications.models import Application

PRESCREENING_RUN = "prescreening.run"
DEADLINE_CHECK = "deadline.check"
PRESCREENING_ATTEMPTS = 3


def enqueue_prescreening(session: Session, application: Application) -> Job:
    return enqueue(
        session,
        NewJob(
            kind=PRESCREENING_RUN,
            payload={"application_id": str(application.id)},
            max_attempts=PRESCREENING_ATTEMPTS,
            dedupe_key=f"prescreening:{application.id}",
            application_id=application.id,
            priority=10,
        ),
    )
