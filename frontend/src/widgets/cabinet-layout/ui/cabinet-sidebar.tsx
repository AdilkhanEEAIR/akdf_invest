"use client";

import {
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  ClipboardPenLine,
  Cpu,
  FileSignature,
  Gavel,
  Handshake,
  History,
  Kanban,
  LayoutDashboard,
  List,
  Mail,
  ListTodo,
  Mails,
  Plug,
  MessagesSquare,
  Scale,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useBoardQueue, useTasks } from "@/entities/application";
import { useAssignments } from "@/entities/assignment";
import { useContractsToApprove } from "@/entities/contract";
import { useOwnOpinions } from "@/entities/expert-opinion";
import { useStaffPartners } from "@/entities/partner";
import { useOwnProjects } from "@/entities/portfolio-project";
import { useLetters } from "@/entities/letter";
import type { UserRole } from "@/entities/session";
import { useStaffQuestions } from "@/entities/support-question";
import { Link, usePathname } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import type { NavMode } from "../model/nav-mode";
import { labelClass, navItemClass, NavTooltip } from "./nav-item";

type ItemLabel =
  | "applicantOverview"
  | "applicantCompany"
  | "applicantProjects"
  | "analystTasks"
  | "analystPipeline"
  | "analystApplications"
  | "analystQuestions"
  | "assignments"
  | "letters"
  | "calendar"
  | "meetings"
  | "portfolio"
  | "contracts"
  | "boardQueue"
  | "expertQueue"
  | "overview"
  | "adminUsers"
  | "adminReferences"
  | "adminFundProfile"
  | "adminAi"
  | "adminAudit"
  | "adminPartners"
  | "adminIntegrations"
  | "adminMail";

interface NavItem {
  href: string;
  label: ItemLabel;
  icon: LucideIcon;
  cards?: string;
}

const navigation: Record<UserRole, readonly NavItem[]> = {
  applicant: [
    {
      href: "/applicant",
      label: "applicantOverview",
      icon: LayoutDashboard,
      cards: "/applicant/questions",
    },
    { href: "/applicant/projects", label: "applicantProjects", icon: Briefcase },
    { href: "/applicant/company", label: "applicantCompany", icon: Building2 },
  ],
  analyst: [
    { href: "/analyst/tasks", label: "analystTasks", icon: ListTodo },
    {
      href: "/analyst/pipeline",
      label: "analystPipeline",
      icon: Kanban,
      cards: "/analyst/applications/",
    },
    { href: "/analyst/applications", label: "analystApplications", icon: List },
    { href: "/analyst/assignments", label: "assignments", icon: ClipboardCheck },
    { href: "/analyst/letters", label: "letters", icon: Mails },
    { href: "/analyst/calendar", label: "calendar", icon: CalendarDays },
    { href: "/analyst/meetings", label: "meetings", icon: Gavel },
    { href: "/analyst/questions", label: "analystQuestions", icon: MessagesSquare },
    { href: "/analyst/portfolio", label: "portfolio", icon: Briefcase },
  ],
  board: [
    { href: "/board/queue", label: "boardQueue", icon: Scale, cards: "/board/applications/" },
    { href: "/board/assignments", label: "assignments", icon: ClipboardCheck },
    { href: "/board/letters", label: "letters", icon: Mails },
    { href: "/board/calendar", label: "calendar", icon: CalendarDays },
    { href: "/board/meetings", label: "meetings", icon: Gavel },
    { href: "/board/contracts", label: "contracts", icon: FileSignature },
    { href: "/board/overview", label: "overview", icon: ChartColumn },
    { href: "/board/portfolio", label: "portfolio", icon: Briefcase },
  ],
  expert: [
    {
      href: "/expert/queue",
      label: "expertQueue",
      icon: ClipboardPenLine,
      cards: "/expert/applications/",
    },
    { href: "/expert/contracts", label: "contracts", icon: FileSignature },
  ],
  admin: [
    { href: "/admin/overview", label: "overview", icon: ChartColumn },
    { href: "/admin/assignments", label: "assignments", icon: ClipboardCheck },
    { href: "/admin/letters", label: "letters", icon: Mails },
    { href: "/admin/users", label: "adminUsers", icon: Users },
    { href: "/admin/references", label: "adminReferences", icon: BookOpen },
    { href: "/admin/fund-profile", label: "adminFundProfile", icon: SlidersHorizontal },
    { href: "/admin/ai", label: "adminAi", icon: Cpu, cards: "/admin/knowledge" },
    { href: "/admin/audit", label: "adminAudit", icon: History },
    { href: "/admin/partners", label: "adminPartners", icon: Handshake },
    { href: "/admin/integrations", label: "adminIntegrations", icon: Plug },
    { href: "/admin/mail", label: "adminMail", icon: Mail },
  ],
};

