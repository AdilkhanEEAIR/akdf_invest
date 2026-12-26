import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import type { UserRole } from "@/entities/session";
import { routing } from "@/shared/i18n";
import { CabinetLayout } from "@/widgets/cabinet-layout";

interface RoleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

function roleLayout(role: UserRole | "any") {
  return async function RoleLayout({ children, params }: RoleLayoutProps) {
    const { locale } = await params;
    if (!hasLocale(routing.locales, locale)) {
      notFound();
    }
    return (
      <CabinetLayout role={role} locale={locale}>
        {children}
      </CabinetLayout>
    );
  };
}

export const ApplicantLayout = roleLayout("applicant");
export const AnalystLayout = roleLayout("analyst");
export const BoardLayout = roleLayout("board");
export const ExpertLayout = roleLayout("expert");
export const AdminLayout = roleLayout("admin");
export const ProfileLayout = roleLayout("any");
