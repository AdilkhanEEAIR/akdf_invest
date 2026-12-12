import re

import httpx2

from app.modules.ai.adapters.openai_compatible import OpenAICompatibleAdapter

DURATION_PART = re.compile(r"(\d+(?:\.\d+)?)(ms|h|m|s)")
UNIT_SECONDS = {"h": 3600.0, "m": 60.0, "s": 1.0, "ms": 0.001}


def parse_duration(value: str) -> float | None:
    parts = DURATION_PART.findall(value)
    if not parts or "".join(number + unit for number, unit in parts) != value:
        return None
    return sum(float(number) * UNIT_SECONDS[unit] for number, unit in parts)


class GroqAdapter(OpenAICompatibleAdapter):
    name = "groq"

    def retry_after(self, response: httpx2.Response) -> float | None:
        direct = super().retry_after(response)
        if direct is not None:
            return direct
        waits = [
            parse_duration(response.headers.get(header, ""))
            for header in ("x-ratelimit-reset-requests", "x-ratelimit-reset-tokens")
        ]
        known = [wait for wait in waits if wait is not None]
        return max(known) if known else None
