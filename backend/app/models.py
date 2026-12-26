from app.core.db import Base
from app.core.jobs.models import Job
from app.modules.admin.models import ApiKey
from app.modules.ai.models import LLMCall
from app.modules.applications.models import Application, ApplicationStatusHistory
from app.modules.assignments.models import Assignment
from app.modules.assistant.models import SupportQuestion
from app.modules.audit.models import AuditLog
from app.modules.auth.models import RefreshToken
from app.modules.calendar.models import CalendarSubscription
from app.modules.contracts.models import Contract, ContractApproval
from app.modules.correspondence.models import Letter
from app.modules.counterparties.models import Counterparty
from app.modules.documents.models import (
    Document,
    DocumentItem,
    DocumentRequirement,
    DocumentText,
)
from app.modules.integrations.models import IntegrationExchange
from app.modules.organizations.models import Organization
from app.modules.partners.models import Partner
from app.modules.portfolio.models import PortfolioMetric, PortfolioProject
from app.modules.reports.models import GeneratedReport
from app.modules.rules.models import FundProfile, Region, RuleEvaluation, Sector
from app.modules.scoring.models import RiskModel
from app.modules.users.models import User

metadata = Base.metadata

__all__ = [
    "ApiKey",
    "Application",
    "ApplicationStatusHistory",
    "Assignment",
    "AuditLog",
    "CalendarSubscription",
    "Contract",
    "ContractApproval",
    "Counterparty",
    "Document",
    "DocumentItem",
    "DocumentRequirement",
    "DocumentText",
    "FundProfile",
    "GeneratedReport",
    "IntegrationExchange",
    "Job",
    "LLMCall",
    "Letter",
    "Organization",
    "Partner",
    "PortfolioMetric",
    "PortfolioProject",
    "RefreshToken",
    "Region",
    "RiskModel",
    "RuleEvaluation",
    "Sector",
    "SupportQuestion",
    "User",
    "metadata",
]
