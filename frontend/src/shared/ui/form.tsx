"use client";

import type { ComponentProps } from "react";
import { isNativeField, type NativeField } from "./field-check";

interface FormProps extends Omit<ComponentProps<"form">, "noValidate"> {
  own?: boolean;
}

function wrongFields(form: HTMLFormElement, own: boolean): NativeField[] {
  return Array.from(form.elements)
    .filter(isNativeField)
    .filter(
      (field) => field.willValidate && (own ? field.validity.badInput : !field.validity.valid),
    );
}

export function Form({ own = false, onSubmit, ...props }: FormProps) {
  const submit: ComponentProps<"form">["onSubmit"] = (event) => {
    const wrong = wrongFields(event.currentTarget, own);
    if (wrong.length === 0) {
      onSubmit?.(event);
      return;
    }
    event.preventDefault();
    wrong.forEach((field) => {
      field.checkValidity();
    });
    wrong[0]?.focus();
  };

  return <form {...props} noValidate onSubmit={submit} />;
}
