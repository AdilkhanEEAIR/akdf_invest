"use client";

import { useMutation } from "@tanstack/react-query";
import { ExternalLink, ThumbsDown, ThumbsUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn, dayFormat } from "@/shared/lib";
import { rateAnswer, type AnswerRating, type AnswerSource } from "../api/assistant-api";

export function AnswerSources({ sources }: { sources: AnswerSource[] }) {
  const t = useTranslations("features.assistant-chat");
  const locale = useLocale();
  const dates = dayFormat(locale, { day: "numeric", month: "short", year: "numeric" });

  return (
    <ul aria-label={t("sources.label")} className="mt-2 flex flex-col gap-1">
      {sources.map((source) => (
        <li key={source.url} className="flex items-start gap-1.5 text-xs text-fg-muted">
          <ExternalLink aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
            >
              {source.title}
              <span className="sr-only"> ({t("sources.newTab")})</span>
            </a>
            {", "}
            {t("sources.checked", { date: dates(source.checked_on) })}
          </span>
        </li>
      ))}
    </ul>
  );
}

const ratings = [
  { value: "up", icon: ThumbsUp },
  { value: "down", icon: ThumbsDown },
] as const;

interface RatingButtonsProps {
  dialogId: string;
  rating: AnswerRating | null;
  onRated: (rating: AnswerRating) => void;
}

export function RatingButtons({ dialogId, rating, onRated }: RatingButtonsProps) {
  const t = useTranslations("features.assistant-chat.rating");
  const rate = useMutation({
    mutationFn: (value: AnswerRating) => rateAnswer(dialogId, value),
    onSuccess: (_data, value) => {
      onRated(value);
    },
  });

  return (
    <div role="group" aria-label={t("label")} className="mt-2 flex flex-wrap items-center gap-2">
      {ratings.map(({ value, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={rating === value}
          disabled={rate.isPending}
          onClick={() => {
            if (rating !== value) {
              rate.mutate(value);
            }
          }}
          className={cn(
            "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
            rating === value
              ? "border-brand bg-brand text-fg-on-brand"
              : "border-line text-fg-muted hover:border-line-brand hover:text-fg-brand",
          )}
        >
          <Icon aria-hidden="true" className="size-3.5" />
          {t(value)}
        </button>
      ))}
      {rate.isError ? (
        <span role="alert" className="text-xs text-fg-danger">
          {t("failed")}
        </span>
      ) : null}
    </div>
  );
}
