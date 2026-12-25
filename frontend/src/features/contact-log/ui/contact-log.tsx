"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Circle, Mail, MapPin, Phone, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { finishContactStep, hasOpenStep, useContacts, type Contact } from "@/entities/contact";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  Button,
  EmptyState,
  ErrorState,
  FormError,
  Sheet,
  Skeleton,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { localDay } from "../model/draft";
import { refreshAfterContact } from "../model/refresh";
import { ContactForm } from "./contact-form";

const icons = { call: Phone, meeting: Users, visit: MapPin, email: Mail } as const;

function byDay(contacts: Contact[]): [string, Contact[]][] {
  const days = new Map<string, Contact[]>();
  for (const contact of contacts) {
    const day = localDay(new Date(contact.happened_at));
    days.set(day, [...(days.get(day) ?? []), contact]);
  }
  return [...days];
}

function NextStep({ contact, today }: { contact: Contact; today: string }) {
  const t = useTranslations("features.contact-log");
  const tToast = useTranslations("shared.toast");
  const locale = useLocale();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const finishing = useMutation({
    mutationFn: () => finishContactStep(contact.id),
    onSuccess: () => {
      toast.show({ title: tToast("stepDone"), tone: "success" });
      refreshAfterContact(queryClient, contact.application_id);
    },
  });

  if (contact.next_step === null || contact.next_step_due === null) {
    return null;
  }
  const day = dateTimeFormat(locale, { day: "numeric", month: "long" });
  const dueDay = dateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const due = dueDay.format(new Date(contact.next_step_due));
  const open = hasOpenStep(contact);
  const late = open && contact.next_step_due < today;
  const Mark = open ? Circle : Check;

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-sunken p-3">
      <div className="flex flex-col gap-3 @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between">
        <div className="flex min-w-0 items-start gap-2 text-sm">
          <Mark aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-muted" />
          <p className="min-w-0 break-words">
            <span className={open ? "font-medium text-fg" : "text-fg-muted"}>
              {contact.next_step}
            </span>
            <span className={cn("block", late ? "text-fg-danger" : "text-fg-muted")}>
              {contact.step_done_at
                ? t("stepDoneOn", { date: day.format(new Date(contact.step_done_at)) })
                : t(late ? "stepLate" : "stepDue", { date: due })}
            </span>
          </p>
        </div>
        {open ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full @min-[48rem]:w-auto"
            aria-label={t("finishStep", { step: contact.next_step })}
            disabled={finishing.isPending}
            onClick={() => {
              finishing.mutate();
            }}
          >
            {t("finish")}
          </Button>
        ) : null}
      </div>
      <FormError message={finishing.error ? errorMessage(finishing.error) : undefined} />
    </div>
  );
}

function ContactRow({
  contact,
  today,
  onEdit,
}: {
  contact: Contact;
  today: string;
  onEdit: () => void;
}) {
  const t = useTranslations("features.contact-log");
  const locale = useLocale();
  const time = dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const Icon = icons[contact.kind];

  return (
    <li className="grid gap-x-5 gap-y-2 border-t border-line py-4 @min-[48rem]:grid-cols-[3.5rem_minmax(0,1fr)]">
      <time dateTime={contact.happened_at} className="text-sm text-fg-muted tabular-nums">
        {time.format(new Date(contact.happened_at))}
      </time>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="flex items-start gap-2 font-semibold text-fg">
          <Icon aria-hidden="true" className="mt-1 size-4 shrink-0 text-fg-muted" />
          <span className="min-w-0 break-words">
            {t(`kinds.${contact.kind}`)} · {contact.participants}
          </span>
        </p>
        <p className="text-sm break-words whitespace-pre-line text-fg">{contact.summary}</p>
        <NextStep contact={contact} today={today} />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-fg-muted">
          <p>
            {[contact.author_name, contact.is_edited ? t("edited") : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {contact.can_edit ? (
            <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
              {t("edit")}
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function ContactLog({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.contact-log");
  const locale = useLocale();
  const contacts = useContacts(applicationId);
  const [today] = useState(() => localDay(new Date()));
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const heading = dateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const start = (contact: Contact | null) => {
    setEditing(contact);
    setOpen(true);
  };
  const addButton = (
    <Button
      type="button"
      variant="outline"
      className="self-start"
      onClick={() => {
        start(null);
      }}
    >
      {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      {contacts.isPending ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-4">
          <span className="sr-only">{t("loading")}</span>
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : null}
      {contacts.isError ? (
        <ErrorState
          error={contacts.error}
          onRetry={() => {
            void contacts.refetch();
          }}
        />
      ) : null}
      {contacts.data?.length === 0 ? (
        <EmptyState
          title={t("empty")}
          description={t("emptyHint")}
          illustration={null}
          action={addButton}
        />
      ) : null}
      {contacts.data && contacts.data.length > 0 ? (
        <>
          {addButton}
          {byDay(contacts.data).map(([day, items]) => (
            <section key={day} aria-labelledby={`contacts-${day}`}>
              <h2 id={`contacts-${day}`} className="pb-3 text-lg font-semibold text-fg">
                {heading.format(new Date(day))}
              </h2>
              <ul className="flex flex-col">
                {items.map((contact) => (
                  <ContactRow
                    key={contact.id}
                    contact={contact}
                    today={today}
                    onEdit={() => {
                      start(contact);
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : null}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t(editing ? "editTitle" : "add")}
        description={t(editing ? "editHint" : "addHint")}
        closeLabel={t("close")}
      >
        <ContactForm
          applicationId={applicationId}
          contact={editing}
          onSaved={() => {
            setOpen(false);
          }}
        />
      </Sheet>
    </div>
  );
}
