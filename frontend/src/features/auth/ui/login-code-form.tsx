"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { loginWithCodeRequest, type AuthUserResponse } from "@/entities/session";
import { Button, FormField, Input, fieldA11yProps, useErrorMessage } from "@/shared/ui";

interface LoginCodeFormProps {
  token: string;
  onEntered: (session: AuthUserResponse) => void;
  onRestart: () => void;
}

export function LoginCodeForm({ token, onEntered, onRestart }: LoginCodeFormProps) {
  const t = useTranslations("features.auth.code");
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState("");
  const enter = useMutation({
    mutationFn: () => loginWithCodeRequest(token, code),
    onSuccess: onEntered,
    onError: () => {
      setCode("");
    },
  });
  const error = enter.error ? errorMessage(enter.error) : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (code.trim()) {
          enter.mutate();
        }
      }}
    >
      <FormField id="login-code" label={t("label")} hint={t("hint")} error={error}>
        <Input
          autoFocus
          autoComplete="one-time-code"
          maxLength={40}
          className="h-12 rounded-xl font-mono text-lg tracking-widest"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
          {...fieldA11yProps("login-code", error, true)}
        />
      </FormField>
      <Button
        type="submit"
        size="lg"
        className="w-full rounded-xl"
        disabled={!code.trim()}
        loading={enter.isPending}
      >
        {t("submit")}
      </Button>
      <Button type="button" variant="ghost" onClick={onRestart}>
        {t("restart")}
      </Button>
    </form>
  );
}
