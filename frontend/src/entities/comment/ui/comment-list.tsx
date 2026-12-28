"use client";

import { useLocale } from "next-intl";
import { dateTimeFormat } from "@/shared/lib";
import { initialsOf, insetClass, riseStyle } from "@/shared/ui";
import type { Comment } from "../model/schema";

export function CommentList({ comments }: { comments: Comment[] }) {
  const locale = useLocale();
  const time = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <ul className="flex flex-col gap-4">
      {comments.map((comment, index) => (
        <li key={comment.id} className="rise flex gap-3" style={riseStyle(index)}>
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-fg-brand"
          >
            {initialsOf(comment.author_name)}
          </span>
          <div className={`${insetClass} min-w-0 flex-1 rounded-tl-sm`}>
            <p className="text-xs text-fg-muted">
              {comment.author_name} · {time.format(new Date(comment.created_at))}
            </p>
            <p className="mt-1 break-words whitespace-pre-line text-fg">{comment.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
