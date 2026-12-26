"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { confirmSecondStep, startSecondStep } from "@/entities/session";
import {
  Button,
  FormField,
  Input,
  PasswordInput,
  fieldA11yProps,
  useErrorMessage,
} from "@/shared/ui";
import { BackupCodes } from "./backup-codes";
import { CopyButton } from "./copy-button";

interface SecondStepConnectProps {
  onDone: () => void;
  onCancel?: () => void;
}

export function SecondStepConnect({ onDone, onCancel }: SecondStepConnectProps) {
  const t = useTranslations("features.second-step");
  const errorMessage = useErrorMessage();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const start = useMutation({
    mutationFn: startSecondStep,
    onSuccess: () => {
      setPassword("");
    },
  });
  const confirm = useMutation({
    mutationFn: confirmSecondStep,
    onError: () => {
      setCode("");
    },
  });
  const key = start.data;
  const passwordError = start.error ? errorMessage(start.error) : undefined;
  const codeError = confirm.error ? errorMessage(confirm.error) : undefined;
  const cancel = onCancel ? (
    <Button type="button" variant="ghost" onClick={onCancel}>
      {t("cancel")}
    </Button>
  ) : null;

  if (confirm.data) {
    return <BackupCodes codes={confirm.data} onSaved={onDone} />;
  }

  if (!key) {
    return (
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event: SyntheticEvent<HTMLFormElement>) => {
          event.preventDefault();
          if (password) {
            start.mutate(password);
          }
        }}
      >
        <FormField
          id="second-step-password"
          label={t("password")}
          hint={t("passwordHint")}
          error={passwordError}
        >
          <PasswordInput
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            {...fieldA11yProps("second-step-password", passwordError, true)}
          />
        </FormField>
        <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
          <Button type="submit" disabled={!password} loading={start.isPending}>
            {t("next")}
          </Button>
          {cancel}
        </div>
      </form>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (code.trim()) {
          confirm.mutate(code);
        }
      }}
    >
      <div className="flex flex-col gap-3">
        <p className="font-semibold text-fg">{t("key.title")}</p>
        <p className="text-sm text-fg-muted">{t("key.hint")}</p>
        <p
          aria-label={t("key.label")}
          role="group"
          className="rounded-xl bg-sunken p-4 font-mono text-base tracking-wide break-words text-fg"
        >
          {key.secret.match(/.{1,4}/g)?.join(" ")}
        </p>
        <div className="flex flex-col items-start gap-3 @min-[40rem]:flex-row @min-[40rem]:items-center">
          <CopyButton text={key.secret} />
          <a
            href={key.uri}
            className="text-sm font-medium text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
          >
            {t("key.open")}
          </a>
        </div>
      </div>
      <FormField id="second-step-code" label={t("code")} hint={t("codeHint")} error={codeError}>
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          className="max-w-48 font-mono text-lg tracking-widest"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
          {...fieldA11yProps("second-step-code", codeError, true)}
        />
      </FormField>
      <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
        <Button type="submit" disabled={!code.trim()} loading={confirm.isPending}>
          {t("connect")}
        </Button>
        {cancel}
      </div>
    </form>
  );
}
