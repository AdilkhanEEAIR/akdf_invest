"use client";

import { Search, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCurrentSession } from "@/entities/session";
import { staffRoles, useUsers, type UserFilters } from "@/entities/user";
import { SubstitutionSettings } from "@/features/substitution-edit";
import { CreateUserForm, UserActions } from "@/features/user-manage";
import { cn } from "@/shared/lib";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Input,
  NativeSelect,
  PageHeader,
  Pager,
  Sheet,
  Skeleton,
} from "@/shared/ui";

const START: UserFilters = { q: "", role: "", is_active: "", page: 1 };
const allRoles = ["applicant", ...staffRoles] as const;

export function AdminUsersView() {
  const t = useTranslations("pages.admin-users");
  const tManage = useTranslations("features.user-manage");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const session = useCurrentSession();
  const [filters, setFilters] = useState(START);
  const [creating, setCreating] = useState(false);
  const [away, setAway] = useState<{ id: string; name: string } | null>(null);
  const users = useUsers(filters);
  const selfId = session.data?.user.id;
  const filtered = filters.q !== "" || filters.role !== "" || filters.is_active !== "";
  const pages = users.data ? Math.max(Math.ceil(users.data.total / users.data.page_size), 1) : 1;

  return (
    <section className="flex flex-col gap-5">
      <PageHeader title={t("title")} />
      <Sheet
        open={creating}
        onOpenChange={setCreating}
        title={tManage("createTitle")}
        closeLabel={t("close")}
      >
        <CreateUserForm />
      </Sheet>
      <Sheet
        open={away !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAway(null);
          }
        }}
        title={t("substitution", { name: away?.name ?? "" })}
        closeLabel={t("close")}
      >
        {away ? <SubstitutionSettings userId={away.id} /> : null}
      </Sheet>
      <div className="flex flex-wrap items-center gap-3">
        <div role="search" className="flex min-w-0 flex-1 flex-wrap gap-3">
          <div className="relative w-full @min-[40rem]:w-auto @min-[40rem]:min-w-56 @min-[40rem]:flex-1 @min-[64rem]:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
            />
            <Input
              aria-label={t("search")}
              placeholder={t("search")}
              className="pl-9"
              value={filters.q}
              onChange={(event) => {
                setFilters({ ...filters, q: event.target.value, page: 1 });
              }}
            />
          </div>
          <NativeSelect
            aria-label={t("roleFilter")}
            className="min-w-0 flex-1 @min-[40rem]:w-44 @min-[40rem]:flex-none"
            value={filters.role}
            onChange={(event) => {
              setFilters({ ...filters, role: event.target.value, page: 1 });
            }}
          >
            <option value="">{t("anyRole")}</option>
            {allRoles.map((role) => (
              <option key={role} value={role}>
                {t(`roles.${role}`)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={t("activeFilter")}
            className="min-w-0 flex-1 @min-[40rem]:w-52 @min-[40rem]:flex-none"
            value={filters.is_active}
            onChange={(event) => {
              setFilters({ ...filters, is_active: event.target.value, page: 1 });
            }}
          >
            <option value="">{t("anyState")}</option>
            <option value="true">{t("active")}</option>
            <option value="false">{t("blocked")}</option>
          </NativeSelect>
        </div>
        <Button
          type="button"
          className="w-full @min-[40rem]:w-auto"
          onClick={() => {
            setCreating(true);
          }}
        >
          <UserPlus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
      {users.isPending ? (
        <div role="status" aria-busy="true" className="flex flex-col">
          <span className="sr-only">{t("loading")}</span>
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex h-14 items-center gap-3 border-t border-line">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="ml-auto h-4 w-24" />
            </div>
          ))}
        </div>
      ) : null}
      {users.isError ? (
        <ErrorState
          error={users.error}
          onRetry={() => {
            void users.refetch();
          }}
        />
      ) : null}
      {users.data?.items.length === 0 ? (
        <EmptyState
          illustration={null}
          title={t("empty")}
          action={
            filtered ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFilters(START);
                }}
              >
                {t("reset")}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {users.data && users.data.items.length > 0 ? (
        <table className="block w-full text-left text-sm @min-[48rem]:table">
          <caption className="sr-only">{t("title")}</caption>
          <thead className="hidden border-b border-line text-xs text-fg-muted @min-[48rem]:table-header-group">
            <tr>
              <th scope="col" className="py-2.5 pr-3 font-medium">
                {t("columns.name")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("columns.role")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("columns.state")}
              </th>
              <th scope="col" className="py-2.5 pl-3 text-right font-medium">
                <span className="sr-only">{t("columns.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="block @min-[48rem]:table-row-group">
            {users.data.items.map((user) => (
              <tr
                key={user.id}
                data-active={user.is_active}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-line py-3 @min-[48rem]:table-row @min-[48rem]:h-14 @min-[48rem]:py-0"
              >
                <th scope="row" className="min-w-0 font-normal @min-[48rem]:pr-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar name={user.full_name} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold text-fg">{user.full_name}</span>
                      <span className="truncate text-xs text-fg-muted">{user.email}</span>
                    </span>
                  </span>
                </th>
                <td className="order-3 col-span-2 pl-12 text-fg-muted @min-[48rem]:px-3 @min-[48rem]:text-fg">
                  {[t(`roles.${user.role}`), user.expertise ? tExpertise(user.expertise) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </td>
                <td className="order-4 col-span-2 pl-12 @min-[48rem]:px-3">
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      user.is_active
                        ? "bg-success-soft text-fg-success"
                        : "bg-sunken text-fg-muted",
                    )}
                  >
                    {user.is_active ? t("active") : t("blocked")}
                  </span>
                  {user.second_step ? (
                    <span className="ml-2 text-xs whitespace-nowrap text-fg-muted">
                      {t("secondStep")}
                    </span>
                  ) : null}
                </td>
                <td className="order-2 text-right @min-[48rem]:pl-3">
                  <UserActions
                    user={user}
                    isSelf={user.id === selfId}
                    onSubstitute={() => {
                      setAway({ id: user.id, name: user.full_name });
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <Pager
        page={filters.page}
        pages={pages}
        labels={{
          previous: t("previous"),
          next: t("next"),
          current: t("page", { page: filters.page, pages }),
        }}
        onChange={(page) => {
          setFilters({ ...filters, page });
        }}
      />
    </section>
  );
}
