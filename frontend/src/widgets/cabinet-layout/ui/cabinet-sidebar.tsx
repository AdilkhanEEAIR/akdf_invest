import { useTranslations } from "next-intl";
import type { UserRole } from "@/entities/session";
import { Link } from "@/shared/i18n";

const navigation = {
  applicant: [
    { href: "/applicant", label: "applicantOverview" },
    { href: "/applicant/company", label: "applicantCompany" },
  ],
  analyst: [
    { href: "/analyst/pipeline", label: "analystPipeline" },
    { href: "/analyst/applications", label: "analystApplications" },
    { href: "/analyst/portfolio", label: "portfolio" },
  ],
  board: [
    { href: "/board/queue", label: "boardQueue" },
    { href: "/board/portfolio", label: "portfolio" },
  ],
  admin: [
    { href: "/admin/users", label: "adminUsers" },
    { href: "/admin/references", label: "adminReferences" },
    { href: "/admin/fund-profile", label: "adminFundProfile" },
    { href: "/admin/ai", label: "adminAi" },
    { href: "/admin/audit", label: "adminAudit" },
  ],
} as const satisfies Record<UserRole, readonly { href: string; label: string }[]>;

export function CabinetSidebar({ role }: { role: UserRole }) {
  const t = useTranslations("widgets.cabinet-layout");

  return (
    <nav aria-label={t("navigation")} className="flex flex-col gap-2">
      <p className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {t(`roles.${role}`)}
      </p>
      <ul className="flex flex-col gap-1">
        {navigation[role].map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="block rounded-md px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {t(`items.${item.label}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
