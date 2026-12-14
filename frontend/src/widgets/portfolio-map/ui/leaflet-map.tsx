"use client";

import "leaflet/dist/leaflet.css";
import { useLocale, useTranslations } from "next-intl";
import { AttributionControl, CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";
import type { MapPoint } from "./types";

const CENTER: [number, number] = [41.4, 74.7];

interface LeafletMapProps {
  points: MapPoint[];
  onTilesFailed: () => void;
}

export default function LeafletMap({ points, onTilesFailed }: LeafletMapProps) {
  const t = useTranslations("widgets.portfolio-map");
  const locale = useLocale();
  const numbers = new Intl.NumberFormat(locale);
  const accent =
    getComputedStyle(document.documentElement).getPropertyValue("--bg-accent").trim() || "#7a1f2b";
  return (
    <MapContainer
      center={CENTER}
      zoom={6}
      scrollWheelZoom={false}
      attributionControl={false}
      className="portfolio-map h-80 w-full rounded-lg"
    >
      <AttributionControl prefix={false} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        eventHandlers={{ tileerror: onTilesFailed }}
      />
      {points.map((point) => (
        <CircleMarker
          key={point.id}
          center={[point.latitude, point.longitude]}
          radius={8 + Math.min(point.projects, 10) * 2}
          pathOptions={{ color: accent, fillColor: accent, fillOpacity: 0.55, weight: 2 }}
        >
          <Tooltip>
            {point.name}: {t("tooltipProjects", { count: point.projects })}
            {point.invested === null ? "" : `, ${numbers.format(point.invested)} USD`}
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
