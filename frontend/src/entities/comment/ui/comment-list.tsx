"use client";

import { useLocale } from "next-intl";
import type { Comment } from "../model/schema";
import { dateTimeFormat } from "@/shared/lib";

export function CommentList({ comments }: { comments: Comment[] }) {
  const locale = useLocale();
  const time = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <ul className="flex flex-col gap-3">
      {comments.map((comment) => (
        <li key={comment.id} className="rounded-lg border p-3 text-sm">
          <p className="text-xs text-fg-muted">
            {comment.author_name} · {time.format(new Date(comment.created_at))}
          </p>
          <p className="mt-1 whitespace-pre-line">{comment.body}</p>
        </li>
      ))}
    </ul>
  );
}
