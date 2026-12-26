"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useArticles, useOpenQuestions } from "@/entities/knowledge";
import { ArticleEditor, type ArticleTarget } from "@/features/article-edit";
import { PageHeader, TabPanel, Tabs } from "@/shared/ui";
import { AiSections } from "@/widgets/ai-sections";
import { ArticleList } from "./article-list";
import { OpenQuestions } from "./open-questions";

type Tab = "articles" | "questions";

export function AdminKnowledgePage() {
  const t = useTranslations("pages.admin-knowledge");
  const [tab, setTab] = useState<Tab>("articles");
  const [target, setTarget] = useState<ArticleTarget | null>(null);
  const articles = useArticles();
  const questions = useOpenQuestions(1);
  const published = articles.data?.filter((item) => item.status === "published").length;
  const waiting = questions.data?.total;

  return (
    <div className="flex max-w-[60rem] flex-col gap-5">
      <PageHeader
        title={t("title")}
        description={published === undefined ? undefined : t("lead", { count: published })}
      />
      <AiSections current="knowledge" />
      <div className="flex flex-col">
        <Tabs
          label={t("title")}
          tabs={[
            { id: "articles", label: t("tabs.articles") },
            {
              id: "questions",
              label: waiting ? `${t("tabs.questions")} ${String(waiting)}` : t("tabs.questions"),
            },
          ]}
          value={tab}
          onChange={setTab}
        />
        <TabPanel id={tab}>
          {tab === "articles" ? (
            <ArticleList
              onOpen={(article) => {
                setTarget({ article, question: null });
              }}
            />
          ) : (
            <OpenQuestions
              onWrite={(question) => {
                setTarget({ article: null, question });
              }}
            />
          )}
        </TabPanel>
      </div>
      <ArticleEditor
        target={target}
        onClose={() => {
          setTarget(null);
        }}
      />
    </div>
  );
}
