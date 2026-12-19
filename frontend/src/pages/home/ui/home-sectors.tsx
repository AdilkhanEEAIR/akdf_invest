"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { localizedName, sectorPhotos, useSectors, type Sector } from "@/entities/reference";

function SectorTile({ sector }: { sector: Sector }) {
  const locale = useLocale();
  const photo = sectorPhotos[sector.code];
  return (
    <li className="group relative isolate flex h-20 cursor-pointer items-end overflow-hidden rounded-xl bg-inverse">
      {photo ? (
        <>
          <Image
            src={photo.src}
            alt=""
            fill
            sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
            data-illustration=""
            style={{ objectPosition: photo.focus }}
            className="-z-10 object-cover transition-[scale] duration-700 ease-(--ease-out) group-hover:scale-105 motion-reduce:transition-none"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-linear-to-t from-black/75 to-black/25"
          />
        </>
      ) : null}
      <span className="px-4 py-3 text-sm leading-snug font-medium text-white">
        {localizedName(sector, locale)}
      </span>
    </li>
  );
}

function byName(sectors: Sector[], locale: string): Sector[] {
  return sectors.toSorted((first, second) =>
    localizedName(first, locale).localeCompare(localizedName(second, locale), locale),
  );
}

export function HomeSectors() {
  const t = useTranslations("pages.home.sectors");
  const locale = useLocale();
  const sectors = useSectors();

  if (!sectors.data) {
    return null;
  }
  const priority = byName(
    sectors.data.filter((sector) => sector.is_active && sector.is_priority),
    locale,
  );
  const other = sectors.data.find(
    (sector) => sector.is_active && !sector.is_priority && sector.code === "other",
  );
  const tiles = other ? [...priority, other] : priority;

  return (
    <section id="sectors" aria-labelledby="sectors-title" className="scroll-mt-24">
      <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
        {t("overline")}
      </p>
      <div className="mt-3 flex flex-col gap-3 @min-[64rem]:flex-row @min-[64rem]:items-end @min-[64rem]:justify-between @min-[64rem]:gap-16">
        <h2
          id="sectors-title"
          className="font-serif text-3xl font-semibold tracking-tight text-fg @min-[40rem]:text-4xl"
        >
          {t("title")}
        </h2>
        <p className="max-w-md text-lg text-fg-muted">{t("lead", { count: priority.length })}</p>
      </div>
      <div className="mt-10 flex flex-col gap-4">
        <h3 className="font-semibold text-fg">{t("priority")}</h3>
        <ul className="grid grid-cols-1 gap-3 @min-[24rem]:grid-cols-2 @min-[40rem]:grid-cols-3 @min-[64rem]:grid-cols-5">
          {tiles.map((sector) => (
            <SectorTile key={sector.id} sector={sector} />
          ))}
        </ul>
      </div>
    </section>
  );
}
