"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { apiKeyKeys, EXTERNAL_OVERVIEW_PATH, issueApiKey } from "@/entities/api-key";
import { addDays, isoDay } from "@/shared/lib";
import { Button, FormError, Input, InputField, Sheet, useErrorMessage } from "@/shared/ui";

const NAME_MIN = 3;
const NAME_MAX = 100;
const DEFAULT_DAYS = 90;
const MAX_DAYS = 365;

function IssuedKey({ value }: { value: string }) {
  const t = useTranslations("features.api-key-manage");
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      field.current?.select();
    }
  };

  return (
    <div className="flex flex-col gap-6 text-sm text-fg">
      <div className="flex flex-col gap-2.5 rounded-xl bg-sunken p-4">
        <p role="status" className="font-semibold">
          {t("once")}
        </p>
        <Input
          ref={field}
          readOnly
          aria-label={t("key")}
          value={value}
          className="font-mono text-xs"
          onFocus={(event) => {
            event.target.select();
          }}
        />
        <Button
          type="button"
          className="self-start"
          onClick={() => {
            void copy();
          }}
        >
          {t(copied ? "copied" : "copy")}
        </Button>
      </div>
      <div className="flex flex-col gap-1.5">
        <p>{t("howTo")}</p>
        <code className="rounded-lg bg-sunken p-3 text-xs break-all">
          {`GET ${EXTERNAL_OVERVIEW_PATH}`}
          <br />
          {"Authorization: Bearer akdf_…"}
        </code>
      </div>
    </div>
  );
}

function IssueForm({ onIssued }: { onIssued: (key: string) => void }) {
  const t = useTranslations("features.api-key-manage");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [today] = useState(() => isoDay(new Date()));
  const last = addDays(today, MAX_DAYS);
  const [name, setName] = useState("");
  const [until, setUntil] = useState(() => addDays(today, DEFAULT_DAYS));
  const [checked, setChecked] = useState(false);
  const issue = useMutation({
    mutationFn: issueApiKey,
    onSuccess: ({ key }) => {
      void queryClient.invalidateQueries({ queryKey: apiKeyKeys.all });
      onIssued(key);
    },
  });
  const nameError = name.trim().length < NAME_MIN ? t("errors.name") : undefined;
  const untilError = until < today || until > last ? t("errors.until") : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!nameError && !untilError) {
          issue.mutate({ name: name.trim(), expires_on: until });
        }
      }}
    >
      <InputField
        id="api-key-name"
        label={t("name")}
        hint={t("nameHint")}
        value={name}
        maxLength={NAME_MAX}
        error={checked ? nameError : undefined}
        onValue={setName}
      />
      <InputField
        id="api-key-until"
        type="date"
        label={t("until")}
        hint={t("untilHint")}
        value={until}
        min={today}
        max={last}
        error={checked ? untilError : undefined}
        onValue={setUntil}
      />
      <FormError message={issue.error ? errorMessage(issue.error) : undefined} />
      <Button type="submit" className="self-start" loading={issue.isPending}>
        {t("issue")}
      </Button>
    </form>
  );
}

export function IssueKeyButton() {
  const t = useTranslations("features.api-key-manage");
  const [open, setOpen] = useState(false);
  const [issued, setIssued] = useState<string | null>(null);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("open")}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setIssued(null);
          }
        }}
        title={t(issued ? "issuedTitle" : "formTitle")}
        description={t("formLead")}
        closeLabel={t("close")}
      >
        {issued ? <IssuedKey value={issued} /> : <IssueForm onIssued={setIssued} />}
      </Sheet>
    </>
  );
}
