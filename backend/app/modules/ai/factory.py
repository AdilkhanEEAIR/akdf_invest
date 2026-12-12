from sqlalchemy.orm import Session, sessionmaker

from app.modules.ai.adapters.stub import StubAdapter
from app.modules.ai.gateway import ChainLink, Gateway
from app.modules.ai.types import ModelConfig


def stub_gateway(journal: sessionmaker[Session]) -> Gateway:
    return Gateway([ChainLink(StubAdapter(), ModelConfig(provider="stub", model="stub"))], journal)
