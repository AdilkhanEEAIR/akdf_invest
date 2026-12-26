import { z } from "zod";

export const assignmentStatuses = ["open", "done", "returned", "accepted", "cancelled"] as const;

export const assignmentSchema = z.object({
  id: z.string(),
  text: z.string(),
  due_on: z.string(),
  status: z.enum(assignmentStatuses),
  is_overdue: z.boolean(),
  author_name: z.string(),
  assignee_name: z.string(),
  instead_of: z.string().nullable(),
  done_by_name: z.string().nullable(),
  report: z.string().nullable(),
  note: z.string().nullable(),
  application: z
    .object({ id: z.string(), title: z.string().nullable(), number: z.string().nullable() })
    .nullable(),
  created_at: z.string(),
  done_at: z.string().nullable(),
  closed_at: z.string().nullable(),
  can_finish: z.boolean(),
  can_judge: z.boolean(),
  can_cancel: z.boolean(),
});

export const assignmentPageSchema = z.object({
  items: z.array(assignmentSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
  waiting: z.number(),
});

export const assignmentPeopleSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      full_name: z.string(),
      role: z.enum(["analyst", "board", "admin"]),
      substitute_name: z.string().nullable(),
    }),
  ),
});

export type Assignment = z.infer<typeof assignmentSchema>;
export type AssignmentStatus = Assignment["status"];
export type AssignmentPage = z.infer<typeof assignmentPageSchema>;
export type AssignmentPerson = z.infer<typeof assignmentPeopleSchema>["items"][number];
export type AssignmentBox = "mine" | "given";
export type AssignmentState = "active" | "closed";

export const ASSIGNMENT_TEXT_MIN = 3;
export const ASSIGNMENT_TEXT_MAX = 1000;
