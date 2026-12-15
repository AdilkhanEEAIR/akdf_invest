"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  changeUser,
  staffRoles,
  userKeys,
  type ManagedUser,
  type UserChange,
} from "@/entities/user";
import { Button, FormError, NativeSelect, useErrorMessage } from "@/shared/ui";
import { ResetLinkButton } from "./reset-link";

interface UserActionsProps {
  user: ManagedUser;
  isSelf: boolean;
}

export function UserActions({ user, isSelf }: UserActionsProps) {
  const t = useTranslations("features.user-manage");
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
            if (role) {
              change.mutate({ role });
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
      <Button
        type="button"
        variant="outline"
        disabled={change.isPending}
        onClick={() => {
          change.mutate({ is_active: !user.is_active });
        }}
      >
        {user.is_active ? t("disable") : t("enable")}
      </Button>
      <FormError message={change.error ? errorMessage(change.error) : undefined} />
      {user.is_active ? <ResetLinkButton userId={user.id} name={user.full_name} /> : null}
    </div>
  );
}
