"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Circle, Mail, MapPin, Phone, Plus, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { finishContactStep, hasOpenStep, useContacts, type Contact } from "@/entities/contact";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  Button,
  DayLeaf,
  EmptyState,
  ErrorState,
  FormError,
  initialsOf,
  riseStyle,
  Sheet,
  Skeleton,
  surfaceClass,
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
    <div className="flex flex-col gap-2 rounded-xl bg-brand-soft p-4">
      <div className="flex flex-col gap-3 @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between">
        <div className="flex min-w-0 items-start gap-2 text-sm">
          <Mark aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-brand" />
          <p className="min-w-0 break-words">
            <span className={open ? "font-semibold text-fg" : "text-fg-muted"}>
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
  index,
  onEdit,
}: {
  contact: Contact;
  index: number;
  today: string;
  onEdit: () => void;
}) {
  const t = useTranslations("features.contact-log");
  const locale = useLocale();
  const time = dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const Icon = icons[contact.kind];

  return (
    <li className="rise relative flex gap-4" style={riseStyle(index)}>
      <span
        aria-hidden="true"
        className="z-10 mt-4 grid size-10 shrink-0 place-items-center rounded-full bg-brand text-fg-on-brand ring-4 ring-page"
      >
        <Icon className="size-[18px]" />
      </span>
      <div className={cn(surfaceClass, "flex min-w-0 flex-1 flex-col gap-3 p-5")}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <p className="min-w-0 font-semibold break-words text-fg">
            {t(`kinds.${contact.kind}`)} · {contact.participants}
          </p>
          <time
            dateTime={contact.happened_at}
            className="rounded-lg bg-sunken px-2.5 py-1 text-xs font-semibold text-fg-muted tabular-nums"
          >
            {time.format(new Date(contact.happened_at))}
          </time>
        </div>
        <p className="leading-relaxed break-words whitespace-pre-line text-fg">{contact.summary}</p>
        <NextStep contact={contact} today={today} />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-sm text-fg-muted">
          <p className="flex items-center gap-2">
            {contact.author_name ? (
              <span
                aria-hidden="true"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[0.625rem] font-semibold text-fg-brand"
              >
                {initialsOf(contact.author_name)}
              </span>
            ) : null}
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
      <Plus aria-hidden="true" />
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
            <section
              key={day}
              aria-labelledby={`contacts-${day}`}
              className="relative flex flex-col gap-4"
            >
              <span
                aria-hidden="true"
                className="absolute top-14 bottom-6 left-5 w-px bg-line-brand/30"
              />
              <div className="flex items-center gap-4">
                <DayLeaf date={new Date(day)} timeZone="UTC" className="z-10 -ml-1.5" />
                <h2 id={`contacts-${day}`} className="text-lg font-semibold text-fg">
                  {heading.format(new Date(day))}
                </h2>
              </div>
              <ul className="flex flex-col gap-4">
                {items.map((contact, index) => (
                  <ContactRow
                    key={contact.id}
                    contact={contact}
                    index={index}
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
