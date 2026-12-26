import type { NotificationType } from "@/entities/notification";
import type { UserRole } from "@/entities/session";

export function notificationHref(
  role: UserRole,
  applicationId: string | null,
  type?: NotificationType,
  projectId?: unknown,
): string | null {
  if (type === "question.answered") {
    return role === "applicant" ? "/applicant/questions" : null;
  }
  if (type === "meeting.planned" || type === "meeting.cancelled") {
    return role === "analyst" || role === "board" ? `/${role}/meetings` : null;
  }
  if (typeof projectId === "string") {
    if (role === "applicant") {
      return `/applicant/projects/${projectId}`;
    }
    return role === "analyst" || role === "board" ? `/${role}/portfolio/${projectId}` : null;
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
