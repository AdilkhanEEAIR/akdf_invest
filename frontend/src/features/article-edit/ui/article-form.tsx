"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  articleLanguages,
  changeArticle,
  createArticle,
  deleteArticle,
  handleOpenQuestion,
  knowledgeKeys,
  type Article,
  type ArticleInput,
  type ArticleLanguage,
  type ArticleStatus,
  type OpenQuestion,
} from "@/entities/knowledge";
import { isApiError } from "@/shared/api";
import {
  Button,
  ConfirmDialog,
  FormError,
  FormSection,
  InputField,
  SheetActions,
  sheetFormClass,
  TabPanel,
  Tabs,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const problemCodes = ["required", "invalid", "in_future", "before_check"] as const;
type ProblemCode = (typeof problemCodes)[number];

interface ArticleFormProps {
  article: Article | null;
  question: OpenQuestion | null;
  onChanged: () => void;
  onDone: () => void;
}

function startOf(article: Article | null, question: OpenQuestion | null): ArticleInput {
  if (article) {
    const { texts, source_title, source_url, checked_on, review_due_on, status } = article;
    return { texts, source_title, source_url, checked_on, review_due_on, status };
  }
  const empty = { question: "", answer: "" };
  const texts = { ru: empty, ky: empty, en: empty };
  if (question) {
    texts[question.locale] = { question: question.question.slice(0, 300), answer: "" };
  }
  return {
    texts,
    source_title: "",
    source_url: "",
    checked_on: null,
    review_due_on: null,
    status: "draft",
  };
}

function problemsOf(error: unknown): Partial<Record<string, ProblemCode>> {
  if (!isApiError(error) || error.status !== 422) {
    return {};
  }
  return Object.fromEntries(
    error.details.map(({ field, code }) => [
      field,
      problemCodes.find((known) => known === code) ?? "invalid",
    ]),
  );
}

export function ArticleForm({ article, question, onChanged, onDone }: ArticleFormProps) {
  const t = useTranslations("features.article-edit");
  const tConfirm = useTranslations("shared.confirm");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [input, setInput] = useState(() => startOf(article, question));
  const [language, setLanguage] = useState<ArticleLanguage>(question?.locale ?? "ru");
  const [deleting, setDeleting] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<string, ProblemCode>>>({});
  const published = article?.status === "published";

  const finish = (message: "saved" | "published" | "unpublished" | "deleted") => {
    toast.show({ title: t(`done.${message}`), tone: "success" });
    void queryClient.invalidateQueries({ queryKey: knowledgeKeys.all });
    onDone();
  };
  const save = useMutation({
    mutationFn: async (status: ArticleStatus) => {
      const body = { ...input, status };
      const saved = await (article ? changeArticle(article, body) : createArticle(body));
      if (question && status === "published") {
        await handleOpenQuestion(question.id).catch(() => undefined);
      }
      return saved;
    },
    onSuccess: ({ status }) => {
      const before = article?.status ?? "draft";
      finish(status === before ? "saved" : status === "published" ? "published" : "unpublished");
    },
    onError: (error) => {
      const found = problemsOf(error);
      setProblems(found);
      const fields = Object.keys(found);
      const missing = articleLanguages.find((item) =>
        fields.some((field) => field.startsWith(`texts.${item}.`)),
      );
      if (missing && !fields.some((field) => field.startsWith(`texts.${language}.`))) {
        setLanguage(missing);
      }
    },
  });
  const remove = useMutation({
    mutationFn: deleteArticle,
    onSuccess: () => {
      finish("deleted");
    },
  });
  const problemOf = (field: string) => {
    const code = problems[field];
    return code ? t(`problems.${code}`) : undefined;
  };
  const change = (patch: Partial<ArticleInput>, fields = Object.keys(patch)) => {
    onChanged();
    setProblems((current) =>
      Object.fromEntries(Object.entries(current).filter(([field]) => !fields.includes(field))),
    );
    setInput((current) => ({ ...current, ...patch }));
  };
  const changeText = (patch: Partial<ArticleInput["texts"]["ru"]>) => {
    change(
      { texts: { ...input.texts, [language]: { ...input.texts[language], ...patch } } },
      Object.keys(patch).map((field) => `texts.${language}.${field}`),
    );
  };
  const conflict = isApiError(save.error) && save.error.status === 409;
  const text = input.texts[language];
  const empty = articleLanguages.filter(
    (item) => !input.texts[item].question.trim() || !input.texts[item].answer.trim(),
  );

  return (
    <div className={sheetFormClass}>
      <FormError
        message={
          save.error
            ? conflict
              ? t("conflict")
              : isApiError(save.error) && save.error.status === 422
                ? t("incomplete")
                : errorMessage(save.error)
            : undefined
        }
      />
      <FormSection title={t("sections.text")}>
        <Tabs
          label={t("languages.label")}
          tabs={articleLanguages.map((id) => ({ id, label: t(`languages.${id}`) }))}
          value={language}
          onChange={setLanguage}
        />
        {empty.length > 0 ? (
          <p className="text-sm text-fg-muted">
            {t("languages.empty", {
              names: empty.map((item) => t(`languages.${item}`)).join(", "),
            })}
          </p>
        ) : null}
        <TabPanel id={language}>
          <div className="flex flex-col gap-5">
            <InputField
              id="article-question"
              label={t("question")}
              maxLength={300}
              value={text.question}
              error={problemOf(`texts.${language}.question`)}
              onValue={(value) => {
                changeText({ question: value });
              }}
            />
            <TextareaField
              id="article-answer"
              label={t("answer")}
              rows={7}
              maxLength={2000}
              value={text.answer}
              error={problemOf(`texts.${language}.answer`)}
              onValue={(value) => {
                changeText({ answer: value });
              }}
            />
          </div>
        </TabPanel>
      </FormSection>
      <FormSection title={t("sections.source")}>
        <InputField
          id="article-source"
          label={t("sourceTitle")}
          maxLength={200}
          value={input.source_title}
          error={problemOf("source_title")}
          onValue={(value) => {
            change({ source_title: value });
          }}
        />
        <InputField
          id="article-url"
          label={t("sourceUrl")}
          type="url"
          inputMode="url"
          placeholder="https://"
          maxLength={500}
          value={input.source_url}
          error={problemOf("source_url")}
          onValue={(value) => {
            change({ source_url: value });
          }}
        />
        <div className="grid items-start gap-5 @min-[28rem]:grid-cols-2">
          <InputField
            id="article-checked"
            label={t("checkedOn")}
            type="date"
            value={input.checked_on ?? ""}
            error={problemOf("checked_on")}
            onValue={(value) => {
              change({ checked_on: value || null });
            }}
          />
          <InputField
            id="article-review"
            label={t("reviewDueOn")}
            hint={t("reviewHint")}
            type="date"
            value={input.review_due_on ?? ""}
            error={problemOf("review_due_on")}
            onValue={(value) => {
              change({ review_due_on: value || null });
            }}
          />
        </div>
      </FormSection>
      <SheetActions>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            loading={save.isPending && save.variables === "published"}
            disabled={save.isPending}
            onClick={() => {
              save.mutate("published");
            }}
          >
            {t(published ? "save" : "publish")}
          </Button>
          <Button
            type="button"
            variant="outline"
            loading={save.isPending && save.variables === "draft"}
            disabled={save.isPending}
            onClick={() => {
              save.mutate("draft");
            }}
          >
            {t(published ? "unpublish" : "saveDraft")}
          </Button>
          {article && !published ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDeleting(true);
              }}
            >
              {t("delete")}
            </Button>
          ) : null}
        </div>
      </SheetActions>
      {article ? (
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          tone="danger"
          title={t("deleteConfirm.title")}
          description={t("deleteConfirm.description")}
          confirmLabel={t("delete")}
          cancelLabel={tConfirm("cancel")}
          pending={remove.isPending}
          onConfirm={() => {
            remove.mutate(article.id);
          }}
        >
          <FormError message={remove.error ? errorMessage(remove.error) : undefined} />
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
