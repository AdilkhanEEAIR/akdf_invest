"use client";

import {
  BookOpen,
  Briefcase,
  Building2,
  Cpu,
  History,
  Kanban,
  LayoutDashboard,
  List,
  Scale,
  SlidersHorizontal,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { UserRole } from "@/entities/session";
import { Link, usePathname } from "@/shared/i18n";
import { cn } from "@/shared/lib";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const profileItem: NavItem = { href: "/profile", label: "profile", icon: UserRound };

const navigation: Record<UserRole, readonly NavItem[]> = {
  applicant: [
    { href: "/applicant", label: "applicantOverview", icon: LayoutDashboard },
    { href: "/applicant/company", label: "applicantCompany", icon: Building2 },
    profileItem,
  ],
  analyst: [
    { href: "/analyst/pipeline", label: "analystPipeline", icon: Kanban },
    { href: "/analyst/applications", label: "analystApplications", icon: List },
    { href: "/analyst/portfolio", label: "portfolio", icon: Briefcase },
    profileItem,
  ],
  board: [
    { href: "/board/queue", label: "boardQueue", icon: Scale },
    { href: "/board/portfolio", label: "portfolio", icon: Briefcase },
    profileItem,
  ],
  admin: [
    { href: "/admin/users", label: "adminUsers", icon: Users },
    { href: "/admin/references", label: "adminReferences", icon: BookOpen },
    { href: "/admin/fund-profile", label: "adminFundProfile", icon: SlidersHorizontal },
    { href: "/admin/ai", label: "adminAi", icon: Cpu },
    { href: "/admin/audit", label: "adminAudit", icon: History },
    profileItem,
  ],
};

type ItemLabel =
  | "applicantOverview"
  | "applicantCompany"
  | "analystPipeline"
  | "analystApplications"
  | "portfolio"
  | "boardQueue"
  | "adminUsers"
  | "adminReferences"
  | "adminFundProfile"
  | "adminAi"
  | "adminAudit"
  | "profile";

function isItemLabel(value: string): value is ItemLabel {
  return [
    "applicantOverview",
    "applicantCompany",
    "analystPipeline",
    "analystApplications",
    "portfolio",
    "boardQueue",
    "adminUsers",
    "adminReferences",
    "adminFundProfile",
    "adminAi",
    "adminAudit",
    "profile",
  ].includes(value);
}

function isActive(pathname: string, href: string, items: readonly NavItem[]): boolean {
  if (pathname === href) {
    return true;
  }
  const longer = items.some((item) => item.href !== href && item.href.startsWith(href));
  return !longer && pathname.startsWith(`${href}/`);
}

export function CabinetSidebar({ role, onNavigate }: { role: UserRole; onNavigate?: () => void }) {
  const t = useTranslations("widgets.cabinet-layout");
  const pathname = usePathname();
  const items = navigation[role];

  return (
    <nav aria-label={t("navigation")} className="flex flex-col gap-2">
      <p className="px-3 text-xs font-semibold tracking-[0.08em] text-fg-on-inverse-muted uppercase">
        {t(`roles.${role}`)}
      </p>
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const active = isActive(pathname, item.href, items);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-(--duration-fast) ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg-highlight",
                  active
                    ? "bg-surface text-fg-brand"
                    : "text-fg-on-inverse-muted hover:bg-fg-on-inverse/10 hover:text-fg-on-inverse",
                )}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {isItemLabel(item.label) ? t(`items.${item.label}`) : item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
