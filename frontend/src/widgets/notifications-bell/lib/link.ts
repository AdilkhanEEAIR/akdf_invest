import type { NotificationType } from "@/entities/notification";
import type { UserRole } from "@/entities/session";

function tabOf(type: NotificationType | undefined): string {
  if (type?.startsWith("project_report.")) {
    return "?tab=monitoring";
  }
  if (type?.startsWith("tranche.")) {
    return "?tab=tranches";
  }
  if (type?.startsWith("obligation.")) {
    return "?tab=obligations";
  }
  return type?.startsWith("contract.") ? "?tab=contracts" : "";
}

export function notificationHref(
  role: UserRole,
  applicationId: string | null,
  type?: NotificationType,
  params: Record<string, unknown> = {},
): string | null {
  const { project_id: projectId, assignment_id: assignmentId, letter_id: letterId } = params;
  const staff = role === "analyst" || role === "board" || role === "admin";
  if (typeof assignmentId === "string") {
    return staff ? `/${role}/assignments?open=${assignmentId}` : null;
  }
  if (typeof letterId === "string") {
    return staff ? `/${role}/letters/${letterId}` : null;
  }
  if (type === "substitution.set") {
    return "/profile";
  }
  if (type === "question.answered") {
    return role === "applicant" ? "/applicant/questions" : null;
  }
  if (type === "meeting.planned" || type === "meeting.cancelled") {
    return role === "analyst" || role === "board" ? `/${role}/meetings` : null;
  }
  if (type === "contract.approval_requested") {
    return role === "expert" || role === "board" ? `/${role}/contracts` : null;
  }
  if (typeof projectId === "string") {
    if (role === "applicant") {
      return `/applicant/projects/${projectId}`;
    }
    return role === "analyst" || role === "board"
      ? `/${role}/portfolio/${projectId}${tabOf(type)}`
      : null;
  }
  if (!applicationId) {
    return null;
  }
  switch (role) {
    case "applicant":
      return `/applicant/applications/${applicationId}`;
    case "analyst":
      return `/analyst/applications/${applicationId}`;
    case "board":
      return `/board/applications/${applicationId}`;
    case "expert":
      return `/expert/applications/${applicationId}`;
    case "admin":
      return null;
  }
}
