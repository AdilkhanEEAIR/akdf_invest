"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import {
  expertises,
  isExpertise,
  opinionKeys,
  requestOpinion,
  useExperts,
  type Expertise,
} from "@/entities/expert-opinion";
import { afterWorkdays, isoDay } from "@/shared/lib";
import {
  Button,
  Form,
  FormError,
  InputField,
  SelectField,
  Sheet,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const DEFAULT_DAYS = 5;

interface RequestOpinionButtonProps {
  applicationId: string;
  waiting: readonly Expertise[];
}

function RequestForm({
  applicationId,
  waiting,
  onDone,
}: RequestOpinionButtonProps & { onDone: () => void }) {
  const t = useTranslations("features.opinion-request");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const experts = useExperts(true);
  const free = expertises.filter((kind) => !waiting.includes(kind));
  const [today] = useState(() => isoDay(new Date()));
  const [expertise, setExpertise] = useState<Expertise>(free[0] ?? "legal");
  const [expert, setExpert] = useState("");
  const [due, setDue] = useState(() => afterWorkdays(today, DEFAULT_DAYS));
  const [question, setQuestion] = useState("");
  const people = (experts.data?.items ?? []).filter((item) => item.expertise === expertise);
  const chosen = people.some((item) => item.id === expert) ? expert : (people[0]?.id ?? "");
  const sending = useMutation({
    mutationFn: () =>
      requestOpinion(applicationId, {
        expertise,
        assigned_to_id: chosen,
        due_on: due,
        question: question.trim() || null,
      }),
    onSuccess: () => {
      toast.show({ title: t("sent"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: opinionKeys.all });
      onDone();
    },
  });
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    sending.mutate();
  };
  return (
    <Form onSubmit={submit} className="flex flex-col gap-5">
      <SelectField
        id="opinion-expertise"
        label={t("expertise")}
        value={expertise}
        options={free.map((value) => ({ value, label: tExpertise(value) }))}
        onValue={(value) => {
          if (isExpertise(value)) {
            setExpertise(value);
          }
        }}
      />
      <SelectField
        id="opinion-expert"
        label={t("expert")}
        value={chosen}
        options={people.map((item) => ({ value: item.id, label: item.full_name }))}
        disabled={people.length === 0}
        hint={experts.data && people.length === 0 ? t("noExperts") : undefined}
        onValue={setExpert}
      />
      <InputField
        id="opinion-due"
        type="date"
        required
        label={t("due")}
        min={today}
        value={due}
        onValue={setDue}
      />
      <TextareaField
        id="opinion-question"
        label={t("question")}
        hint={t("questionHint")}
        rows={5}
        maxLength={1000}
        value={question}
        onValue={setQuestion}
      />
      <FormError message={sending.error ? errorMessage(sending.error) : undefined} />
      <Button type="submit" loading={sending.isPending} disabled={chosen === "" || due === ""}>
        {t("send")}
      </Button>
    </Form>
  );
}

export function RequestOpinionButton({ applicationId, waiting }: RequestOpinionButtonProps) {
  const t = useTranslations("features.opinion-request");
  const [open, setOpen] = useState(false);
  if (waiting.length === expertises.length) {
    return null;
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("open")}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={t("open")} closeLabel={t("close")}>
        <RequestForm
          applicationId={applicationId}
          waiting={waiting}
          onDone={() => {
            setOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}
