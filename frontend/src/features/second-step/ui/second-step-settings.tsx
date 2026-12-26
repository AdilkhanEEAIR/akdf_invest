"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  disableSecondStep,
  renewBackupCodes,
  secondStepKey,
  sessionKeys,
  useSecondStep,
} from "@/entities/session";
import { dateTimeFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FormError,
  InputField,
  Mark,
  QueryState,
  FormField,
  PasswordInput,
  useErrorMessage,
} from "@/shared/ui";
import { BackupCodes } from "./backup-codes";
import { SecondStepConnect } from "./second-step-connect";

const FEW_CODES = 3;

export function SecondStepSettings() {
  const t = useTranslations("features.second-step");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const step = useSecondStep();
  const [connecting, setConnecting] = useState(false);
  const [asking, setAsking] = useState<"codes" | "disable" | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: secondStepKey });
    void queryClient.invalidateQueries({ queryKey: sessionKeys.current() });
  };
  const renew = useMutation({
    mutationFn: renewBackupCodes,
    onSuccess: () => {
      setAsking(null);
      refresh();
    },
  });
  const disable = useMutation({
    mutationFn: () => disableSecondStep(password, code),
    onSuccess: () => {
      setAsking(null);
      refresh();
    },
  });
  const ask = (kind: "codes" | "disable") => {
    setPassword("");
    setCode("");
    renew.reset();
    disable.reset();
    setAsking(kind);
  };
  const close = (open: boolean) => {
    if (!open) {
      setAsking(null);
    }
  };
  const codeField = (
    <InputField
      id="second-step-confirm-code"
      label={t("anyCode")}
      autoComplete="one-time-code"
      maxLength={40}
      value={code}
      onValue={setCode}
    />
  );

  if (connecting) {
    return (
      <SecondStepConnect
        onCancel={() => {
          setConnecting(false);
        }}
        onDone={() => {
          setConnecting(false);
          refresh();
        }}
      />
    );
  }
  if (renew.data) {
    return (
      <BackupCodes
        codes={renew.data}
        onSaved={() => {
          renew.reset();
        }}
      />
    );
  }

  return (
    <QueryState query={step} rows={2}>
      {(state) =>
        state.enabled ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Mark tone="good">{t("on")}</Mark>
              {state.enabled_at ? (
                <span className="text-sm text-fg-muted">
                  {t("since", {
                    date: dateTimeFormat(locale, { dateStyle: "long" }).format(
                      new Date(state.enabled_at),
                    ),
                  })}
                </span>
              ) : null}
              <span className="text-sm text-fg-muted">
                {t("codesLeft", { count: state.codes_left })}
              </span>
            </div>
            {state.codes_left < FEW_CODES ? <Mark tone="warning">{t("fewCodes")}</Mark> : null}
            {state.required ? <p className="text-sm text-fg-muted">{t("requiredNote")}</p> : null}
            <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  ask("codes");
                }}
              >
                {t("renew")}
              </Button>
              {state.required ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    ask("disable");
                  }}
                >
                  {t("disable")}
                </Button>
              )}
            </div>
            <ConfirmDialog
              open={asking === "codes"}
              onOpenChange={close}
              title={t("renewDialog.title")}
              description={t("renewDialog.description")}
              confirmLabel={t("renewDialog.action")}
              cancelLabel={tConfirm("cancel")}
              pending={renew.isPending}
              confirmDisabled={!code.trim()}
              onConfirm={() => {
                renew.mutate(code);
              }}
            >
              {codeField}
              <FormError message={renew.error ? errorMessage(renew.error) : undefined} />
            </ConfirmDialog>
            <ConfirmDialog
              open={asking === "disable"}
              onOpenChange={close}
              tone="danger"
              title={t("disableDialog.title")}
              description={t("disableDialog.description")}
              confirmLabel={t("disable")}
              cancelLabel={tConfirm("cancel")}
              pending={disable.isPending}
              confirmDisabled={!password || !code.trim()}
              onConfirm={() => {
                disable.mutate();
              }}
            >
              <FormField id="second-step-confirm-password" label={t("password")}>
                <PasswordInput
                  id="second-step-confirm-password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                  }}
                />
              </FormField>
              {codeField}
              <FormError message={disable.error ? errorMessage(disable.error) : undefined} />
            </ConfirmDialog>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-4">
            <p className="text-sm text-fg-muted">{t("offHint")}</p>
            <Button
              type="button"
              className="w-full @min-[40rem]:w-auto"
              onClick={() => {
                setConnecting(true);
              }}
            >
              {t("start")}
            </Button>
          </div>
        )
      }
    </QueryState>
  );
}