function isActive(pathname: string, item: NavItem, items: readonly NavItem[]): boolean {
  if (pathname === item.href) {
    return true;
  }
  const owner = items.find((other) => other.cards && pathname.startsWith(other.cards));
  if (owner) {
    return owner === item;
  }
  const longer = items.some(
    (other) => other.href !== item.href && other.href.startsWith(item.href),
  );
  return !longer && pathname.startsWith(`${item.href}/`);
}

const badgeSmall =
  "absolute top-1 right-1 min-w-4 rounded-full bg-highlight px-1 text-center text-fg-on-highlight";

const badgeClass: Record<NavMode, string> = {
  auto: cn(
    badgeSmall,
    "@min-[80rem]:static @min-[80rem]:ml-auto @min-[80rem]:bg-transparent @min-[80rem]:text-current",
  ),
  wide: "ml-auto px-1",
  narrow: badgeSmall,
};

interface CabinetSidebarProps {
  role: UserRole;
  mode?: NavMode;
  onNavigate?: () => void;
}

export function CabinetSidebar({ role, mode = "wide", onNavigate }: CabinetSidebarProps) {
  const t = useTranslations("widgets.cabinet-layout");
  const pathname = usePathname();
  const projects = useOwnProjects(role === "applicant");
  const own = projects.data?.items ?? [];
  const items = navigation[role].filter(
    (item) => item.label !== "applicantProjects" || own.length > 0,
  );
  const overdue = own.reduce(
    (sum, project) => sum + project.overdue_obligations + project.overdue_reports,
    0,
  );
  const queue = useBoardQueue(role === "board");
  const tasks = useTasks(role === "analyst");
  const questions = useStaffQuestions(false, 1, role === "analyst");
  const opinions = useOwnOpinions(role === "expert");
  const contracts = useContractsToApprove(role === "board" || role === "expert");
  const staff = role === "analyst" || role === "board" || role === "admin";
  const work = useAssignments("mine", "active", 1, staff).data?.waiting ?? 0;
  const mail = useLetters({ waiting: true }, staff).data?.waiting ?? 0;
  const partners = useStaffPartners("applied", 1, role === "admin").data?.applied_total ?? 0;
  const toApprove = contracts.data?.items.length ?? 0;
  const waiting = opinions.data?.items.filter((item) => item.can_submit).length ?? 0;
  const badges: Partial<Record<ItemLabel, { count: number; label: string }>> = {
    boardQueue: {
      count: queue.data?.waiting.length ?? 0,
      label: t("waiting", { count: queue.data?.waiting.length ?? 0 }),
    },
    applicantProjects: { count: overdue, label: t("overdueItems", { count: overdue }) },
    contracts: { count: toApprove, label: t("waitingContracts", { count: toApprove }) },
    analystTasks: {
      count: tasks.data?.urgent ?? 0,
      label: t("urgent", { count: tasks.data?.urgent ?? 0 }),
    },
    analystQuestions: {
      count: questions.data?.new_total ?? 0,
      label: t("newQuestions", { count: questions.data?.new_total ?? 0 }),
    },
    adminPartners: { count: partners, label: t("waitingPartners", { count: partners }) },
    assignments: { count: work, label: t("waitingAssignments", { count: work }) },
    letters: { count: mail, label: t("waitingLetters", { count: mail }) },
    expertQueue: { count: waiting, label: t("waitingOpinions", { count: waiting }) },
  };

  return (
    <nav aria-label={t("navigation")} className="flex flex-col gap-2">
      <p className="min-h-4 px-3 text-xs font-semibold tracking-[0.08em] text-fg-on-inverse-muted uppercase">
        <span className={labelClass[mode]}>{t(`roles.${role}`)}</span>
      </p>
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const active = isActive(pathname, item, items);
          const Icon = item.icon;
          const badge = badges[item.label];
          const label = t(`items.${item.label}`);
          return (
            <li key={item.href}>
              <NavTooltip mode={mode} label={label}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={navItemClass(active)}
                >
                  <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                  <span className={labelClass[mode]}>{label}</span>
                  {badge && badge.count > 0 ? (
                    <span
                      className={cn(
                        "text-xs leading-4 font-semibold tabular-nums",
                        badgeClass[mode],
                      )}
                    >
                      <span aria-hidden="true">{badge.count}</span>
                      <span className="sr-only">{badge.label}</span>
                    </span>
                  ) : null}
                </Link>
              </NavTooltip>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
