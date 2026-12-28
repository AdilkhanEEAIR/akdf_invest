"use client";

import {
  BadgeDollarSign,
  Briefcase,
  CalendarCheck,
  FileSearch,
  HardHat,
  Mail,
  Phone,
  Scale,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { PartnerKind, PublicPartner } from "@/entities/partner";
import { localizedName, type Region } from "@/entities/reference";
import { cn, dayFormat } from "@/shared/lib";
import { riseStyle, surfaceClass } from "@/shared/ui";

const icons: Record<PartnerKind, LucideIcon> = {
  consultant: Briefcase,
  appraiser: BadgeDollarSign,
  auditor: FileSearch,
  lawyer: Scale,
  engineer: HardHat,
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s()-]{6,}$/;

function contactLink(contact: string): string | null {
  if (EMAIL.test(contact)) {
    return `mailto:${contact}`;
  }
  return PHONE.test(contact) ? `tel:${contact.replaceAll(/[^\d+]/g, "")}` : null;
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
  const place = region ? localizedName(region, locale) : null;
  const Icon = icons[partner.kind];
  const href = contactLink(partner.contact);
  const ContactIcon = href?.startsWith("tel:") ? Phone : Mail;

  return (
    <li
      className={cn(
        surfaceClass,
        "rise relative flex min-w-0 flex-col overflow-hidden rounded-3xl transition-[box-shadow,border-color] duration-(--duration-base) ease-out hover:border-line-brand/45 hover:shadow-lg",
      )}
      style={riseStyle(index)}
    >
      <div className="flex flex-1 flex-col gap-4 p-6">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="grid size-13 shrink-0 place-items-center rounded-2xl bg-brand text-fg-on-brand"
          >
            <Icon className="size-6" strokeWidth={1.75} />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="text-lg leading-6 font-semibold break-words text-fg">{partner.name}</h3>
            <p className="text-sm text-fg-muted">
              {[tPartner(`kinds.${partner.kind}`), place].filter(Boolean).join(", ")}
            </p>
          </div>
        </div>
        <p className="leading-relaxed break-words whitespace-pre-line text-fg">{partner.about}</p>
        <dl className="mt-auto">
          <dt className="sr-only">{t("languages")}</dt>
          <dd className="flex flex-wrap gap-1.5">
            {partner.languages.map((language) => (
              <span
                key={language}
                className="rounded-lg bg-sunken px-2.5 py-1 text-xs font-medium text-fg"
              >
                {tPartner(`languages.${language}`)}
              </span>
            ))}
          </dd>
        </dl>
      </div>
      <div aria-hidden="true" className="relative h-0 border-t-2 border-dashed border-line">
        <span className="absolute -top-3 -left-3 size-6 rounded-full border border-line bg-page" />
        <span className="absolute -top-3 -right-3 size-6 rounded-full border border-line bg-page" />
      </div>
      <dl className="flex flex-col gap-3 p-6 pt-5 text-sm">
        <div>
          <dt className="sr-only">{t("contact")}</dt>
          <dd>
            {href ? (
              <a
                href={href}
                className="flex min-h-11 items-center gap-2.5 rounded-xl bg-brand-soft px-4 py-2 font-semibold text-fg-brand transition-[background-color,color,scale] duration-(--duration-fast) ease-out hover:bg-brand hover:text-fg-on-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand active:scale-[0.98] motion-reduce:active:scale-100"
              >
                <ContactIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 break-words">{partner.contact}</span>
              </a>
            ) : (
              <span className="font-semibold break-words text-fg">{partner.contact}</span>
            )}
          </dd>
        </div>
        {partner.accredited_until ? (
          <div className="flex flex-wrap items-center gap-x-1.5 text-fg-muted">
            <CalendarCheck aria-hidden="true" className="size-4 shrink-0" />
            <dt>{t("until")}</dt>
            <dd className="font-medium text-fg">
              {dayFormat(locale, { dateStyle: "long" })(partner.accredited_until)}
            </dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}
