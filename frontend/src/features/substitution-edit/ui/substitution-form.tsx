"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  createSubstitution,
  LONGEST_SUBSTITUTION_DAYS,
  substitutionKeys,
  type SubstitutionList,
} from "@/entities/substitution";
import { isApiError } from "@/shared/api";
import { addDays, isoDay } from "@/shared/lib";
import {
  Button,
  Form,
  FormError,
  InputField,
  SelectField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const refusals = ["invalid", "in_past", "before_start", "too_long", "overlap", "busy"] as const;

interface SubstitutionFormProps {
  userId: string | null;
  people: SubstitutionList["people"];
  onSaved: () => void;
}

export function SubstitutionForm({ userId, people, onSaved }: SubstitutionFormProps) {
  const t = useTranslations("features.substitution-edit");
  const tToast = useTranslations("shared.toast");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [today] = useState(() => isoDay(new Date()));
  const [substitute, setSubstitute] = useState("");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState("");
  const [checked, setChecked] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      createSubstitution(userId, { substitute_id: substitute, starts_on: start, ends_on: end }),
    onSuccess: () => {
      toast.show({ title: tToast("substitutionSet"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: substitutionKeys.all });
      onSaved();
    },
  });
  const refused = (field: string): string | undefined => {
    const detail = isApiError(save.error)
      ? save.error.details.find((item) => item.field === field)
      : undefined;
    const code = refusals.find((item) => item === detail?.code);
    return code ? t(`errors.${field === "substitute_id" ? "person" : "dates"}.${code}`) : undefined;
  };
  const last = addDays(start || today, LONGEST_SUBSTITUTION_DAYS - 1);
  const errors = {
    substitute: substitute ? undefined : t("errors.choose"),
    start: !start || start < today ? t("errors.dates.in_past") : undefined,
    end: !end
      ? t("errors.end")
      : end < start
        ? t("errors.dates.before_start")
        : end > last
          ? t("errors.dates.too_long")
          : undefined,
  };
  const explained = refused("substitute_id") ?? refused("starts_on") ?? refused("ends_on");
  const change = (set: (value: string) => void) => (value: string) => {
    save.reset();
    set(value);
  };

  return (
    <Form
      own
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!errors.substitute && !errors.start && !errors.end) {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error && !explained ? errorMessage(save.error) : undefined} />
      <SelectField
        id="substitution-person"
        label={t("person")}
        placeholder={t("choose")}
        value={substitute}
        onValue={change(setSubstitute)}
        options={people.map((person) => ({ value: person.id, label: person.full_name }))}
        error={refused("substitute_id") ?? (checked ? errors.substitute : undefined)}
      />
      <div className="grid gap-4 @min-[40rem]:grid-cols-2">
        <InputField
          id="substitution-start"
          type="date"
          label={t("start")}
          min={today}
          value={start}
          onValue={change(setStart)}
          error={refused("starts_on") ?? (checked ? errors.start : undefined)}
        />
        <InputField
          id="substitution-end"
          type="date"
          label={t("end")}
          min={start || today}
          max={last}
          value={end}
          onValue={change(setEnd)}
          error={refused("ends_on") ?? (checked ? errors.end : undefined)}
        />
      </div>
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t("save")}
      </Button>
    </Form>
  );
}
