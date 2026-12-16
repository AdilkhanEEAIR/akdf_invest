"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { localizedName, sectorPhotos, useSectors, type Sector } from "@/entities/reference";

function PriorityTile({ sector }: { sector: Sector }) {
  const locale = useLocale();
  const photo = sectorPhotos[sector.code];
  return (
    <li className="group relative isolate flex h-56 items-end overflow-hidden rounded-2xl bg-inverse">
      {photo ? (
        <Image
          src={photo.src}
          alt=""
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          data-illustration=""
          style={{ objectPosition: photo.focus }}
          className="-z-10 object-cover transition-[scale] duration-700 ease-(--ease-out) group-hover:scale-105 motion-reduce:transition-none"
        />
      ) : null}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-t from-black/70 via-black/20 to-transparent"
      />
      <span className="p-5 font-serif text-xl font-semibold text-white">
        {localizedName(sector, locale)}
      </span>
    </li>
  );
}

function PlainTile({ sector }: { sector: Sector }) {
  const locale = useLocale();
  return (
    <li className="flex min-h-18 items-center rounded-xl bg-inverse px-4 py-3 font-medium text-fg-on-inverse">
      {localizedName(sector, locale)}
    </li>
  );
}

function OtherTile({ sector }: { sector: Sector }) {
  const locale = useLocale();
  const photo = sectorPhotos[sector.code];
  return (
    <li className="group relative isolate flex h-36 items-end overflow-hidden rounded-xl bg-inverse">
      {photo ? (
        <Image
          src={photo.src}
          alt=""
          fill
          sizes="(min-width: 1024px) 25vw, 50vw"
          data-illustration=""
          style={{ objectPosition: photo.focus }}
          className="-z-10 object-cover transition-[scale] duration-700 ease-(--ease-out) group-hover:scale-105 motion-reduce:transition-none"
        />
      ) : null}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-t from-black/70 via-black/15 to-transparent"
      />
      <span className="p-4 font-medium text-white">{localizedName(sector, locale)}</span>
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
  const active = sectors.data.filter((sector) => sector.is_active);
  const priority = active.filter((sector) => sector.is_priority);
  const pictured = priority.filter((sector) => sectorPhotos[sector.code] !== undefined);
  const plain = byName(
    priority.filter((sector) => sectorPhotos[sector.code] === undefined),
    locale,
  );
  const other = active.filter((sector) => !sector.is_priority);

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
      <div className="mt-10 flex flex-col gap-10">
        <div className="flex flex-col gap-4">
          <h3 className="font-semibold text-fg">{t("priority")}</h3>
          <ul className="grid gap-3 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-3">
            {pictured.map((sector) => (
              <PriorityTile key={sector.id} sector={sector} />
            ))}
          </ul>
          {plain.length > 0 ? (
            <ul className="grid grid-cols-1 gap-3 @min-[24rem]:grid-cols-2 @min-[64rem]:grid-cols-5">
              {plain.map((sector) => (
                <PlainTile key={sector.id} sector={sector} />
              ))}
            </ul>
          ) : null}
        </div>
        {other.length > 0 ? (
          <div className="flex flex-col gap-4">
            <h3 className="font-semibold text-fg-muted">{t("other")}</h3>
            <ul className="grid grid-cols-2 gap-3 @min-[64rem]:grid-cols-4">
              {other.map((sector) => (
                <OtherTile key={sector.id} sector={sector} />
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
