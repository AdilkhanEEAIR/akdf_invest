"use client";

import "leaflet/dist/leaflet.css";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { CircleMarker, MapContainer, TileLayer, Tooltip, ZoomControl } from "react-leaflet";
import type { MapPoint } from "./types";
import { numberFormat } from "@/shared/lib";

const CENTER: [number, number] = [41.4, 74.7];

interface LeafletMapProps {
  points: MapPoint[];
  onTilesFailed: () => void;
}

export default function LeafletMap({ points, onTilesFailed }: LeafletMapProps) {
  const t = useTranslations("widgets.portfolio-map");
  const locale = useLocale();
  const numbers = numberFormat(locale);
  const [hovered, setHovered] = useState<string | null>(null);
  const accent =
    getComputedStyle(document.documentElement).getPropertyValue("--bg-accent").trim() || "#7a1f2b";
  return (
    <MapContainer
      center={CENTER}
      zoom={6}
      scrollWheelZoom
      zoomControl={false}
      attributionControl={false}
      className="portfolio-map h-70 w-full @min-[48rem]:h-80 rounded-lg"
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        eventHandlers={{ tileerror: onTilesFailed }}
      />
      <ZoomControl zoomInTitle={t("zoomIn")} zoomOutTitle={t("zoomOut")} />
      {points.map((point) => (
        <CircleMarker
          key={point.id}
          center={[point.latitude, point.longitude]}
          radius={8 + Math.min(point.projects, 10) * 2}
          pathOptions={{
            color: accent,
            fillColor: accent,
            fillOpacity: hovered === point.id ? 0.85 : 0.55,
            weight: hovered === point.id ? 3 : 2,
          }}
          eventHandlers={{
            mouseover: () => {
              setHovered(point.id);
            },
            mouseout: () => {
              setHovered(null);
            },
          }}
        >
          <Tooltip className="map-tip" direction="top" offset={[0, -6]} opacity={1}>
            <span className="block font-semibold">{point.name}</span>
            <span className="block text-fg-on-inverse-muted">
              {t("tooltipProjects", { count: point.projects })}
            </span>
            {point.invested === null ? null : (
              <span className="block font-semibold text-fg-highlight tabular-nums">
                {numbers.format(point.invested)} USD
              </span>
            )}
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
