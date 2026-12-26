"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useAssignmentPeople } from "@/entities/assignment";
import { Button, FormError, OrderedPicker, QueryState, useErrorMessage } from "@/shared/ui";
import { useLetterMove } from "./use-letter-move";

const MAX_APPROVERS = 5;

interface SendFormProps {
  letterId: string;
  onSaved: () => void;
}

export function SendForm({ letterId, onSaved }: SendFormProps) {
  const t = useTranslations("features.letter-process.send");
  const tRole = useTranslations("features.assignment-manage.form.roles");
  const errorMessage = useErrorMessage();
  const people = useAssignmentPeople();
  const [chosen, setChosen] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const move = useLetterMove(letterId, onSaved);

  return (
    <QueryState query={people} rows={3}>
      {(items) => (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            setChecked(true);
            if (chosen.length > 0) {
              move.mutate({ action: "send", body: { approver_ids: chosen } });
            }
          }}
        >
          <FormError message={move.error ? errorMessage(move.error) : undefined} />
          <OrderedPicker
            id="letter-approver"
            label={t("add")}
            hint={t("hint")}
            placeholder={t("choose")}
            orderLabel={t("order")}
            upLabel={(name) => t("up", { name })}
            removeLabel={(name) => t("remove", { name })}
            options={items.map((person) => ({
              value: person.id,
              label: `${person.full_name}, ${tRole(person.role)}`,
            }))}
            value={chosen}
            onValue={setChosen}
            max={MAX_APPROVERS}
            error={checked && chosen.length === 0 ? t("required") : undefined}
          />
          <Button type="submit" className="w-fit" loading={move.isPending}>
            {t("submit")}
          </Button>
        </form>
      )}
    </QueryState>
  );
}
