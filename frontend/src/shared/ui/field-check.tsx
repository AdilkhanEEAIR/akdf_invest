"use client";

import { useLocale, useTranslations } from "next-intl";
import { createContext, useContext, useState } from "react";
import { dateTimeFormat, dayFormat, numberFormat } from "@/shared/lib";

export type NativeField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const timed = ["date", "time", "datetime-local"] as const;
const EARLIEST_YEAR = 1000;

type Timed = (typeof timed)[number];

export function isNativeField(value: unknown): value is NativeField {
  return (
    value instanceof HTMLInputElement ||
    value instanceof HTMLTextAreaElement ||
    value instanceof HTMLSelectElement
  );
}

function timedType(field: NativeField): Timed | undefined {
  return timed.find((type) => type === field.type);
}

export function useFieldCheck() {
  const t = useTranslations("shared.validation");
  const locale = useLocale();
  const [message, setMessage] = useState<string>();

  const limit = (type: Timed | undefined, value: string): string => {
    if (type === "date") {
      return dayFormat(locale, { dateStyle: "long" })(value);
    }
    if (type === "datetime-local") {
      return dateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(
        new Date(value),
      );
    }
    return type === "time" ? value : numberFormat(locale).format(Number(value));
  };

  const problem = (field: NativeField): string | undefined => {
    const { validity } = field;
    const type = timedType(field);
    if (!field.willValidate || validity.valid) {
      return undefined;
    }
    if (validity.badInput) {
      return t(type ?? "number");
    }
    if (validity.valueMissing) {
      return t("required");
    }
    if (field instanceof HTMLInputElement) {
      if (validity.rangeUnderflow) {
        return t(type ? "notBefore" : "atLeast", { limit: limit(type, field.min) });
      }
      if (validity.rangeOverflow) {
        return t(type ? "notAfter" : "atMost", { limit: limit(type, field.max) });
      }
      if (validity.typeMismatch) {
        return t(field.type === "email" ? "email" : "wrong");
      }
      if (validity.stepMismatch) {
        return t("step");
      }
    }
    if (validity.tooShort && !(field instanceof HTMLSelectElement)) {
      return t("tooShort", { count: field.minLength });
    }
    return t("wrong");
  };

  const unfinished = (field: NativeField): boolean => {
    const { validity } = field;
    if (validity.badInput) {
      return true;
    }
    if (field.type === "number") {
      return validity.rangeOverflow;
    }
    return (
      timedType(field) !== undefined &&
      (validity.rangeUnderflow || validity.rangeOverflow) &&
      (field.type === "time" || Number(field.value.slice(0, 4)) >= EARLIEST_YEAR)
    );
  };

  return {
    message,
    whileTyping: (field: NativeField) => {
      setMessage((known) => (known || unfinished(field) ? problem(field) : undefined));
    },
    onLeave: (field: NativeField) => {
      setMessage((known) => (known || !field.validity.valueMissing ? problem(field) : undefined));
    },
    onRefuse: (field: NativeField) => {
      setMessage(problem(field));
    },
  };
}

export const FieldProblem = createContext<string | undefined>(undefined);

interface Described {
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling" | undefined;
  "aria-describedby"?: string | undefined;
}

export function useFieldProblem(props: Described): Described {
  const errorId = useContext(FieldProblem);
  if (!errorId) {
    return {};
  }
  return {
    "aria-invalid": true,
    "aria-describedby": [
      ...new Set([...(props["aria-describedby"]?.split(" ") ?? []), errorId]),
    ].join(" "),
  };
}
