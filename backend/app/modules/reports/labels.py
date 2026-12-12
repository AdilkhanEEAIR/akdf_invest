import tomllib
from dataclasses import dataclass
from pathlib import Path

Labels = dict[str, object]


@dataclass(frozen=True)
class LabelSet:
    values: Labels

    def text(self, *path: str) -> str:
        current: object = self.values
        for part in path:
            if not isinstance(current, dict):
                return path[-1]
            current = current.get(part)
        return current if isinstance(current, str) else path[-1]

    @property
    def missing(self) -> str:
        return self.text("missing")


def load_labels(templates: Path, locale: str) -> LabelSet:
    with (templates / "mapping.toml").open("rb") as file:
        data = tomllib.load(file)
    labels = data.get("labels", {})
    chosen = labels.get(locale) or labels.get("ru") or {}
    return LabelSet(values=chosen if isinstance(chosen, dict) else {})
