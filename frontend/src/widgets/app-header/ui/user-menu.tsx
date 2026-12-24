"use client";

import { ChevronDown, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { roleHomePath, useCurrentSession, type AuthUserResponse } from "@/entities/session";
import { useLogout } from "@/features/logout";
import { Link, useRouter } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { Avatar, buttonVariants, menuContentClass, menuItemClass, menuMotion } from "@/shared/ui";

export function useUserCaption(session: AuthUserResponse): string {
  const t = useTranslations("widgets.app-header");
  const role = t(`roles.${session.user.role}`);
  const company = session.organization?.legal_name;
  return session.user.role === "applicant" && company ? `${role} · ${company}` : role;
}

function SignedInMenu({ session }: { session: AuthUserResponse }) {
  const t = useTranslations("widgets.app-header");
  const tLogout = useTranslations("features.logout");
  const router = useRouter();
  const { logout, isPending } = useLogout();
  const [open, setOpen] = useState(false);
  const name = session.user.full_name;
  const caption = useUserCaption(session);

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="group flex max-w-60 items-center group-has-data-cabinet/app:max-w-60 @min-[64rem]:max-w-40 @min-[72rem]:max-w-60 gap-2.5 rounded-xl py-1 pr-1.5 pl-1 text-left transition-colors duration-(--duration-fast) hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-line-brand data-[state=open]:bg-brand-subtle"
        >
          <Avatar name={name} className="size-8 text-xs" />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold text-fg">{name}</span>
            <span className="truncate text-xs text-fg-muted">{caption}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-fg-muted transition-transform duration-(--duration-fast) group-data-[state=open]:rotate-180"
          />
        </button>
      </DropdownMenu.Trigger>
      <AnimatePresence>
        {open ? (
          <DropdownMenu.Portal forceMount>
            <DropdownMenu.Content forceMount asChild align="end" sideOffset={6}>
              <motion.div data-slot="menu" className={cn(menuContentClass, "w-64")} {...menuMotion}>
                <div className="flex items-center gap-3 px-2.5 pt-1.5 pb-2.5">
                  <Avatar name={name} />
                  <div className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-sm font-semibold text-fg">{name}</span>
                    <span className="truncate text-xs text-fg-muted">{session.user.email}</span>
                    <span className="mt-1 text-xs font-medium break-words text-fg-brand">
                      {caption}
                    </span>
                  </div>
                </div>
                <DropdownMenu.Separator className="mx-1 my-1 h-px bg-line" />
                <DropdownMenu.Item
                  className={menuItemClass}
                  onSelect={() => {
                    router.push(roleHomePath(session.user.role));
                  }}
                >
                  <LayoutDashboard aria-hidden="true" />
                  {t("myCabinet")}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className={menuItemClass}
                  onSelect={() => {
                    router.push("/profile");
                  }}
                >
                  <UserRound aria-hidden="true" />
                  {t("profile")}
                </DropdownMenu.Item>
                <DropdownMenu.Separator className="mx-1 my-1 h-px bg-line" />
                <DropdownMenu.Item className={menuItemClass} disabled={isPending} onSelect={logout}>
                  <LogOut aria-hidden="true" />
                  {tLogout("submit")}
                </DropdownMenu.Item>
              </motion.div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        ) : null}
      </AnimatePresence>
    </DropdownMenu.Root>
  );
}

export function UserMenu() {
  const t = useTranslations("widgets.app-header");
  const { data: session, isPending } = useCurrentSession();

  if (isPending) {
    return null;
  }
  if (!session) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden @min-[48rem]:contents">
          <Link href="/precheck" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("checkProject")}
          </Link>
        </span>
        <Link href="/login" className={buttonVariants({ size: "sm" })}>
          {t("signIn")}
        </Link>
      </div>
    );
  }
  return (
    <div className="hidden @min-[40rem]:block">
      <SignedInMenu session={session} />
    </div>
  );
}
