import { z } from "zod";

export const relations = ["founder", "manager", "director", "relative", "affiliate"] as const;
export const manualRelations = ["relative", "affiliate", "founder", "manager"] as const;
const kinds = ["person", "company"] as const;

const relationReadSchema = z.object({
  relation: z.enum(relations),
  detail: z.string().nullable(),
});

const linkItemSchema = z.object({
  participant: z.object({
    id: z.string(),
    name: z.string(),
    kind: z.enum(kinds),
    relations: z.array(relationReadSchema),
  }),
  other: z.object({
    id: z.string(),
    name: z.string(),
    relations: z.array(relationReadSchema),
    application: z
      .object({
        id: z.string(),
        number: z.string().nullable(),
        title: z.string().nullable(),
      })
      .nullable(),
  }),
  match: z.enum(["exact", "confirmed", "possible", "rejected"]),
  decided_by: z.string().nullable(),
});

export const companyLinksSchema = z.object({
  can_edit: z.boolean(),
  items: z.array(linkItemSchema),
  manual: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(kinds),
      inn: z.string().nullable(),
      relation: z.enum(relations),
      detail: z.string().nullable(),
      added_by: z.string(),
    }),
  ),
  members: z.array(
    z.object({
      participant_name: z.string(),
      relations: z.array(relationReadSchema),
      member_name: z.string(),
    }),
  ),
});

export type Relation = (typeof relations)[number];
export type PartyKind = (typeof kinds)[number];
export type RelationRead = z.infer<typeof relationReadSchema>;
export type LinkItem = z.infer<typeof linkItemSchema>;
export type LinkMatch = LinkItem["match"];
export type CompanyLinks = z.infer<typeof companyLinksSchema>;
export type ManualLink = CompanyLinks["manual"][number];

export interface NewLink {
  kind: PartyKind;
  name: string;
  inn: string | null;
  relation: Relation;
  detail: string;
}
