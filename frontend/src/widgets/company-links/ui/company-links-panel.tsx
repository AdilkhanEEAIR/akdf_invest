"use client";

import { useTranslations } from "next-intl";
import { useCompanyLinks, useRelationText } from "@/entities/company-link";
import { AddLinkButton, MatchButtons, RemoveLinkButton } from "@/features/company-link-edit";
import { QueryState } from "@/shared/ui";
import { LinkList } from "./link-list";

const applicationHref = (id: string) => `/analyst/applications/${id}`;

export function CompanyLinksPanel({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.company-links");
  const describe = useRelationText();
  const links = useCompanyLinks(applicationId);

  return (
    <section aria-labelledby="company-links" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="company-links" className="text-lg font-semibold text-fg">
          {t("title")}
        </h2>
        <p className="text-sm text-fg-muted">{t("boundary")}</p>
      </div>
      <QueryState query={links} rows={3}>
        {({ items, manual, members, can_edit: canEdit }) => {
          const shown = items.filter((item) => item.match !== "rejected");
          const rejected = items.filter((item) => item.match === "rejected");
          const actions = (item: (typeof items)[number]) =>
            canEdit ? <MatchButtons applicationId={applicationId} item={item} /> : null;
          return (
            <div className="flex flex-col gap-5">
              {members.map((member) => (
                <p
                  key={`${member.participant_name}-${member.member_name}`}
                  className="rounded-xl bg-warning-soft p-4 text-sm text-fg-warning"
                >
                  {t("boardMember", {
                    member: member.member_name,
                    name: member.participant_name,
                    relation: describe(member.relations),
                  })}
                </p>
              ))}
              {shown.length > 0 ? (
                <LinkList
                  items={shown}
                  label={t("title")}
                  applicationHref={applicationHref}
                  actions={actions}
                />
              ) : (
                <p className="text-sm text-fg">{t("empty")}</p>
              )}
              {rejected.length > 0 ? (
                <details>
                  <summary className="w-fit cursor-pointer rounded text-sm font-medium text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand">
                    {t("rejected", { count: rejected.length })}
                  </summary>
                  <div className="pt-3">
                    <LinkList
                      items={rejected}
                      label={t("rejected", { count: rejected.length })}
                      applicationHref={applicationHref}
                      actions={actions}
                    />
                  </div>
                </details>
              ) : null}
              {manual.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h3 className="font-semibold text-fg">{t("manual")}</h3>
                  <ul className="flex flex-col border-b border-line text-sm">
                    {manual.map((link) => (
                      <li
                        key={link.id}
                        className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-t border-line py-3"
                      >
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <p className="font-medium break-words text-fg">
                            {[link.name, link.inn].filter(Boolean).join(", ")}
                          </p>
                          <p className="break-words text-fg-muted">{describe([link])}</p>
                          <p className="text-fg-muted">{t("addedBy", { name: link.added_by })}</p>
                        </div>
                        {canEdit ? (
                          <RemoveLinkButton applicationId={applicationId} link={link} />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {canEdit ? <AddLinkButton applicationId={applicationId} /> : null}
            </div>
          );
        }}
      </QueryState>
    </section>
  );
}
