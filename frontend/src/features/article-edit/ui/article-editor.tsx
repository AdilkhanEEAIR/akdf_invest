"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Article, OpenQuestion } from "@/entities/knowledge";
import { ConfirmDialog, Sheet } from "@/shared/ui";
import { ArticleForm } from "./article-form";

export interface ArticleTarget {
  article: Article | null;
  question: OpenQuestion | null;
}

interface ArticleEditorProps {
  target: ArticleTarget | null;
  onClose: () => void;
}

export function ArticleEditor({ target, onClose }: ArticleEditorProps) {
  const t = useTranslations("features.article-edit");
  const [changed, setChanged] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    setChanged(false);
    setLeaving(false);
    onClose();
  };

  return (
    <Sheet
      open={target !== null}
      onOpenChange={() => {
        if (changed) {
          setLeaving(true);
        } else {
          close();
        }
      }}
      title={t(target?.article ? "editTitle" : "newTitle")}
      closeLabel={t("close")}
    >
      {target ? (
        <ArticleForm
          article={target.article}
          question={target.question}
          onChanged={() => {
            setChanged(true);
          }}
          onDone={close}
        />
      ) : null}
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={t("leave.title")}
        description={t("leave.description")}
        confirmLabel={t("leave.action")}
        cancelLabel={t("leave.stay")}
        tone="danger"
        onConfirm={close}
      />
    </Sheet>
  );
}
