from app.modules.ai.adapters.openai_compatible import OpenAICompatibleAdapter
from app.modules.ai.types import LLMRequest, ModelConfig


class CerebrasAdapter(OpenAICompatibleAdapter):
    name = "cerebras"

    def payload(
        self, model: ModelConfig, request: LLMRequest, json_schema: dict[str, object]
    ) -> dict[str, object]:
        body = super().payload(model, request, json_schema)
        body["max_completion_tokens"] = body.pop("max_tokens")
        return body
