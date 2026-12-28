"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { portfolioKeys } from "@/entities/portfolio-project";
import { createVisit } from "@/entities/site-visit";
import { isoDay } from "@/shared/lib";
import {
  Button,
  FileField,
  Form,
  FormError,
  InputField,
  TextareaField,
  useErrorMessage,
} from "@/shared/ui";

const MAX_PHOTOS = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const MIN_TEXT = 3;

export function VisitForm({ projectId, onSaved }: { projectId: string; onSaved: () => void }) {
  const t = useTranslations("features.visit-record.form");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [today] = useState(() => isoDay(new Date()));
  const [visitedOn, setVisitedOn] = useState(today);
  const [participants, setParticipants] = useState("");
  const [findings, setFindings] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [checked, setChecked] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      createVisit(projectId, {
        visited_on: visitedOn,
        participants: participants.trim(),
        findings: findings.trim(),
        photos,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });
  const heavy = photos.find((photo) => photo.size > MAX_BYTES);
  const errors = {
    date: visitedOn && visitedOn <= today ? undefined : t("dateRequired"),
    participants: participants.trim().length < MIN_TEXT ? t("participantsRequired") : undefined,
    findings: findings.trim().length < MIN_TEXT ? t("findingsRequired") : undefined,
    photos:
      photos.length > MAX_PHOTOS
        ? t("tooMany")
        : heavy
          ? t("tooHeavy", { name: heavy.name })
          : undefined,
  };
  const shown = checked ? errors : null;

  return (
    <Form
      own
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (Object.values(errors).every((error) => error === undefined)) {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <InputField
        id="visit-date"
        type="date"
        max={today}
        label={t("date")}
        value={visitedOn}
        onValue={setVisitedOn}
        error={shown?.date}
      />
      <InputField
        id="visit-participants"
        label={t("participants")}
        hint={t("participantsHint")}
        value={participants}
        onValue={setParticipants}
        maxLength={500}
        error={shown?.participants}
      />
      <TextareaField
        id="visit-findings"
        label={t("findings")}
        value={findings}
        onValue={setFindings}
        maxLength={5000}
        error={shown?.findings}
      />
      <FileField
        id="visit-photos"
        label={t("photos")}
        hint={t("photosHint")}
        chooseLabel={t("choose")}
        accept=".jpg,.jpeg,.png"
        multiple
        files={photos}
        onFiles={setPhotos}
        error={errors.photos}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t("save")}
      </Button>
    </Form>
  );
}
