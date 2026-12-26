"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Letter, LetterMove } from "@/entities/letter";
import {
  Button,
  ConfirmDialog,
  FormError,
  Menu,
  Sheet,
  TextareaField,
  useErrorMessage,
  type MenuItem,
} from "@/shared/ui";
import { LetterSheet } from "./letter-form";
import { ReplyForm } from "./reply-form";
import { ResolutionForm } from "./resolution-form";
import { SendForm } from "./send-form";
import { useLetterMove } from "./use-letter-move";

const NOTE_MIN = 3;
const NOTE_MAX = 1000;

type Question = "approve" | "return" | "file" | "markSent" | "cancel";
type Panel = "resolution" | "send" | "reply" | "edit";

const needsNote: Record<Question, boolean> = {
  approve: false,
  return: true,
  file: true,
  markSent: false,
  cancel: false,
};

function toMove(question: Question, note: string): LetterMove {
  switch (question) {
    case "approve":
      return { action: "decide", body: { decision: "approved", note: note || null } };
    case "return":
      return { action: "decide", body: { decision: "returned", note } };
    case "file":
      return { action: "file-away", body: { note } };
    case "markSent":
      return { action: "mark-sent" };
    case "cancel":
      return { action: "cancel" };
  }
}

interface LetterActionsProps {
  letter: Letter;
  withApplications: boolean;
  onReplied: (reply: Letter) => void;
}

export function LetterActions({ letter, withApplications, onReplied }: LetterActionsProps) {
  const t = useTranslations("features.letter-process");
  const errorMessage = useErrorMessage();
  const [asked, setAsked] = useState<Question | null>(null);
  const [shown, setShown] = useState<Question>("approve");
  const [note, setNote] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [sheet, setSheet] = useState<Exclude<Panel, "edit">>("resolution");
  const move = useLetterMove(letter.id, () => {
    setAsked(null);
    setNote("");
  });
  const ask = (question: Question) => {
    move.reset();
    setNote("");
    setShown(question);
    setAsked(question);
  };
  const buttons = [
    ...(letter.can_decide ? (["approve", "return"] as const) : []),
    ...(letter.can_mark_sent ? (["markSent"] as const) : []),
  ];
  const more: MenuItem[] = [
    ...(letter.can_edit
      ? [
          {
            id: "edit",
            label: t("actions.edit"),
            onSelect: () => {
              setPanel("edit");
            },
          },
        ]
      : []),
    ...(letter.can_file
      ? [
          {
            id: "file",
            label: t("questions.file.button"),
            onSelect: () => {
              ask("file");
            },
          },
        ]
      : []),
    ...(letter.can_cancel
      ? [
          {
            id: "cancel",
            label: t("questions.cancel.button"),
            tone: "danger" as const,
            onSelect: () => {
              ask("cancel");
            },
          },
        ]
      : []),
  ];
  const asksNote = shown === "approve" || needsNote[shown];
  const close = () => {
    setPanel(null);
  };
  const open = (next: Panel) => {
    if (next !== "edit") {
      setSheet(next);
    }
    setPanel(next);
  };

  return (
    <div className="flex flex-wrap gap-2 empty:hidden">
      {letter.can_resolve ? (
        <Button
          type="button"
          variant={letter.resolutions.length === 0 ? "default" : "outline"}
          onClick={() => {
            open("resolution");
          }}
        >
          {t(letter.resolutions.length === 0 ? "actions.resolve" : "actions.resolveAgain")}
        </Button>
      ) : null}
      {letter.can_send ? (
        <Button
          type="button"
          onClick={() => {
            open("send");
          }}
        >
          {t("actions.send")}
        </Button>
      ) : null}
      {letter.can_reply ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            open("reply");
          }}
        >
          {t("actions.reply")}
        </Button>
      ) : null}
      {buttons.map((question) => (
        <Button
          key={question}
          type="button"
          variant={question === "return" ? "outline" : "default"}
          onClick={() => {
            ask(question);
          }}
        >
          {t(`questions.${question}.button`)}
        </Button>
      ))}
      {more.length > 0 ? (
        <Menu
          items={more}
          trigger={
            <Button type="button" variant="outline">
              {t("actions.more")}
              <ChevronDown aria-hidden="true" />
            </Button>
          }
        />
      ) : null}
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAsked(null);
          }
        }}
        tone={shown === "cancel" ? "danger" : "default"}
        title={t(`questions.${shown}.title`)}
        description={t(`questions.${shown}.description`)}
        confirmLabel={t(`questions.${shown}.button`)}
        cancelLabel={t("actions.back")}
        pending={move.isPending}
        confirmDisabled={needsNote[shown] && note.trim().length < NOTE_MIN}
        onConfirm={() => {
          move.mutate(toMove(shown, note.trim()));
        }}
      >
        {asksNote ? (
          <TextareaField
            id="letter-note-text"
            label={t(shown === "file" ? "noteWhy" : needsNote[shown] ? "noteFix" : "noteFree")}
            rows={4}
            maxLength={NOTE_MAX}
            value={note}
            onValue={setNote}
          />
        ) : null}
        <FormError message={move.error ? errorMessage(move.error) : undefined} />
      </ConfirmDialog>
      <Sheet
        open={panel !== null && panel !== "edit"}
        onOpenChange={close}
        title={t(`${sheet}.title`)}
        description={t(`${sheet}.lead`)}
        closeLabel={t("form.close")}
      >
        {sheet === "send" ? <SendForm letterId={letter.id} onSaved={close} /> : null}
        {sheet === "reply" ? <ReplyForm letter={letter} onReplied={onReplied} /> : null}
        {sheet === "resolution" ? <ResolutionForm letterId={letter.id} onSaved={close} /> : null}
      </Sheet>
      <LetterSheet
        open={panel === "edit"}
        onOpenChange={close}
        direction={letter.direction}
        letter={letter}
        withApplications={withApplications}
        onSaved={close}
      />
    </div>
  );
}
