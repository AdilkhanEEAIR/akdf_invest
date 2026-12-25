import { draftFields, type DraftContent, type DraftField } from "@/entities/conclusion";

export interface TextPart {
  text: string;
  unknown: boolean;
}

function patternOf(numbers: readonly string[]): RegExp | null {
  if (numbers.length === 0) {
    return null;
  }
  const escaped = [...numbers]
    .sort((left, right) => right.length - left.length)
    .map((number) => number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?<![\\d.,])(${escaped.join("|")})(?!\\d|[.,]\\d)`, "g");
}

export function numbersOf(content: DraftContent, field: DraftField): string[] {
  return content.unverified.filter((item) => item.field === field).map((item) => item.text);
}

export function splitNumbers(text: string, numbers: readonly string[]): TextPart[] {
  const pattern = patternOf(numbers);
  if (pattern === null) {
    return [{ text, unknown: false }];
  }
  return text
    .split(pattern)
    .map((part, index) => ({ text: part, unknown: index % 2 === 1 }))
    .filter((part) => part.text !== "");
}

export function numbersLeft(text: string, numbers: readonly string[]): string[] {
  const left = splitNumbers(text, numbers).filter((part) => part.unknown);
  return [...new Set(left.map((part) => part.text))];
}

export function draftTexts(content: DraftContent): Record<DraftField, string> {
  const lines = (points: string[]) => points.map((point) => `— ${point}`).join("\n");
  return {
    summary: content.summary,
    strengths: lines(content.strengths),
    risks: lines(content.risks),
    conditions: lines(content.conditions),
  };
}

export function hasText(values: Record<DraftField, string>): boolean {
  return draftFields.some((field) => values[field].trim() !== "");
}
