"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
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
  ConfirmButton,
  ConfirmDialog,
  FormError,
  NativeSelect,
  useErrorMessage,
} from "@/shared/ui";
import { ResetLinkButton } from "./reset-link";

interface UserActionsProps {
  user: ManagedUser;
  isSelf: boolean;
}

export function UserActions({ user, isSelf }: UserActionsProps) {
  const t = useTranslations("features.user-manage");
  const tConfirm = useTranslations("shared.confirm");
  const [nextRole, setNextRole] = useState<StaffRole | null>(null);
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (body: UserChange) => changeUser(user.id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });

  if (isSelf) {
    return <span className="text-fg-muted text-sm">{t("you")}</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {user.role === "applicant" ? null : (
        <NativeSelect
          aria-label={t("roleOf", { name: user.full_name })}
          className="w-40"
          value={user.role}
          disabled={change.isPending}
          onChange={(event) => {
            const role = staffRoles.find((item) => item === event.target.value);
            if (role && role !== user.role) {
              setNextRole(role);
            }
          }}
        >
          {staffRoles.map((role) => (
            <option key={role} value={role}>
              {t(`roles.${role}`)}
            </option>
          ))}
        </NativeSelect>
      )}
      {nextRole && user.role !== "applicant" ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setNextRole(null);
            }
          }}
          tone="danger"
          title={t("roleConfirm.title", { name: user.full_name, role: t(`roles.${nextRole}`) })}
          description={t("roleConfirm.description", { role: t(`roles.${user.role}`) })}
          confirmLabel={t("roleConfirm.action")}
          cancelLabel={tConfirm("cancel")}
          onConfirm={() => {
            change.mutate({ role: nextRole });
            setNextRole(null);
          }}
        />
      ) : null}
      {user.is_active ? (
        <ConfirmButton
          variant="outline"
          tone="danger"
          pending={change.isPending}
          title={t("disableConfirm.title", { name: user.full_name })}
          description={t("disableConfirm.description")}
          confirmLabel={t("disable")}
          onConfirm={() => {
            change.mutate({ is_active: false });
          }}
        >
          {t("disable")}
        </ConfirmButton>
      ) : (
        <ConfirmButton
          variant="outline"
          pending={change.isPending}
          title={t("enableConfirm.title", { name: user.full_name })}
          description={t("enableConfirm.description")}
          confirmLabel={t("enable")}
          onConfirm={() => {
            change.mutate({ is_active: true });
          }}
        >
          {t("enable")}
        </ConfirmButton>
      )}
      <FormError message={change.error ? errorMessage(change.error) : undefined} />
      {user.is_active ? <ResetLinkButton userId={user.id} name={user.full_name} /> : null}
    </div>
  );
}
