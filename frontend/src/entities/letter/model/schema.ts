import { z } from "zod";

export const letterDirections = ["incoming", "outgoing"] as const;
export const incomingStatuses = ["registered", "in_work", "done", "filed"] as const;
export const outgoingStatuses = ["draft", "on_approval", "approved", "sent", "cancelled"] as const;

export const replyTemplates = ["received", "documents", "status", "blank"] as const;

const statusSchema = z.enum([...incomingStatuses, ...outgoingStatuses]);

export const letterItemSchema = z.object({
  id: z.string(),
  direction: z.enum(letterDirections),
  number: z.string().nullable(),
  registered_on: z.string().nullable(),
  counterparty: z.string(),
  subject: z.string(),
  status: statusSchema,
  due_on: z.string().nullable(),
  is_overdue: z.boolean(),
  created_at: z.string(),
});

export const letterPageSchema = z.object({
  items: z.array(letterItemSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
  waiting: z.number(),
});

const linkedLetterSchema = z.object({
  id: z.string(),
  number: z.string().nullable(),
  subject: z.string(),
  status: statusSchema,
});

const resolutionSchema = z.object({
  id: z.string(),
  author_name: z.string(),
  text: z.string(),
  due_on: z.string(),
  created_at: z.string(),
  executors: z.array(
    z.object({
      assignment_id: z.string(),
      name: z.string(),
      status: z.enum(["open", "done", "returned", "accepted", "cancelled"]),
      is_overdue: z.boolean(),
      done_at: z.string().nullable(),
      report: z.string().nullable(),
    }),
  ),
});

const approvalSchema = z.object({
  position: z.number(),
  approver_name: z.string(),
  decided_by_name: z.string().nullable(),
  decision: z.enum(["pending", "approved", "returned"]),
  note: z.string().nullable(),
  decided_at: z.string().nullable(),
});

export const letterSchema = letterItemSchema.extend({
  body: z.string().nullable(),
  their_number: z.string().nullable(),
  their_date: z.string().nullable(),
  note: z.string().nullable(),
  file_name: z.string().nullable(),
  revision: z.number(),
  created_by: z.string(),
  application: z
    .object({ id: z.string(), title: z.string().nullable(), number: z.string().nullable() })
    .nullable(),
  reply_to: linkedLetterSchema.nullable(),
  replies: z.array(linkedLetterSchema),
  resolutions: z.array(resolutionSchema),
  approvals: z.array(approvalSchema),
  past_approvals: z.array(approvalSchema),
  can_edit: z.boolean(),
  can_file: z.boolean(),
  can_resolve: z.boolean(),
  can_send: z.boolean(),
  can_decide: z.boolean(),
  can_mark_sent: z.boolean(),
  can_cancel: z.boolean(),
  can_reply: z.boolean(),
});

export type LetterDirection = (typeof letterDirections)[number];
export type ReplyTemplate = (typeof replyTemplates)[number];
export type LetterStatus = z.infer<typeof statusSchema>;
export type LetterItem = z.infer<typeof letterItemSchema>;
export type LetterPage = z.infer<typeof letterPageSchema>;
export type LinkedLetter = z.infer<typeof linkedLetterSchema>;
export type Letter = z.infer<typeof letterSchema>;
export type LetterResolution = Letter["resolutions"][number];
export type LetterApproval = Letter["approvals"][number];

export const letterExecutionSchema = z.object({
  date_from: z.string(),
  date_to: z.string(),
  received: z.number(),
  unresolved: z.number(),
  in_work: z.number(),
  filed: z.number(),
  done_on_time: z.number(),
  done_late: z.number(),
  overdue: z.number(),
  sent: z.number(),
  people: z.array(
    z.object({
      name: z.string(),
      total: z.number(),
      on_time: z.number(),
      late: z.number(),
      overdue: z.number(),
    }),
  ),
});

export type LetterExecution = z.infer<typeof letterExecutionSchema>;
