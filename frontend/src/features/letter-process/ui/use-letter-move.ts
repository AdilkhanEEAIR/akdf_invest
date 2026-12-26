"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { assignmentKeys } from "@/entities/assignment";
import { letterKeys, moveLetter, type LetterMove } from "@/entities/letter";
import { useToast } from "@/shared/ui";

function toastOf(move: LetterMove) {
  return move.action === "decide" ? move.body.decision : move.action;
}

export function useLetterMove(letterId: string, onDone: () => void) {
  const t = useTranslations("shared.toast.letter");
  const toast = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (move: LetterMove) => moveLetter(letterId, move),
    onSuccess: (saved, move) => {
      const key = toastOf(move);
      toast.show({
        title: key === "mark-sent" ? t(key, { number: saved.number ?? "" }) : t(key),
        tone: "success",
      });
      onDone();
    },
    onSettled: (_saved, _error, move) => {
      void queryClient.invalidateQueries({ queryKey: letterKeys.all });
      if (move.action === "resolutions") {
        void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
      }
    },
  });
}
