"use client";

import {
  Building2,
  CircleEllipsis,
  Droplet,
  Factory,
  Laptop,
  Mountain,
  Shirt,
  ShoppingBag,
  Wheat,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { localizedName, useSectors, type Sector } from "@/entities/reference";
import { cn } from "@/shared/lib";

const icons: Record<string, LucideIcon> = {
  agro_industry: Wheat,
  energy: Zap,
  horticulture: Droplet,
  textile: Shirt,
  tourism: Mountain,
  manufacturing: Factory,
  trade: ShoppingBag,
  construction: Building2,
  it_services: Laptop,
};

function SectorList({
  title,
  items,
  priority,
}: {
  title: string;
  items: Sector[];
  priority: boolean;
}) {
  const locale = useLocale();
  return (
    <div className="flex flex-col">
      <h3
        className={cn(
          "pb-3 text-xs font-semibold tracking-[0.08em] uppercase",
          priority ? "text-fg-brand" : "text-fg-muted",
        )}
      >
        {title}
      </h3>
      <ul className="flex flex-col">
        {items.map((sector) => {
          const Icon = icons[sector.code] ?? CircleEllipsis;
          return (
            <li
              key={sector.id}
              className="flex items-center gap-3.5 border-t border-line py-3.5 last:border-b"
            >
              <Icon
                data-illustration=""
                aria-hidden="true"
                className={cn("size-5 shrink-0", priority ? "text-fg-brand" : "text-fg-muted")}
              />
              <span className={cn("text-lg", priority ? "text-fg" : "text-fg-muted")}>
                {localizedName(sector, locale)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function HomeSectors() {
  const t = useTranslations("pages.home.sectors");
  const sectors = useSectors();

  if (!sectors.data) {
    return null;
  }
  const active = sectors.data.filter((sector) => sector.is_active);

  return (
    <section id="sectors" aria-labelledby="sectors-title" className="scroll-mt-24">
      <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
        {t("overline")}
      </p>
      <h2
        id="sectors-title"
        className="mt-3 font-serif text-3xl font-semibold tracking-tight text-fg @min-[40rem]:text-4xl"
      >
        {t("title")}
      </h2>
      <div className="mt-10 grid gap-10 @min-[48rem]:grid-cols-2 @min-[48rem]:gap-16">
        <SectorList
          title={t("priority")}
          items={active.filter((sector) => sector.is_priority)}
          priority
        />
        <SectorList
          title={t("other")}
          items={active.filter((sector) => !sector.is_priority)}
          priority={false}
        />
      </div>
    </section>
  );
}
