"use client";

import { useTranslations } from "next-intl";
import type { Meeting } from "@/entities/meeting";
import { Mark } from "@/shared/ui";

export type MeetingRole = "analyst" | "board";

const tones = { planned: "info", held: "good", cancelled: "none" } as const;

export function MeetingStatus({ status }: { status: Meeting["status"] }) {
  const t = useTranslations("pages.board-meetings.statuses");
  return <Mark tone={tones[status]}>{t(status)}</Mark>;
}
