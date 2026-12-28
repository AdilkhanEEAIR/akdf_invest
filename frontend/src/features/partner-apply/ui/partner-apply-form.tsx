"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  applyAsPartner,
  partnerKinds,
  partnerLanguages,
  type PartnerInput,
  type PartnerLanguage,
} from "@/entities/partner";
import { localizedName, useRegions } from "@/entities/reference";
import {
  Button,
  FormError,
  InputField,
  SelectField,
  TextareaField,
  ToggleChip,
  useErrorMessage,
} from "@/shared/ui";

const NAME_MIN = 3;
const ABOUT_MIN = 20;
const ABOUT_MAX = 500;
const CONTACT_MIN = 5;
const LINE_MAX = 200;

export function PartnerApplyForm({ onSent }: { onSent?: () => void }) {
  const t = useTranslations("features.partner-apply");
  const tPartner = useTranslations("entities.partner");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const regions = useRegions();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("");
  const [regionId, setRegionId] = useState("");
  const [languages, setLanguages] = useState<PartnerLanguage[]>([]);
  const [about, setAbout] = useState("");
  const [contact, setContact] = useState("");
  const [checked, setChecked] = useState(false);
  const send = useMutation({
    mutationFn: (input: PartnerInput) => applyAsPartner(input),
    onSuccess: () => onSent?.(),
  });
  const chosenKind = partnerKinds.find((item) => item === kind);
  const errors = {
    name: name.trim().length < NAME_MIN ? t("errors.name") : undefined,
    kind: chosenKind ? undefined : t("errors.kind"),
    region: regionId ? undefined : t("errors.region"),
    languages: languages.length > 0 ? undefined : t("errors.languages"),
    about: about.trim().length < ABOUT_MIN ? t("errors.about", { count: ABOUT_MIN }) : undefined,
    contact: contact.trim().length < CONTACT_MIN ? t("errors.contact") : undefined,
  };
  const shown: Partial<typeof errors> = checked ? errors : {};

  if (send.isSuccess) {
    return (
      <div role="status" className="flex flex-col gap-1">
        <p className="text-lg font-semibold text-fg">{t("sent.title")}</p>
        <p className="text-fg-muted">{t("sent.text")}</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex max-w-xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!chosenKind || Object.values(errors).some(Boolean)) {
          return;
        }
        send.mutate({
          name: name.trim(),
          kind: chosenKind,
          region_id: regionId,
          languages,
          about: about.trim(),
          contact: contact.trim(),
        });
      }}
    >
      <InputField
        id="partner-name"
        label={t("name")}
        value={name}
        maxLength={LINE_MAX}
        autoComplete="organization"
        error={shown.name}
        onValue={setName}
      />
      <div className="grid gap-5 @min-[36rem]:grid-cols-2">
        <SelectField
          id="partner-kind"
          label={t("kind")}
          value={kind}
          placeholder={t("choose")}
          options={partnerKinds.map((value) => ({ value, label: tPartner(`kinds.${value}`) }))}
          error={shown.kind}
          onValue={setKind}
        />
        <SelectField
          id="partner-region"
          label={t("region")}
          value={regionId}
          placeholder={t("choose")}
          options={(regions.data ?? []).map((region) => ({
            value: region.id,
            label: localizedName(region, locale),
          }))}
          error={shown.region}
          onValue={setRegionId}
        />
      </div>
      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={shown.languages ? "partner-languages-error" : undefined}
      >
        <legend className="mb-1 text-sm font-medium text-fg">{t("languages")}</legend>
        <div className="flex flex-wrap gap-2">
          {partnerLanguages.map((language) => (
            <ToggleChip
              key={language}
              pressed={languages.includes(language)}
              onPressedChange={(pressed) => {
                setLanguages((current) =>
                  partnerLanguages.filter((item) =>
                    item === language ? pressed : current.includes(item),
                  ),
                );
              }}
            >
              {tPartner(`languages.${language}`)}
            </ToggleChip>
          ))}
        </div>
        {shown.languages ? (
          <p id="partner-languages-error" className="text-sm text-fg-danger">
            {shown.languages}
          </p>
        ) : null}
      </fieldset>
      <TextareaField
        id="partner-about"
        label={t("about")}
        value={about}
        rows={4}
        maxLength={ABOUT_MAX}
        error={shown.about}
        onValue={setAbout}
      />
      <InputField
        id="partner-contact"
        label={t("contact")}
        hint={t("contactHint")}
        value={contact}
        maxLength={LINE_MAX}
        error={shown.contact}
        onValue={setContact}
      />
      <FormError message={send.error ? errorMessage(send.error) : undefined} />
      <Button type="submit" className="self-start" loading={send.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
