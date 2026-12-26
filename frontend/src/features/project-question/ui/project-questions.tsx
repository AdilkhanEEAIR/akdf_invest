"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  askAboutProject,
  projectQuestionKeys,
  useProjectQuestions,
  type ProjectQuestionList,
} from "@/entities/project-question";
import { isApiError } from "@/shared/api";
import { Button, FormError, InputField, QueryState, useErrorMessage } from "@/shared/ui";
import { Answer } from "./answer";

const QUESTION_MIN = 3;
const QUESTION_MAX = 300;
const SHOWN = 3;
const FIELD_ID = "project-question";
const examples = ["buyers", "jobs", "risks"] as const;

function AskForm({ applicationId, list }: { applicationId: string; list: ProjectQuestionList }) {
  const t = useTranslations("features.project-question");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState("");
  const [short, setShort] = useState(false);
  const [all, setAll] = useState(false);
  const asking = useMutation({
    mutationFn: () => askAboutProject(applicationId, question.trim()),
    onSuccess: (answer) => {
      setQuestion("");
      queryClient.setQueryData<ProjectQuestionList>(
        projectQuestionKeys.list(applicationId),
        (known) => (known ? { ...known, items: [answer, ...known.items] } : known),
      );
    },
  });
  const change = (value: string) => {
    setQuestion(value);
    setShort(false);
  };
  const shown = all ? list.items : list.items.slice(0, SHOWN);
  const unavailable = isApiError(asking.error) && asking.error.code === "ai.unavailable";

  return (
    <div className="flex flex-col gap-4">
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (asking.isPending) {
            return;
          }
          const enough = question.trim().length >= QUESTION_MIN;
          setShort(!enough);
          if (enough) {
            asking.mutate();
          } else {
            document.getElementById(FIELD_ID)?.focus();
          }
        }}
      >
        <FormError
          message={
            asking.error ? (unavailable ? t("failed") : errorMessage(asking.error)) : undefined
          }
        />
        <InputField
          id={FIELD_ID}
          label={t("label")}
          hint={t("hint")}
          error={short ? t("short", { min: QUESTION_MIN }) : undefined}
          maxLength={QUESTION_MAX}
          autoComplete="off"
          value={question}
          onValue={change}
        />
        {list.items.length === 0 ? (
          <ul aria-label={t("examplesLabel")} className="flex flex-wrap gap-2">
            {examples.map((example) => (
              <li key={example}>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-auto min-h-9 py-1.5 text-left whitespace-normal"
                  onClick={() => {
                    change(t(`examples.${example}`));
                    document.getElementById(FIELD_ID)?.focus();
                  }}
                >
                  {t(`examples.${example}`)}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={asking.isPending}>
            {t(asking.error ? "retry" : "ask")}
          </Button>
          <p role="status" className="text-sm text-fg-muted">
            {asking.isPending ? t("searching") : ""}
          </p>
        </div>
      </form>
      {shown.length > 0 ? (
        <div>
          <ul aria-live="polite" className="border-b border-line">
            {shown.map((item) => (
              <Answer key={item.id} item={item} />
            ))}
          </ul>
          <p className="pt-3 text-xs text-fg-muted">{t("generated")}</p>
        </div>
      ) : null}
      {list.items.length > shown.length ? (
        <Button
          type="button"
          variant="ghost"
          className="w-fit"
          onClick={() => {
            setAll(true);
          }}
        >
          {t("showAll", { count: list.items.length })}
        </Button>
      ) : null}
    </div>
  );
}

export function ProjectQuestions({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.project-question");
  const questions = useProjectQuestions(applicationId);

  return (
    <QueryState query={questions} rows={2}>
      {(list) =>
        list.has_text || list.items.length > 0 ? (
          <AskForm applicationId={applicationId} list={list} />
        ) : (
          <p className="text-sm text-fg-muted">{t("noText")}</p>
        )
      }
    </QueryState>
  );
}
