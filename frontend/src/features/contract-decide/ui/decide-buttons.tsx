"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { contractKeys, decideContract, type ContractToApprove } from "@/entities/contract";
import {
  Button,
  ConfirmDialog,
  FormError,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

type Decision = "approved" | "returned";

export function DecideButtons({ contract }: { contract: ContractToApprove }) {
  const t = useTranslations("features.contract-decide");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [asked, setAsked] = useState<Decision | null>(null);
  const [shown, setShown] = useState<Decision>("approved");
  const [note, setNote] = useState("");
  const decide = useMutation({
    mutationFn: (decision: Decision) =>
      decideContract(contract.id, { decision, note: note.trim() || null }),
    onSuccess: (_, decision) => {
      setAsked(null);
      toast.show({ title: t(`done.${decision}`), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: contractKeys.all });
    },
  });
  const ask = (decision: Decision) => {
    decide.reset();
    setShown(decision);
    setAsked(decision);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        onClick={() => {
          ask("approved");
        }}
      >
        {t("approve")}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          ask("returned");
        }}
      >
        {t("return")}
      </Button>
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAsked(null);
          }
        }}
        tone={shown === "returned" ? "danger" : "default"}
        title={t(`confirm.${shown}.title`, { title: contract.project_title })}
        description={t(`confirm.${shown}.description`)}
        confirmLabel={t(shown === "approved" ? "approve" : "return")}
        cancelLabel={t("back")}
        pending={decide.isPending}
        confirmDisabled={shown === "returned" && !note.trim()}
        onConfirm={() => {
          decide.mutate(shown);
        }}
      >
        <TextareaField
          id={`contract-note-${contract.id}`}
          label={t(shown === "approved" ? "noteOptional" : "note")}
          value={note}
          onValue={setNote}
          maxLength={2000}
        />
        <FormError message={decide.error ? errorMessage(decide.error) : undefined} />
      </ConfirmDialog>
    </div>
  );
}
