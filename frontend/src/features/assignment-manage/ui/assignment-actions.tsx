"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  assignmentKeys,
  moveAssignment,
  type Assignment,
  type AssignmentAction,
} from "@/entities/assignment";
import {
  Button,
  ConfirmDialog,
  FormError,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const WORDS_MAX = 1000;

export function AssignmentActions({ assignment }: { assignment: Assignment }) {
  const t = useTranslations("features.assignment-manage.actions");
  const tToast = useTranslations("shared.toast.assignment");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [asked, setAsked] = useState<AssignmentAction | null>(null);
  const [shown, setShown] = useState<AssignmentAction>("finish");
  const [words, setWords] = useState("");
  const move = useMutation({
    mutationFn: (action: AssignmentAction) => moveAssignment(assignment.id, action, words),
    onSuccess: (_, action) => {
      setAsked(null);
      setWords("");
      toast.show({ title: tToast(action), tone: "success" });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
    },
  });
  const available = [
    ...(assignment.can_finish ? (["finish"] as const) : []),
    ...(assignment.can_judge ? (["accept", "return"] as const) : []),
    ...(assignment.can_cancel ? (["cancel"] as const) : []),
  ];

  if (available.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {available.map((action, index) => (
        <Button
          key={action}
          type="button"
          variant={action === "cancel" ? "ghost" : index === 0 ? "default" : "outline"}
          onClick={() => {
            move.reset();
            setShown(action);
            setAsked(action);
          }}
        >
          {t(`${action}.button`)}
        </Button>
      ))}
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAsked(null);
          }
        }}
        tone={shown === "cancel" ? "danger" : "default"}
        title={t(`${shown}.title`)}
        description={t(`${shown}.description`)}
        confirmLabel={t(`${shown}.button`)}
        cancelLabel={t("back")}
        pending={move.isPending}
        confirmDisabled={shown === "return" && !words.trim()}
        onConfirm={() => {
          move.mutate(shown);
        }}
      >
        {shown === "accept" ? null : (
          <TextareaField
            id="assignment-words"
            label={t(`${shown}.field`)}
            rows={4}
            maxLength={WORDS_MAX}
            value={words}
            onValue={setWords}
          />
        )}
        <FormError message={move.error ? errorMessage(move.error) : undefined} />
      </ConfirmDialog>
    </div>
  );
}
