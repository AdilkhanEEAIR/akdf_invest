"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, KeyRound, MoreHorizontal, ShieldCheck, UserCog } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  changeUser,
  staffRoles,
  userKeys,
  type ManagedUser,
  type StaffRole,
  type UserChange,
} from "@/entities/user";
import {
  Button,
  ConfirmDialog,
  FormError,
  FormField,
  Menu,
  NativeSelect,
  useErrorMessage,
  type MenuItem,
} from "@/shared/ui";
import { ResetLinkDialog } from "./reset-link";

interface UserActionsProps {
  user: ManagedUser;
  isSelf: boolean;
}

type Open = "role" | "state" | "reset" | null;

export function UserActions({ user, isSelf }: UserActionsProps) {
  const t = useTranslations("features.user-manage");
  const tConfirm = useTranslations("shared.confirm");
  const [open, setOpen] = useState<Open>(null);
  const [role, setRole] = useState<StaffRole | null>(null);
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (body: UserChange) => changeUser(user.id, body),
    onSuccess: () => {
      setOpen(null);
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });

  if (isSelf) {
    return <span className="text-sm text-fg-muted">{t("you")}</span>;
  }

  const current = staffRoles.find((item) => item === user.role);
  const chosen = role ?? current ?? null;
  const show = (next: Open) => () => {
    change.reset();
    setRole(null);
    setOpen(next);
  };
  const items: MenuItem[] = [
    ...(current
      ? [{ id: "role", label: t("changeRole"), icon: <UserCog />, onSelect: show("role") }]
      : []),
    ...(user.is_active
      ? [{ id: "reset", label: t("resetLink"), icon: <KeyRound />, onSelect: show("reset") }]
      : []),
    user.is_active
      ? {
          id: "state",
          label: t("disable"),
          icon: <Ban />,
          tone: "danger" as const,
          onSelect: show("state"),
        }
      : { id: "state", label: t("enable"), icon: <ShieldCheck />, onSelect: show("state") },
  ];
  const closeOn = (kind: Open) => (next: boolean) => {
    if (!next && open === kind) {
      setOpen(null);
    }
  };
  const error = <FormError message={change.error ? errorMessage(change.error) : undefined} />;

  return (
    <>
      <Menu
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label={t("more", { name: user.full_name })}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        }
        items={items}
      />
      {current && chosen ? (
        <ConfirmDialog
          open={open === "role"}
          onOpenChange={closeOn("role")}
          title={t("roleDialog.title", { name: user.full_name })}
          description={t("roleDialog.description")}
          confirmLabel={t("roleDialog.action")}
          cancelLabel={tConfirm("cancel")}
          pending={change.isPending}
          confirmDisabled={chosen === current}
          onConfirm={() => {
            change.mutate({ role: chosen });
          }}
        >
          <FormField id={`role-${user.id}`} label={t("role")}>
            <NativeSelect
              id={`role-${user.id}`}
              value={chosen}
              onChange={(event) => {
                setRole(staffRoles.find((item) => item === event.target.value) ?? null);
              }}
            >
              {staffRoles.map((item) => (
                <option key={item} value={item}>
                  {t(`roles.${item}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {error}
        </ConfirmDialog>
      ) : null}
      <ConfirmDialog
        open={open === "state"}
        onOpenChange={closeOn("state")}
        tone={user.is_active ? "danger" : "default"}
        title={t(user.is_active ? "disableConfirm.title" : "enableConfirm.title", {
          name: user.full_name,
        })}
        description={t(user.is_active ? "disableConfirm.description" : "enableConfirm.description")}
        confirmLabel={t(user.is_active ? "disable" : "enable")}
        cancelLabel={tConfirm("cancel")}
        pending={change.isPending}
        onConfirm={() => {
          change.mutate({ is_active: !user.is_active });
        }}
      >
        {error}
      </ConfirmDialog>
      <ResetLinkDialog
        userId={user.id}
        name={user.full_name}
        open={open === "reset"}
        onOpenChange={closeOn("reset")}
      />
    </>
  );
}
