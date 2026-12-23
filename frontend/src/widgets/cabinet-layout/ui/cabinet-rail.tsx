"use client";

import { ChevronsLeft, MessageCircleMore } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { UserRole } from "@/entities/session";
import { openAssistant } from "@/features/assistant-chat";
import { cn } from "@/shared/lib";
import { saveNavMode, type NavMode } from "../model/nav-mode";
import { CabinetSidebar } from "./cabinet-sidebar";
import { labelClass, navItemClass, NavTooltip } from "./nav-item";

const railWidth: Record<NavMode, string> = {
  auto: "w-16 @min-[80rem]:w-54",
  wide: "w-54",
  narrow: "w-16",
};
const wideOnly: Record<NavMode, string> = {
  auto: "hidden @min-[80rem]:inline",
  wide: "inline",
  narrow: "hidden",
};
const narrowOnly: Record<NavMode, string> = {
  auto: "sr-only @min-[80rem]:hidden",
  wide: "hidden",
  narrow: "sr-only",
};
const arrow: Record<NavMode, string> = {
  auto: "rotate-180 @min-[80rem]:rotate-0",
  wide: "",
  narrow: "rotate-180",
};
const NARROW_LIMIT = 100;

export function CabinetRail({ role, initialMode }: { role: UserRole; initialMode: NavMode }) {
  const t = useTranslations("widgets.cabinet-layout");
  const [mode, setMode] = useState<NavMode>(initialMode);
  const rail = useRef<HTMLElement>(null);

  const toggle = () => {
    const next: NavMode =
      mode === "wide" || (mode === "auto" && (rail.current?.offsetWidth ?? 0) > NARROW_LIMIT)
        ? "narrow"
        : "wide";
    setMode(next);
    saveNavMode(next);
  };

  return (
    <aside
      ref={rail}
      data-nav={mode}
      className={cn(
        "sticky top-[calc(4rem+1px)] hidden h-[calc(100vh-4rem-1px)] shrink-0 flex-col gap-6 overflow-x-hidden overflow-y-auto bg-inverse px-2.5 py-5 @min-[64rem]:flex",
        railWidth[mode],
      )}
    >
      <CabinetSidebar role={role} mode={mode} />
      <div className="mt-auto flex flex-col gap-1 border-t border-fg-on-inverse/15 pt-3">
        <NavTooltip mode={mode} label={t("assistant")}>
          <button
            type="button"
            className={navItemClass(false)}
            onClick={(event) => {
              openAssistant(event.currentTarget);
            }}
          >
            <MessageCircleMore aria-hidden="true" className="size-5 shrink-0" />
            <span className={labelClass[mode]}>{t("assistant")}</span>
          </button>
        </NavTooltip>
        <button type="button" className={navItemClass(false)} onClick={toggle}>
          <ChevronsLeft aria-hidden="true" className={cn("size-5 shrink-0", arrow[mode])} />
          <span className={wideOnly[mode]}>{t("collapse")}</span>
          <span className={narrowOnly[mode]}>{t("expand")}</span>
        </button>
      </div>
    </aside>
  );
}
