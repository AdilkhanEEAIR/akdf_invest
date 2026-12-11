import type { UserRole } from "./schema";

const roleHomePaths: Record<UserRole, string> = {
  applicant: "/applicant",
  analyst: "/analyst/pipeline",
  board: "/board/queue",
  admin: "/admin/users",
};

export function roleHomePath(role: UserRole): string {
  return roleHomePaths[role];
}
