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
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  Mark,
  NativeSelect,
  PageHeader,
  Pager,
  Sheet,
  Skeleton,
  surfaceClass,
  Toolbar,
  ToolbarField,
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
      <Toolbar
        action={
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
        }
      >
        <ToolbarField id="users-search" label={t("search")} className="@min-[40rem]:w-80">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-fg-muted"
            />
            <Input
              id="users-search"
              className="pl-10"
              value={filters.q}
              onChange={(event) => {
                setFilters({ ...filters, q: event.target.value, page: 1 });
              }}
            />
          </div>
        </ToolbarField>
        <ToolbarField id="users-role" label={t("roleFilter")} className="@min-[40rem]:w-52">
          <NativeSelect
            id="users-role"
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
        </ToolbarField>
        <ToolbarField id="users-state" label={t("activeFilter")} className="@min-[40rem]:w-52">
          <NativeSelect
            id="users-state"
            value={filters.is_active}
            onChange={(event) => {
              setFilters({ ...filters, is_active: event.target.value, page: 1 });
            }}
          >
            <option value="">{t("anyState")}</option>
            <option value="true">{t("active")}</option>
            <option value="false">{t("blocked")}</option>
          </NativeSelect>
        </ToolbarField>
      </Toolbar>
      {users.isPending ? (
        <div role="status" aria-busy="true" className={cn(surfaceClass, "flex flex-col gap-5 p-5")}>
          <span className="sr-only">{t("loading")}</span>
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex h-11 items-center gap-3.5">
              <Skeleton className="size-11 rounded-full" />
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
        <DataTable
          caption={t("title")}
          columns={[
            { key: "name", label: t("columns.name") },
            { key: "role", label: t("columns.role") },
            { key: "state", label: t("columns.state") },
            { key: "actions", label: t("columns.actions"), end: true },
          ]}
          rows={users.data.items.map((user) => ({
            key: user.id,
            cells: [
              <span key="name" className="flex min-w-0 items-center gap-3.5">
                <Avatar
                  name={user.full_name}
                  className="size-11 bg-inverse text-fg-on-inverse shadow-disc"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="text-base font-semibold break-words text-fg">
                    {user.full_name}
                  </span>
                  <span className="break-all text-fg-muted">{user.email}</span>
                </span>
              </span>,
              <span key="role" className="flex flex-col">
                <span className="font-medium text-fg">{t(`roles.${user.role}`)}</span>
                {user.expertise ? (
                  <span className="text-fg-muted">{tExpertise(user.expertise)}</span>
                ) : null}
              </span>,
              <span
                key="state"
                className="inline-flex flex-col items-end gap-1 @min-[56rem]:items-start"
              >
                <Mark
                  tone={user.is_active ? "good" : "bad"}
                  state={user.is_active ? "done" : "failed"}
                >
                  {user.is_active ? t("active") : t("blocked")}
                </Mark>
                {user.second_step ? <span className="text-fg-muted">{t("secondStep")}</span> : null}
              </span>,
              <UserActions
                key="actions"
                user={user}
                isSelf={user.id === selfId}
                onSubstitute={() => {
                  setAway({ id: user.id, name: user.full_name });
                }}
              />,
            ],
          }))}
        />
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
