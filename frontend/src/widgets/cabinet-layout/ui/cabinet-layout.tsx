import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { roleHomePath, type UserRole } from "@/entities/session";
import { Link, redirect } from "@/shared/i18n";
import { ForbiddenState, buttonVariants } from "@/shared/ui";
import { getServerSession } from "../api/server-session";
import { CabinetMobileNav } from "./cabinet-mobile-nav";
import { CabinetSidebar } from "./cabinet-sidebar";

interface CabinetLayoutProps {
  role: UserRole | "any";
  locale: Locale;
  children: ReactNode;
}

export async function CabinetLayout({ role, locale, children }: CabinetLayoutProps) {
  const session = await getServerSession();
  if (!session) {
    return redirect({ href: "/login", locale });
  }

  if (role !== "any" && session.user.role !== role) {
    const t = await getTranslations({ locale, namespace: "shared.states" });
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16">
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

  const cabinet = session.user.role;

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">
      <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-66 shrink-0 overflow-y-auto bg-inverse px-4 py-6 @min-[64rem]:block">
        <CabinetSidebar role={cabinet} />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 @min-[40rem]:px-8 @min-[64rem]:py-8">
        <div className="mb-4 @min-[64rem]:hidden">
          <CabinetMobileNav role={cabinet} />
        </div>
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
