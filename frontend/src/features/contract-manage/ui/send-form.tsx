"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  contractKeys,
  sendContract,
  useApprovers,
  type Approver,
  type Contract,
} from "@/entities/contract";
import { Button, FormError, QueryState, SelectField, useErrorMessage } from "@/shared/ui";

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
          <SelectField
            id="contract-approver"
            label={t("add")}
            hint={t("hint")}
            value=""
            placeholder={t("choose")}
            disabled={chosen.length >= MAX_APPROVERS}
            onValue={(id) => {
              if (id) {
                setChosen([...chosen, id]);
              }
            }}
            options={items
              .filter((person) => !chosen.includes(person.id))
              .map((person) => ({ value: person.id, label: nameOf(person) }))}
            error={checked && chosen.length === 0 ? t("required") : undefined}
          />
          {chosen.length > 0 ? (
            <ol aria-label={t("order")} className="flex flex-col border-t border-line">
              {chosen.map((id, index) => {
                const person = items.find((item) => item.id === id);
                const name = person ? nameOf(person) : id;
                return (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-2 border-b border-line py-2"
                  >
                    <span className="min-w-0 break-words text-fg">
                      {`${String(index + 1)}. ${name}`}
                    </span>
                    <span className="flex shrink-0">
                      {index > 0 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("up", { name })}
                          onClick={() => {
                            const next = chosen.filter((item) => item !== id);
                            next.splice(index - 1, 0, id);
                            setChosen(next);
                          }}
                        >
                          <ArrowUp aria-hidden="true" />
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("remove", { name })}
                        onClick={() => {
                          setChosen(chosen.filter((item) => item !== id));
                        }}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : null}
          <Button type="submit" className="w-fit" loading={send.isPending}>
            {t("submit")}
          </Button>
        </form>
      )}
    </QueryState>
  );
}
