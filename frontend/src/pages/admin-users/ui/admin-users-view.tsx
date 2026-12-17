"use client";

import { ChevronLeft, ChevronRight, Search, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCurrentSession } from "@/entities/session";
import { staffRoles, useUsers, type UserFilters } from "@/entities/user";
import { CreateUserForm, UserActions } from "@/features/user-manage";
import { cn } from "@/shared/lib";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  NativeSelect,
  PageHeader,
  Sheet,
} from "@/shared/ui";

const START: UserFilters = { q: "", role: "", is_active: "", page: 1 };
const allRoles = ["applicant", ...staffRoles] as const;

export function AdminUsersView() {
  const t = useTranslations("pages.admin-users");
  const tManage = useTranslations("features.user-manage");
  const session = useCurrentSession();
  const [filters, setFilters] = useState(START);
  const [creating, setCreating] = useState(false);
  const users = useUsers(filters);
  const selfId = session.data?.user.id;
  const pages = users.data ? Math.max(Math.ceil(users.data.total / users.data.page_size), 1) : 1;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        actions={
          <Button
            type="button"
            onClick={() => {
              setCreating(true);
            }}
          >
            <UserPlus aria-hidden="true" />
            {t("add")}
          </Button>
        }
      />
      <Sheet
        open={creating}
        onOpenChange={setCreating}
        title={tManage("createTitle")}
        closeLabel={t("close")}
      >
        <CreateUserForm />
      </Sheet>
      <div
        className="flex flex-wrap gap-3 rounded-xl border-2 border-line-card bg-surface p-4 shadow-xs"
        role="search"
      >
        <div className="relative min-w-64 flex-1">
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
          className="w-44"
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
          className="w-52"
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
      {users.isPending ? <LoadingState rows={5} /> : null}
      {users.isError ? (
        <ErrorState
          error={users.error}
          onRetry={() => {
            void users.refetch();
          }}
        />
      ) : null}
      {users.data?.items.length === 0 ? <EmptyState title={t("empty")} /> : null}
      {users.data && users.data.items.length > 0 ? (
        <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
              <tr>
                <th scope="col" className="p-3 font-semibold">
                  {t("columns.name")}
                </th>
                <th scope="col" className="p-3 font-semibold">
                  {t("columns.email")}
                </th>
                <th scope="col" className="p-3 font-semibold">
                  {t("columns.state")}
                </th>
                <th scope="col" className="p-3 font-semibold">
                  {t("columns.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {users.data.items.map((user) => (
                <tr
                  key={user.id}
                  className="border-t border-line align-middle transition-colors duration-(--duration-fast) hover:bg-brand-subtle"
                >
                  <th scope="row" className="p-3 font-medium">
                    <span className="flex items-center gap-3">
                      <Avatar name={user.full_name} />
                      <span className="flex flex-col">
                        <span className="font-semibold text-fg">{user.full_name}</span>
                        <span className="text-xs font-normal text-fg-muted">
                          {t(`roles.${user.role}`)}
                        </span>
                      </span>
                    </span>
                  </th>
                  <td className="p-3 text-fg">{user.email}</td>
                  <td className="p-3">
                    <span
                      data-active={user.is_active}
                      className={cn(
                        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        user.is_active
                          ? "bg-success-soft text-fg-success"
                          : "bg-sunken text-fg-muted",
                      )}
                    >
                      {user.is_active ? t("active") : t("blocked")}
                    </span>
                  </td>
                  <td className="p-3">
                    <UserActions user={user} isSelf={user.id === selfId} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {pages > 1 ? (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={filters.page <= 1}
            onClick={() => {
              setFilters({ ...filters, page: filters.page - 1 });
            }}
          >
            <ChevronLeft aria-hidden="true" />
            {t("previous")}
          </Button>
          <span className="text-sm text-fg-muted tabular-nums">
            {t("page", { page: filters.page, pages })}
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={filters.page >= pages}
            onClick={() => {
              setFilters({ ...filters, page: filters.page + 1 });
            }}
          >
            {t("next")}
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </section>
  );
}
