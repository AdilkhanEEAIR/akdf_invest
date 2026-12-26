"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  contractKeys,
  sendContract,
  useApprovers,
  type Approver,
  type Contract,
} from "@/entities/contract";
import { Button, FormError, OrderedPicker, QueryState, useErrorMessage } from "@/shared/ui";

const MAX_APPROVERS = 5;

interface SendFormProps {
  contract: Contract;
  onSaved: () => void;
}

export function SendForm({ contract, onSaved }: SendFormProps) {
  const t = useTranslations("features.contract-manage.send");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const approvers = useApprovers();
  const [chosen, setChosen] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const send = useMutation({
    mutationFn: () => sendContract(contract.id, chosen),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contractKeys.all });
      onSaved();
    },
  });
  const nameOf = (person: Approver) =>
    `${person.full_name}, ${person.expertise ? tExpertise(person.expertise) : t("board")}`;

  return (
    <QueryState query={approvers} rows={3}>
      {({ items }) => (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            setChecked(true);
            if (chosen.length > 0) {
              send.mutate();
            }
          }}
        >
          <FormError message={send.error ? errorMessage(send.error) : undefined} />
          <OrderedPicker
            id="contract-approver"
            label={t("add")}
            hint={t("hint")}
            placeholder={t("choose")}
            orderLabel={t("order")}
            upLabel={(name) => t("up", { name })}
            removeLabel={(name) => t("remove", { name })}
            options={items.map((person) => ({ value: person.id, label: nameOf(person) }))}
            value={chosen}
            onValue={setChosen}
            max={MAX_APPROVERS}
            error={checked && chosen.length === 0 ? t("required") : undefined}
          />
          <Button type="submit" className="w-fit" loading={send.isPending}>
            {t("submit")}
          </Button>
        </form>
      )}
    </QueryState>
  );
}
