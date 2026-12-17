"use client";

import { useLocale, useTranslations } from "next-intl";
import type { MapPoint } from "./types";
import { numberFormat } from "@/shared/lib";

export function RegionTable({ points }: { points: MapPoint[] }) {
  const t = useTranslations("widgets.portfolio-map");
  const locale = useLocale();
  const numbers = numberFormat(locale);
  const withAmount = points.some((point) => point.invested !== null);
  return (
    <div className="relative overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead className="bg-sunken text-fg-muted">
          <tr>
            <th scope="col" className="p-2 font-medium">
              {t("region")}
            </th>
            <th scope="col" className="p-2 font-medium">
              {t("projects")}
            </th>
            {withAmount ? (
              <th scope="col" className="p-2 font-medium">
                {t("invested")}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr
              key={point.id}
              className="border-t border-line transition-colors duration-(--duration-fast) hover:bg-brand-subtle"
            >
              <th scope="row" className="p-2 font-medium">
                {point.name}
              </th>
              <td className="p-2">{numbers.format(point.projects)}</td>
              {withAmount ? (
                <td className="p-2">
                  {point.invested === null ? "—" : `${numbers.format(point.invested)} USD`}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
