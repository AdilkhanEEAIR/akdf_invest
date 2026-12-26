"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  addCompanyLink,
  companyLinkKeys,
  manualRelations,
  type PartyKind,
  type Relation,
} from "@/entities/company-link";
import {
  Button,
  ChoiceGroup,
  FormError,
  InputField,
  SelectField,
  Sheet,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const MIN_NAME = 2;
const MIN_DETAIL = 3;
const INN = /^\d{14}$/;

function LinkForm({ applicationId, onSaved }: { applicationId: string; onSaved: () => void }) {
  const t = useTranslations("features.company-link-edit.add");
  const tRelation = useTranslations("entities.company-link.relations");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<PartyKind>("person");
  const [name, setName] = useState("");
  const [inn, setInn] = useState("");
  const [relation, setRelation] = useState<Relation>("relative");
  const [detail, setDetail] = useState("");
  const [checked, setChecked] = useState(false);
  const number = kind === "company" ? inn.trim() : "";
  const errors = {
    name: name.trim().length < MIN_NAME ? t("errors.name") : undefined,
    inn: number && !INN.test(number) ? t("errors.inn") : undefined,
    detail: detail.trim().length < MIN_DETAIL ? t("errors.detail") : undefined,
  };
  const save = useMutation({
    mutationFn: () =>
      addCompanyLink(applicationId, {
        kind,
        name: name.trim(),
        inn: number || null,
        relation,
        detail: detail.trim(),
      }),
    onSuccess: (links) => {
      queryClient.setQueryData(companyLinkKeys.detail(applicationId), links);
      onSaved();
    },
  });
  const available = manualRelations.filter(
    (value) => kind === "person" || (value !== "relative" && value !== "manager"),
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        const first = (["name", "inn", "detail"] as const).find((field) => errors[field]);
        if (first) {
          document.getElementById(`company-link-${first}`)?.focus();
        } else {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <ChoiceGroup
        legend={t("kind")}
        className="grid-cols-2"
        options={(["person", "company"] as const).map((value) => ({
          value,
          label: t(`kinds.${value}`),
        }))}
        value={kind}
        onValue={(next) => {
          setKind(next);
          setRelation(next === "person" ? "relative" : "affiliate");
        }}
      />
      <InputField
        id="company-link-name"
        label={t(kind === "person" ? "personName" : "companyName")}
        value={name}
        onValue={setName}
        maxLength={200}
        error={checked ? errors.name : undefined}
      />
      {kind === "company" ? (
        <InputField
          id="company-link-inn"
          label={t("inn")}
          hint={t("innHint")}
          inputMode="numeric"
          value={inn}
          onValue={setInn}
          maxLength={14}
          error={checked ? errors.inn : undefined}
        />
      ) : null}
      <SelectField
        id="company-link-relation"
        label={t("relation")}
        value={relation}
        onValue={(next) => {
          setRelation(available.find((value) => value === next) ?? "affiliate");
        }}
        options={available.map((value) => ({ value, label: tRelation(value) }))}
      />
      <TextareaField
        id="company-link-detail"
        label={t("detail")}
        hint={t("detailHint")}
        rows={3}
        value={detail}
        onValue={setDetail}
        maxLength={300}
        error={checked ? errors.detail : undefined}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t("save")}
      </Button>
    </form>
  );
}

export function AddLinkButton({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.company-link-edit.add");
  const toast = useToast();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("open")}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("title")}
        description={t("description")}
        closeLabel={t("close")}
      >
        <LinkForm
          applicationId={applicationId}
          onSaved={() => {
            setOpen(false);
            toast.show({ title: t("saved"), tone: "success" });
          }}
        />
      </Sheet>
    </>
  );
}
