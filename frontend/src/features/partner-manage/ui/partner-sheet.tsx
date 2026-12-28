"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  decideOnPartner,
  partnerKeys,
  PartnerState,
  type PartnerDecisionInput,
  type StaffPartner,
} from "@/entities/partner";
import { localizedName, useRegions } from "@/entities/reference";
import { addDays, dateTimeFormat, dayFormat, isoDay } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  Form,
  FormError,
  InputField,
  Sheet,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const YEAR = 365;
const MAX_DAYS = 3 * 366;
const REASON_MIN = 3;
const REASON_MAX = 500;

type Refusal = "reject" | "suspend";

function Decision({ partner, onDone }: { partner: StaffPartner; onDone: () => void }) {
  const t = useTranslations("features.partner-manage");
  const tConfirm = useTranslations("shared.confirm");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [today] = useState(() => isoDay(new Date()));
  const last = addDays(today, MAX_DAYS);
  const [until, setUntil] = useState(() => addDays(today, YEAR));
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState<"accredit" | "refuse" | null>(null);
  const [asking, setAsking] = useState(false);
  const refusal: Refusal | null =
    partner.status === "applied"
      ? "reject"
      : partner.status === "accredited" && !partner.expired
        ? "suspend"
        : null;
  const accept =
    partner.status === "applied" ? "accept" : partner.status === "accredited" ? "extend" : "return";
  const decide = useMutation({
    mutationFn: (input: PartnerDecisionInput) => decideOnPartner(partner.id, input),
    onSuccess: (_saved, { action }) => {
      toast.show({
        title: t(action === "accredit" ? `done.${accept}` : `done.${action}`),
        tone: "success",
      });
      onDone();
    },
    onSettled: () => {
      setAsking(false);
      void queryClient.invalidateQueries({ queryKey: partnerKeys.all });
    },
  });
  const reasonError = reason.trim().length < REASON_MIN ? t("errors.reason") : undefined;
  const untilError = until < today || until > last ? t("errors.until") : undefined;

  return (
    <Form
      own
      className="flex flex-col gap-5 border-t border-line pt-6"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked("accredit");
        if (!reasonError && !untilError) {
          decide.mutate({ action: "accredit", until, reason: reason.trim() });
        }
      }}
    >
      <h3 className="font-semibold text-fg">{t("decision")}</h3>
      <InputField
        id="partner-until"
        type="date"
        label={t("until")}
        hint={t("untilHint")}
        value={until}
        min={today}
        max={last}
        error={checked === "accredit" ? untilError : undefined}
        onValue={setUntil}
      />
      <TextareaField
        id="partner-reason"
        label={t("reason")}
        hint={t("reasonHint")}
        rows={3}
        maxLength={REASON_MAX}
        value={reason}
        error={checked ? reasonError : undefined}
        onValue={setReason}
      />
      <FormError message={decide.error ? errorMessage(decide.error) : undefined} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={decide.isPending && !asking} disabled={decide.isPending}>
          {t(`actions.${accept}`)}
        </Button>
        {refusal ? (
          <Button
            type="button"
            variant="outline"
            disabled={decide.isPending}
            onClick={() => {
              setChecked("refuse");
              if (!reasonError) {
                setAsking(true);
              }
            }}
          >
            {t(`actions.${refusal}`)}
          </Button>
        ) : null}
      </div>
      {refusal ? (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t(`confirm.${refusal}.title`)}
          description={t(`confirm.${refusal}.text`)}
          confirmLabel={t(`actions.${refusal}`)}
          cancelLabel={tConfirm("cancel")}
          tone="danger"
          pending={decide.isPending}
          onConfirm={() => {
            decide.mutate({ action: refusal, until: null, reason: reason.trim() });
          }}
        />
      ) : null}
    </Form>
  );
}

function Card({ partner, onDone }: { partner: StaffPartner; onDone: () => void }) {
  const t = useTranslations("features.partner-manage");
  const tPartner = useTranslations("entities.partner");
  const locale = useLocale();
  const day = dayFormat(locale, { dateStyle: "long" });
  const moment = dateTimeFormat(locale, { dateStyle: "long" });
  const regions = useRegions();
  const region = regions.data?.find((item) => item.id === partner.region_id);
  const facts = [
    [t("facts.region"), region ? localizedName(region, locale) : "—"],
    [
      t("facts.languages"),
      partner.languages.map((language) => tPartner(`languages.${language}`)).join(", "),
    ],
    [t("facts.contact"), partner.contact],
    [t("facts.received"), moment.format(new Date(partner.created_at))],
    ...(partner.accredited_until ? [[t("facts.until"), day(partner.accredited_until)]] : []),
    ...(partner.reason ? [[t("facts.reason"), partner.reason]] : []),
    ...(partner.decided_by ? [[t("facts.decidedBy"), partner.decided_by]] : []),
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3">
        <PartnerState partner={partner} />
        <p className="break-words whitespace-pre-line text-fg">{partner.about}</p>
      </div>
      <dl className="flex flex-col gap-3 text-sm">
        {facts.map(([term, value]) => (
          <div key={term} className="grid gap-x-4 @min-[28rem]:grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="text-fg-muted">{term}</dt>
            <dd className="break-words text-fg">{value}</dd>
          </div>
        ))}
      </dl>
      {partner.status === "rejected" ? (
        <p className="border-t border-line pt-6 text-sm text-fg-muted">{t("final")}</p>
      ) : (
        <Decision partner={partner} onDone={onDone} />
      )}
    </div>
  );
}

interface PartnerSheetProps {
  partner: StaffPartner | null;
  onClose: () => void;
}

export function PartnerSheet({ partner, onClose }: PartnerSheetProps) {
  const t = useTranslations("features.partner-manage");
  const tPartner = useTranslations("entities.partner.kinds");

  return (
    <Sheet
      open={partner !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={partner?.name ?? ""}
      description={partner ? tPartner(partner.kind) : ""}
      closeLabel={t("close")}
    >
      {partner ? <Card key={partner.id} partner={partner} onDone={onClose} /> : null}
    </Sheet>
  );
}
