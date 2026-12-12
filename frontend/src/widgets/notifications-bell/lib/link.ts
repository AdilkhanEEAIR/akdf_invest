import type { UserRole } from "@/entities/session";

export function notificationHref(role: UserRole, applicationId: string | null): string | null {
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
    case "admin":
      return null;
  }
}
