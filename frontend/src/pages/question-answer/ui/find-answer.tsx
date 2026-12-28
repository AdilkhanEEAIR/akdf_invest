"use client";

import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { questionCodeFrom } from "@/entities/support-question";
import { cn } from "@/shared/lib";
import { Button, fieldA11yProps, FormField, Input, surfaceClass } from "@/shared/ui";

const FIELD = "answer-link";

export function FindAnswer({ onFound }: { onFound: (code: string) => void }) {
  const t = useTranslations("pages.question-answer.find");
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const code = questionCodeFrom(text);
  const error = code === null && (sent || text.trim() !== "") ? t("wrong") : undefined;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (code === null) {
      setSent(true);
    } else {
      onFound(code);
    }
  };

  return (
    <section
      aria-labelledby="find-answer-title"
      className={cn(
        surfaceClass,
        "grid gap-x-10 gap-y-5 p-6 @min-[40rem]:p-8 @min-[60rem]:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]",
      )}
    >
      <div className="flex flex-col gap-1.5">
        <h2 id="find-answer-title" className="font-serif text-2xl font-semibold text-fg">
          {t("title")}
        </h2>
        <p className="text-fg-muted">{t("text")}</p>
      </div>
      <form
        noValidate
        onSubmit={submit}
        className="flex flex-col gap-3 @min-[40rem]:flex-row @min-[40rem]:items-start"
      >
        <FormField id={FIELD} label={t("field")} error={error} className="min-w-0 flex-1">
          <Input
            {...fieldA11yProps(FIELD, error)}
            autoComplete="off"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setSent(false);
            }}
          />
        </FormField>
        <Button type="submit" variant="outline" className="@min-[40rem]:mt-7">
          {t("open")}
        </Button>
      </form>
    </section>
  );
}
