"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import {
  createOrganizationFieldsSchema,
  legalForms,
  organizationKeys,
  toOrganizationFields,
  toOrganizationUpdate,
  updateCompany,
  useCompany,
  type CompanyPayload,
  type Organization,
  type OrganizationFieldsValues,
} from "@/entities/organization";
import { activeOptions, useRegions, type Region } from "@/entities/reference";
import { isApiError } from "@/shared/api";
import { cn } from "@/shared/lib";
import {
  Button,
  ErrorState,
  fieldA11yProps,
  Form,
  FormError,
  FormField,
  Input,
  LoadingState,
  NativeSelect,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

import {
  ownershipProblems,
  sameOwnership,
  shareDifference,
  toOwnership,
  toOwnershipRows,
} from "../model/ownership";
import { OwnershipFields } from "./ownership-fields";

type FieldName = FieldPath<OrganizationFieldsValues>;

const inputs = {
  legal_name: { type: "text", autoComplete: "organization" },
  inn: { type: "text", autoComplete: "off" },
  registration_date: { type: "date", autoComplete: "off" },
  address: { type: "text", autoComplete: "street-address" },
  director_full_name: { type: "text", autoComplete: "off" },
  contact_phone: { type: "tel", autoComplete: "tel" },
  contact_email: { type: "email", autoComplete: "email" },
  website: { type: "url", autoComplete: "url" },
} as const;

const groups = [
  {
    code: "registration",
    fields: ["legal_name", "legal_form", "inn", "registration_date", "region_id", "address"],
  },
  { code: "contacts", fields: ["director_full_name", "contact_phone", "contact_email"] },
  { code: "about", fields: ["employees_count", "website"] },
] as const;

const fieldNames: readonly string[] = groups.flatMap((group) => group.fields);

function isFieldName(name: string): name is FieldName {
  return fieldNames.includes(name);
}

interface CompanyEditFormProps {
  mode: "profile" | "wizard";
  applicationId?: string | undefined;
  onSaved?: ((organization: Organization) => void) | undefined;
  renderActions?: ((submit: ReactNode) => ReactNode) | undefined;
}

export function CompanyEditForm({
  mode,
  applicationId,
  onSaved,
  renderActions,
}: CompanyEditFormProps) {
  const queryClient = useQueryClient();
  const source = applicationId ?? null;
  const organization = useCompany(source);
  const regions = useRegions();

  if (organization.isPending || regions.isPending) {
    return <LoadingState rows={6} />;
  }
  if (organization.isError || regions.isError) {
    return (
      <ErrorState
        error={organization.error ?? regions.error}
        onRetry={() => {
          void organization.refetch();
          void regions.refetch();
        }}
      />
    );
  }
  return (
    <CompanyFields
      organization={organization.data}
      regions={regions.data}
      mode={mode}
      save={(payload) => updateCompany(source, payload)}
      onSaved={(updated) => {
        queryClient.setQueryData(
          source ? organizationKeys.ofApplication(source) : organizationKeys.mine(),
          updated,
        );
        onSaved?.(updated);
      }}
      renderActions={renderActions}
    />
  );
}

const newCompany: Organization = {
  id: "",
  legal_name: "",
  legal_form: "llc",
  inn: "",
  registration_date: "",
  region_id: "",
  country_code: "KG",
  address: "",
  director_full_name: "",
  contact_phone: "+996",
  contact_email: "",
  employees_count: 0,
  website: null,
  founders: [],
  managers: [],
  accounts: [],
};

interface CompanyCreateFormProps {
  create: (payload: CompanyPayload) => Promise<unknown>;
  note?: ReactNode;
}

export function CompanyCreateForm({ create, note }: CompanyCreateFormProps) {
  const regions = useRegions();

  if (regions.isPending) {
    return <LoadingState rows={6} />;
  }
  if (regions.isError) {
    return (
      <ErrorState
        error={regions.error}
        onRetry={() => {
          void regions.refetch();
        }}
      />
    );
  }
  return (
    <CompanyFields
      organization={newCompany}
      regions={regions.data}
      mode="wizard"
      save={async (payload) => {
        await create(payload);
        return null;
      }}
      renderActions={(submit) => (
        <div className="flex flex-col gap-3">
          {note}
          {submit}
        </div>
      )}
    />
  );
}

interface CompanyFieldsProps {
  organization: Organization;
  regions: Region[];
  mode: "profile" | "wizard";
  save: (payload: CompanyPayload) => Promise<Organization | null>;
  onSaved?: (organization: Organization) => void;
  renderActions?: ((submit: ReactNode) => ReactNode) | undefined;
}

function CompanyFields({
  organization,
  regions,
  mode,
  save: send,
  onSaved,
  renderActions,
}: CompanyFieldsProps) {
  const t = useTranslations("features.company-edit");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [saved, setSaved] = useState(false);
  const [initialRows, setInitialRows] = useState(() => toOwnershipRows(organization));
  const [rows, setRows] = useState(initialRows);
  const [checked, setChecked] = useState(false);
  const problems = ownershipProblems(rows);
  const difference = shareDifference(rows.founders);
  const managerMissing = rows.managers.length === 0;
  const ownershipBlocked =
    Object.keys(problems).length > 0 ||
    difference > 0 ||
    (mode === "wizard" && (difference !== 0 || managerMissing));

  const schema = useMemo(
    () => createOrganizationFieldsSchema((key) => t(`validation.${key}`)),
    [t],
  );
  const form = useForm<OrganizationFieldsValues>({
    resolver: zodResolver(schema),
    defaultValues: toOrganizationFields(organization),
  });

  const save = useMutation({
    mutationFn: (values: OrganizationFieldsValues) =>
      send({ ...toOrganizationUpdate(values), ...toOwnership(rows) }),
    onMutate: () => {
      setSaved(false);
    },
    onSuccess: (updated) => {
      if (!updated) {
        return;
      }
      toast.show({ title: tToast("saved"), tone: "success" });
      form.reset(toOrganizationFields(updated));
      setInitialRows(toOwnershipRows(updated));
      setRows(toOwnershipRows(updated));
      setChecked(false);
      setSaved(true);
      onSaved?.(updated);
    },
    onError: (error) => {
      for (const detail of isApiError(error) ? error.details : []) {
        const name = detail.field.replace("organization.", "");
        if (isFieldName(name)) {
          form.setError(name, {
            message:
              detail.code === "already_exists"
                ? t("validation.alreadyExists")
                : t("validation.notFound"),
          });
        }
      }
    },
  });

  const errorOf = (name: FieldName) => form.getFieldState(name, form.formState).error?.message;
  const fieldErrors =
    isApiError(save.error) &&
    save.error.details.some((d) => isFieldName(d.field.replace("organization.", "")));

  const renderField = (name: (typeof groups)[number]["fields"][number]) => {
    const a11y = fieldA11yProps(name, errorOf(name));
    let control: ReactNode;
    if (name === "legal_form") {
      control = (
        <NativeSelect {...a11y} {...form.register(name)}>
          {legalForms.map((legalForm) => (
            <option key={legalForm} value={legalForm}>
              {t(`legalForms.${legalForm}`)}
            </option>
          ))}
        </NativeSelect>
      );
    } else if (name === "region_id") {
      control = (
        <NativeSelect {...a11y} {...form.register(name)}>
          <option value="">{t("chooseRegion")}</option>
          {activeOptions(regions, locale).map((region) => (
            <option key={region.id} value={region.id}>
              {region.name}
            </option>
          ))}
        </NativeSelect>
      );
    } else if (name === "employees_count") {
      control = (
        <Input type="number" min={0} {...a11y} {...form.register(name, { valueAsNumber: true })} />
      );
    } else {
      control = <Input {...inputs[name]} {...a11y} {...form.register(name)} />;
    }
    return (
      <FormField key={name} id={name} label={t(`fields.${name}`)} error={errorOf(name)}>
        {control}
      </FormField>
    );
  };

  const submit = (
    <Button
      type="submit"
      className="w-full @min-[40rem]:w-auto"
      disabled={
        save.isPending ||
        (mode === "profile" && !form.formState.isDirty && sameOwnership(rows, initialRows))
      }
    >
      {save.isPending ? t("saving") : t(mode === "wizard" ? "saveAndContinue" : "save")}
    </Button>
  );

  return (
    <Form
      own
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        setChecked(true);
        void form.handleSubmit((values) => {
          if (!ownershipBlocked) {
            save.mutate(values);
          }
        })(event);
      }}
    >
      <FormError message={save.error && !fieldErrors ? errorMessage(save.error) : undefined} />
      {groups.map((group) => (
        <fieldset key={group.code} className="min-w-0">
          <legend className="mb-3 font-semibold text-fg">{t(`groups.${group.code}`)}</legend>
          <div
            className={cn(
              "grid gap-4 @min-[40rem]:grid-cols-2",
              mode === "wizard" && "@min-[80rem]:grid-cols-1",
            )}
          >
            {group.fields.map(renderField)}
          </div>
        </fieldset>
      ))}
      <OwnershipFields
        rows={rows}
        problems={checked ? problems : {}}
        managerMissing={managerMissing}
        onChange={setRows}
      />
      {checked && ownershipBlocked ? <FormError message={t("ownership.blocked")} /> : null}
      {renderActions ? (
        renderActions(submit)
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {submit}
          {saved && mode === "profile" ? (
            <p role="status" className="text-sm text-fg-muted">
              {t("saved")}
            </p>
          ) : null}
        </div>
      )}
    </Form>
  );
}
