import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { roleHomePath, type UserRole } from "@/entities/session";
import { Link, redirect } from "@/shared/i18n";
import { ForbiddenState, buttonVariants } from "@/shared/ui";
import { getServerSession } from "../api/server-session";
import { CabinetSidebar } from "./cabinet-sidebar";

interface CabinetLayoutProps {
  role: UserRole;
  locale: Locale;
  children: ReactNode;
}

export async function CabinetLayout({ role, locale, children }: CabinetLayoutProps) {
  const session = await getServerSession();
  if (!session) {
    return redirect({ href: "/login", locale });
  }

  if (session.user.role !== role) {
    const t = await getTranslations({ locale, namespace: "shared.states" });
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-12">
        <ForbiddenState
          action={
            <Link
              href={roleHomePath(session.user.role)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("backToCabinet")}
            </Link>
          }
        />
      </main>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-8 md:grid-cols-[200px_1fr]">
      <aside>
        <CabinetSidebar role={role} />
      </aside>
      <main>{children}</main>
    </div>
  );
}
