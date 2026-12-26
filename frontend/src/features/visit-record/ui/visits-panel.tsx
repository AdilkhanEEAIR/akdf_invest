"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";
import { useSiteVisits, visitPhotoUrl } from "@/entities/site-visit";
import { dayFormat } from "@/shared/lib";
import { Button, EmptyState, QueryState, Sheet, useToast } from "@/shared/ui";
import { VisitForm } from "./visit-form";

export function VisitsPanel({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const t = useTranslations("features.visit-record");
  const day = dayFormat(useLocale());
  const toast = useToast();
  const visits = useSiteVisits(projectId);
  const [adding, setAdding] = useState(false);

  return (
    <section aria-labelledby="visits-title" className="flex flex-col gap-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 id="visits-title" className="text-lg font-semibold text-fg">
          {t("heading")}
        </h2>
        {canManage ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setAdding(true);
            }}
          >
            <Plus aria-hidden="true" />
            {t("add")}
          </Button>
        ) : null}
      </div>
      <QueryState query={visits}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <ul className="flex flex-col border-t border-line">
              {items.map((visit) => (
                <li key={visit.id} className="flex flex-col gap-2 border-b border-line py-4">
                  <h3 className="font-semibold text-fg">{day(visit.visited_on)}</h3>
                  <p className="text-sm break-words text-fg-muted">{visit.participants}</p>
                  <p className="max-w-[44rem] break-words whitespace-pre-line text-fg">
                    {visit.findings}
                  </p>
                  {visit.photos.length > 0 ? (
                    <ul className="grid grid-cols-2 gap-2 pt-1 @min-[36rem]:grid-cols-3 @min-[60rem]:grid-cols-5">
                      {visit.photos.map((photo, index) => (
                        <li key={photo.id}>
                          <a
                            href={visitPhotoUrl(photo.id)}
                            download={photo.filename}
                            className="relative block aspect-4/3 overflow-hidden rounded-md bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                          >
                            <Image
                              src={visitPhotoUrl(photo.id)}
                              alt={t("photo", {
                                number: index + 1,
                                date: day(visit.visited_on),
                              })}
                              fill
                              unoptimized
                              className="object-cover"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
      <Sheet open={adding} onOpenChange={setAdding} title={t("add")} closeLabel={t("close")}>
        <VisitForm
          projectId={projectId}
          onSaved={() => {
            setAdding(false);
            toast.show({ title: t("saved"), tone: "success" });
          }}
        />
      </Sheet>
    </section>
  );
}
