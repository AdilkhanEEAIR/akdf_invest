"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { finishMeeting, meetingKeys, type Meeting } from "@/entities/meeting";
import { Button, ConfirmButton, FormError, Sheet, useErrorMessage, useToast } from "@/shared/ui";
import { MeetingForm } from "./meeting-form";

export function PlanMeetingButton({
  meeting = null,
  onSaved,
}: {
  meeting?: Meeting | null;
  onSaved?: (saved: Meeting) => void;
}) {
  const t = useTranslations("features.meeting-plan");
  const [open, setOpen] = useState(false);
  const title = t(meeting ? "edit" : "open");
  return (
    <>
      <Button
        type="button"
        variant={meeting ? "outline" : "default"}
        onClick={() => {
          setOpen(true);
        }}
      >
        {title}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={title} closeLabel={t("close")}>
        <MeetingForm
          meeting={meeting}
          onSaved={(saved) => {
            setOpen(false);
            onSaved?.(saved);
          }}
        />
      </Sheet>
    </>
  );
}

export function FinishMeetingButtons({ meeting }: { meeting: Meeting }) {
  const t = useTranslations("features.meeting-plan");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const finishing = useMutation({
    mutationFn: (action: "hold" | "cancel") => finishMeeting(meeting.id, action),
    onSuccess: (saved) => {
      toast.show({
        title: t(saved.status === "held" ? "hold.done" : "cancel.done"),
        tone: "success",
      });
      void queryClient.invalidateQueries({ queryKey: meetingKeys.all });
    },
  });
  return (
    <>
      <ConfirmButton
        disabled={!meeting.can_hold}
        pending={finishing.isPending}
        title={t("hold.title")}
        description={t("hold.description")}
        confirmLabel={t("hold.confirm")}
        onConfirm={() => {
          finishing.mutate("hold");
        }}
      >
        {t("hold.open")}
      </ConfirmButton>
      {meeting.can_hold ? null : <p className="text-xs text-fg-muted">{t("hold.early")}</p>}
      <ConfirmButton
        variant="ghost"
        tone="danger"
        pending={finishing.isPending}
        title={t("cancel.title")}
        description={t("cancel.description")}
        confirmLabel={t("cancel.confirm")}
        onConfirm={() => {
          finishing.mutate("cancel");
        }}
      >
        {t("cancel.open")}
      </ConfirmButton>
      <FormError message={finishing.error ? errorMessage(finishing.error) : undefined} />
    </>
  );
}
