"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  sessionKeys,
  updateProfileRequest,
  type AuthUserResponse,
  type SessionUser,
} from "@/entities/session";
import { FormError, Switch, useErrorMessage } from "@/shared/ui";

const letters = ["info_request", "decision", "deadline_reminder"] as const;

export function EmailChoice({ user }: { user: SessionUser }) {
  const t = useTranslations("features.profile-edit.emails");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const muted = user.muted_emails ?? [];
  const save = useMutation({
    mutationFn: (next: string[]) => updateProfileRequest({ muted_emails: next }),
    onSuccess: (updated) => {
      queryClient.setQueryData<AuthUserResponse | null>(sessionKeys.current(), (current) =>
        current ? { ...current, user: updated } : current,
      );
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <ul className="flex flex-col">
        {letters.map((letter) => {
          const wanted = !muted.includes(letter);
          return (
            <li
              key={letter}
              className="flex items-center justify-between gap-4 border-b border-line py-3 first:pt-0"
            >
              <div className="min-w-0">
                <p className="font-medium text-fg">{t(`${letter}.name`)}</p>
                <p className="text-sm text-fg-muted">{t(`${letter}.hint`)}</p>
              </div>
              <Switch
                label={t(`${letter}.name`)}
                checked={wanted}
                disabled={save.isPending}
                onCheckedChange={(checked) => {
                  save.mutate(
                    checked ? muted.filter((item) => item !== letter) : [...muted, letter],
                  );
                }}
              />
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-fg-muted">{t("reset")}</p>
    </div>
  );
}
