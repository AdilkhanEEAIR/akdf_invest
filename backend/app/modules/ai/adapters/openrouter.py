from app.modules.ai.adapters.openai_compatible import OpenAICompatibleAdapter


class OpenRouterAdapter(OpenAICompatibleAdapter):
    name = "openrouter"

    def headers(self) -> dict[str, str]:
        return {**super().headers(), "X-Title": "AKDF Invest prototype"}

    def reasoning(self, effort: str) -> dict[str, object]:
        return {"reasoning": {"effort": effort}}
