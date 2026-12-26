import type { ComponentProps, ReactNode } from "react";
import { fieldA11yProps, FormField } from "./form-field";
import { Input } from "./input";
import { NativeSelect } from "./native-select";
import { Textarea } from "./textarea";

interface FieldProps {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
  onValue: (value: string) => void;
}

type Omitted = "id" | "onChange" | "children";

export function InputField({
  id,
  label,
  hint,
  error,
  onValue,
  ...props
}: FieldProps & Omit<ComponentProps<"input">, Omitted>) {
  return (
    <FormField id={id} label={label} hint={hint} error={error}>
      <Input
        {...props}
        {...fieldA11yProps(id, error, Boolean(hint))}
        onChange={(event) => {
          onValue(event.target.value);
        }}
      />
    </FormField>
  );
}

export function TextareaField({
  id,
  label,
  hint,
  error,
  onValue,
  ...props
}: FieldProps & Omit<ComponentProps<"textarea">, Omitted>) {
  return (
    <FormField id={id} label={label} hint={hint} error={error}>
      <Textarea
        {...props}
        {...fieldA11yProps(id, error, Boolean(hint))}
        onChange={(event) => {
          onValue(event.target.value);
        }}
      />
    </FormField>
  );
}

interface SelectFieldProps extends FieldProps {
  value: string;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
}

export function SelectField({
  id,
  label,
  hint,
  error,
  onValue,
  value,
  options,
  placeholder,
  disabled,
}: SelectFieldProps) {
  return (
    <FormField id={id} label={label} hint={hint} error={error}>
      <NativeSelect
        {...fieldA11yProps(id, error, Boolean(hint))}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onValue(event.target.value);
        }}
      >
        {placeholder === undefined ? null : <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </FormField>
  );
}
