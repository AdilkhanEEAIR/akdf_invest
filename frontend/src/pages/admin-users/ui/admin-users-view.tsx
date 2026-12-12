"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCurrentSession } from "@/entities/session";
import { staffRoles, useUsers, type UserFilters } from "@/entities/user";
import { CreateUserForm, UserActions } from "@/features/user-manage";
import { Button, EmptyState, ErrorState, Input, LoadingState, NativeSelect } from "@/shared/ui";

const START: UserFilters = { q: "", role: "", is_active: "", page: 1 };
const allRoles = ["applicant", ...staffRoles] as const;

export function AdminUsersView() {
  const t = useTranslations("pages.admin-users");
  const session = useCurrentSession();
  const [filters, setFilters] = useState(START);
  const users = useUsers(filters);
  const selfId = session.data?.user.id;
  const pages = users.data ? Math.max(Math.ceil(users.data.total / users.data.page_size), 1) : 1;

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <CreateUserForm />
      <div className="flex flex-wrap gap-2" role="search">
        <Input
          aria-label={t("search")}
          placeholder={t("search")}
          className="max-w-xs"
          value={filters.q}
          onChange={(event) => {
            setFilters({ ...filters, q: event.target.value, page: 1 });
          }}
        />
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
          className="w-44"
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
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="p-3 font-medium">
                  {t("columns.name")}
                </th>
                <th scope="col" className="p-3 font-medium">
                  {t("columns.email")}
                </th>
                <th scope="col" className="p-3 font-medium">
                  {t("columns.state")}
                </th>
                <th scope="col" className="p-3 font-medium">
                  {t("columns.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {users.data.items.map((user) => (
                <tr key={user.id} className="border-t align-top">
                  <th scope="row" className="p-3 font-medium">
                    {user.full_name}
                    <span className="text-muted-foreground block text-xs">
                      {t(`roles.${user.role}`)}
                    </span>
                  </th>
                  <td className="p-3">{user.email}</td>
                  <td className="p-3">{user.is_active ? t("active") : t("blocked")}</td>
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
            {t("previous")}
          </Button>
          <span className="text-sm">{t("page", { page: filters.page, pages })}</span>
          <Button
            type="button"
            variant="outline"
            disabled={filters.page >= pages}
            onClick={() => {
              setFilters({ ...filters, page: filters.page + 1 });
            }}
          >
            {t("next")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
