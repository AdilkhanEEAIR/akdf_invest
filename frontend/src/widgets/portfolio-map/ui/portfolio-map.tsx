"use client";

import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { localizedName, useRegions } from "@/entities/reference";
import { RegionTable } from "./region-table";
import type { MapPoint } from "./types";

const LeafletMap = dynamic(() => import("./leaflet-map"), { ssr: false });

export interface RegionCount {
  id: string;
  projects: number;
  invested_amount?: number;
}

interface PortfolioMapProps {
  regions: RegionCount[];
  mode?: "map" | "table";
  heading?: "h2" | "h3";
}

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function PortfolioMap({
  regions,
  mode = "map",
  heading: Heading = "h3",
}: PortfolioMapProps) {
  const t = useTranslations("widgets.portfolio-map");
  const locale = useLocale();
  const references = useRegions();
  const [failed, setFailed] = useState(false);
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const points: MapPoint[] = regions.flatMap((item) => {
    const region = (references.data ?? []).find((entry) => entry.id === item.id);
    return region
      ? [
          {
            id: item.id,
            name: localizedName(region, locale),
            latitude: region.latitude,
            longitude: region.longitude,
            projects: item.projects,
            invested: item.invested_amount ?? null,
          },
        ]
      : [];
  });
  const showTable = mode === "table" || failed || !online;

  return (
    <section aria-labelledby="portfolio-map-title" className="flex flex-col gap-2">
      <Heading id="portfolio-map-title" className="font-serif text-xl font-semibold text-fg">
        {t("title")}
      </Heading>
      {showTable ? (
        <>
          {mode === "map" ? <p className="text-sm text-fg-muted">{t("fallback")}</p> : null}
          <RegionTable points={points} />
        </>
      ) : (
        <LeafletMap
          points={points}
          onTilesFailed={() => {
            setFailed(true);
          }}
        />
      )}
    </section>
  );
}
