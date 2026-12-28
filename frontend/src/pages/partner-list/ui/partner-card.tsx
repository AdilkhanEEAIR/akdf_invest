"use client";

import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { PublicPartner } from "@/entities/partner";
import { localizedName, type Region } from "@/entities/reference";
import { cn, dayFormat } from "@/shared/lib";
import { liftClass, riseStyle, surfaceClass } from "@/shared/ui";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s()-]{6,}$/;

function contactLink(contact: string): string | null {
  if (EMAIL.test(contact)) {
    return `mailto:${contact}`;
  }
  return PHONE.test(contact) ? `tel:${contact.replaceAll(/[^\d+]/g, "")}` : null;
}

function ContactLine({ contact, linked }: { contact: string; linked: boolean }) {
  return (
    <span className="flex min-h-16 items-center justify-between gap-4 px-6 py-4 font-semibold">
      <span className="min-w-0 break-words">{contact}</span>
      {linked ? (
        <ArrowUpRight
          aria-hidden="true"
          className="size-5 shrink-0 transition-[translate] duration-(--duration-lift) ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:group-hover:translate-0"
        />
      ) : null}
    </span>
  );
}

interface PartnerCardProps {
  partner: PublicPartner;
  region: Region | undefined;
  index: number;
}

export function PartnerCard({ partner, region, index }: PartnerCardProps) {
  const t = useTranslations("pages.partner-list");
  const tPartner = useTranslations("entities.partner");
  const locale = useLocale();
  const href = contactLink(partner.contact);
  const facts = [
    [
      t("languages"),
      partner.languages.map((language) => tPartner(`languages.${language}`)).join(", "),
    ],
    partner.accredited_until
      ? [t("until"), dayFormat(locale, { dateStyle: "long" })(partner.accredited_until)]
      : null,
  ].filter((fact) => fact !== null);

  return (
    <li className="rise flex min-w-0" style={riseStyle(index)}>
      <article
        className={cn(
          surfaceClass,
          liftClass,
          "group flex w-full min-w-0 flex-col overflow-hidden",
        )}
      >
        <div className="flex flex-1 flex-col p-6">
          <p className="flex flex-wrap justify-between gap-x-4 text-sm">
            <span className="font-semibold text-fg-brand">{tPartner(`kinds.${partner.kind}`)}</span>
            {region ? <span className="text-fg-muted">{localizedName(region, locale)}</span> : null}
          </p>
          <h3 className="pt-5 font-serif text-2xl leading-8 font-semibold text-balance break-words text-fg">
            {partner.name}
          </h3>
          <p className="pt-3 leading-relaxed break-words whitespace-pre-line text-fg">
            {partner.about}
          </p>
          <dl className="mt-auto grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 pt-8 text-sm">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-fg-muted">{label}</dt>
                <dd className="text-right text-fg">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative border-t border-line text-fg-brand">
          {href ? (
            <a
              href={href}
              aria-label={`${t("contact")}: ${partner.contact}`}
              className="block focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-line-brand"
            >
              <ContactLine contact={partner.contact} linked />
              <span
                aria-hidden="true"
                className="contact-wipe pointer-events-none absolute inset-0 bg-brand text-fg-on-brand"
              >
                <ContactLine contact={partner.contact} linked />
              </span>
            </a>
          ) : (
            <ContactLine contact={partner.contact} linked={false} />
          )}
        </div>
      </article>
    </li>
  );
}
