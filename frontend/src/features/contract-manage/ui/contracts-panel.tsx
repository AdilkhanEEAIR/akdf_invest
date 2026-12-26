"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Ellipsis } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  ApprovalChain,
  cancelContract,
  contractKeys,
  contractKinds,
  ContractLinks,
  ContractMark,
  useContracts,
  type Contract,
  type ContractKind,
} from "@/entities/contract";
import { dateTimeFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FormError,
  Menu,
  QueryState,
  Sheet,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { BuildForm } from "./build-form";
import { SendForm } from "./send-form";
import { SignForm } from "./sign-form";
import { VersionChanges } from "./version-changes";

interface ContractsPanelProps {
  projectId: string;
  canManage: boolean;
}

type Opened =
  | { mode: "build"; kind: ContractKind; previous: Contract | null }
  | { mode: "send" | "sign" | "cancel"; contract: Contract }
  | { mode: "compare"; contract: Contract; earlier: Contract };

type MainAction = "build" | "rebuild" | "send" | "sign" | null;

function mainAction(contract: Contract | undefined): MainAction {
  switch (contract?.status) {
    case undefined:
    case "cancelled":
      return "build";
    case "draft":
      return contract.approvals.length ? "rebuild" : "send";
    case "approved":
      return "sign";
    default:
      return null;
  }
}

export function ContractsPanel({ projectId, canManage }: ContractsPanelProps) {
  const t = useTranslations("features.contract-manage");
  const tEntity = useTranslations("entities.contract");
  const locale = useLocale();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const contracts = useContracts(projectId);
  const [opened, setOpened] = useState<Opened | null>(null);
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const saved = () => {
    setOpened(null);
    toast.show({ title: t("saved"), tone: "success" });
  };
  const cancel = useMutation({
    mutationFn: cancelContract,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contractKeys.all });
      saved();
    },
  });
  const made = (contract: Contract) =>
    t("made", {
      version: contract.version_no,
      date: moment.format(new Date(contract.created_at)),
      name: contract.created_by ?? "",
    });

  const actionsFor = (kind: ContractKind, contract: Contract | undefined) => {
    const main = mainAction(contract);
    const build = () => {
      setOpened({ mode: "build", kind, previous: contract ?? null });
    };
    const open = contract && !["signed", "cancelled"].includes(contract.status);
    return (
      <div className="flex shrink-0 items-center gap-2">
        {main ? (
          <Button
            type="button"
            size="sm"
            variant={main === "build" ? "outline" : "default"}
            onClick={() => {
              if ((main === "send" || main === "sign") && contract) {
                setOpened({ mode: main, contract });
              } else {
                build();
              }
            }}
          >
            {t(`actions.${main}`)}
          </Button>
        ) : null}
        {open ? (
          <Menu
            trigger={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("more", { kind: tEntity(`kinds.${kind}`) })}
              >
                <Ellipsis aria-hidden="true" />
              </Button>
            }
            items={[
              ...(main === "rebuild"
                ? []
                : [{ id: "rebuild", label: t("actions.rebuild"), onSelect: build }]),
              {
                id: "cancel",
                label: t("actions.cancel"),
                tone: "danger" as const,
                onSelect: () => {
                  cancel.reset();
                  setOpened({ mode: "cancel", contract });
                },
              },
            ]}
          />
        ) : null}
      </div>
    );
  };

  const sheetTitle = () => {
    if (!opened || opened.mode === "cancel") {
      return "";
    }
    const kind = opened.mode === "build" ? opened.kind : opened.contract.kind;
    return t(`titles.${opened.mode}`, { kind: tEntity(`kinds.${kind}`) });
  };

  return (
    <section aria-labelledby="contracts-title" className="flex flex-col gap-3">
      <h2 id="contracts-title" className="text-lg font-semibold text-fg">
        {tEntity("heading")}
      </h2>
      <p className="max-w-[44rem] text-sm text-fg-muted">{t("sample")}</p>
      <QueryState query={contracts}>
        {({ items }) => (
          <ul className="flex flex-col border-t border-line">
            {contractKinds.map((kind) => {
              const [contract, ...earlier] = items.filter((item) => item.kind === kind);
              return (
                <li key={kind} className="flex flex-col gap-3 border-b border-line py-4">
                  <div className="flex flex-col gap-3 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="font-semibold text-fg">{tEntity(`kinds.${kind}`)}</h3>
                        {contract ? <ContractMark status={contract.status} /> : null}
                      </div>
                      {contract ? (
                        <>
                          <p className="text-sm text-fg-muted">{made(contract)}</p>
                          <ContractLinks contract={contract} />
                        </>
                      ) : (
                        <p className="text-sm text-fg-muted">{t("none")}</p>
                      )}
                    </div>
                    {canManage ? actionsFor(kind, contract) : null}
                  </div>
                  {contract && contract.approvals.length > 0 ? (
                    <ApprovalChain approvals={contract.approvals} />
                  ) : null}
                  {contract && earlier.length > 0 ? (
                    <details className="group">
                      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-semibold text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand [&::-webkit-details-marker]:hidden">
                        {t("earlier", { count: earlier.length })}
                        <ChevronDown
                          aria-hidden="true"
                          className="size-4 transition-transform duration-(--duration-fast) group-open:rotate-180"
                        />
                      </summary>
                      <ul className="flex flex-col gap-4 pt-1">
                        {earlier.map((item) => (
                          <li key={item.id} className="flex flex-col gap-1.5">
                            <p className="text-sm text-fg-muted">{made(item)}</p>
                            <ContractLinks contract={item} />
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              className="w-fit px-0"
                              onClick={() => {
                                setOpened({ mode: "compare", contract, earlier: item });
                              }}
                            >
                              {t("compare.open", { version: contract.version_no })}
                            </Button>
                            {item.approvals.length > 0 ? (
                              <ApprovalChain approvals={item.approvals} />
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
      <Sheet
        open={opened !== null && opened.mode !== "cancel"}
        onOpenChange={(open) => {
          if (!open) {
            setOpened(null);
          }
        }}
        title={sheetTitle()}
        closeLabel={t("close")}
      >
        {opened?.mode === "build" ? (
          <BuildForm
            projectId={projectId}
            kind={opened.kind}
            previous={opened.previous}
            onSaved={saved}
          />
        ) : null}
        {opened?.mode === "send" ? <SendForm contract={opened.contract} onSaved={saved} /> : null}
        {opened?.mode === "sign" ? <SignForm contract={opened.contract} onSaved={saved} /> : null}
        {opened?.mode === "compare" ? (
          <VersionChanges contract={opened.contract} earlier={opened.earlier} />
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={opened?.mode === "cancel"}
        onOpenChange={(open) => {
          if (!open) {
            setOpened(null);
          }
        }}
        tone="danger"
        title={t("cancel.title")}
        description={t("cancel.description")}
        confirmLabel={t("cancel.confirm")}
        cancelLabel={t("cancel.back")}
        pending={cancel.isPending}
        onConfirm={() => {
          if (opened?.mode === "cancel") {
            cancel.mutate(opened.contract.id);
          }
        }}
      >
        <FormError message={cancel.error ? errorMessage(cancel.error) : undefined} />
      </ConfirmDialog>
    </section>
  );
}
