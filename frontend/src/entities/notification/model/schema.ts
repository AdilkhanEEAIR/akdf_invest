import { z } from "zod";

export const notificationTypes = [
  "application.submitted",
  "application.ready_for_review",
  "application.info_requested",
  "application.info_answered",
  "application.info_request_cancelled",
  "application.sent_to_committee",
  "application.approved",
  "application.rejected",
  "application.withdrawn",
  "application.deadline_approaching",
  "application.stage_due_soon",
  "application.stage_overdue",
  "application.returned",
  "question.answered",
  "obligation.due_soon",
  "obligation.overdue",
  "obligation.submitted",
  "obligation.returned",
  "contract.approval_requested",
  "contract.returned",
  "contract.approved",
  "tranche.requested",
  "tranche.approved",
  "tranche.rejected",
  "tranche.paid",
  "project_report.due",
  "project_report.overdue",
  "project_report.submitted",
  "project_report.accepted",
  "project_report.returned",
  "expert.requested",
  "expert.submitted",
  "meeting.planned",
  "meeting.cancelled",
  "assignment.given",
  "assignment.done",
  "assignment.accepted",
  "assignment.returned",
  "assignment.cancelled",
  "assignment.overdue",
  "substitution.set",
  "letter.registered",
  "letter.approval_requested",
  "letter.returned",
  "letter.approved",
] as const;

export const notificationSchema = z.object({
  id: z.string(),
  type: z.enum(notificationTypes),
  application_id: z.string().nullable(),
  params: z.record(z.string(), z.unknown()),
  is_read: z.boolean(),
  created_at: z.string(),
});

export const notificationPageSchema = z.object({
  items: z.array(notificationSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
  unread_total: z.number(),
});

export type Notification = z.infer<typeof notificationSchema>;
export type NotificationType = (typeof notificationTypes)[number];
export type NotificationPage = z.infer<typeof notificationPageSchema>;
