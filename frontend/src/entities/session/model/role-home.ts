import type { UserRole } from "./schema";

const roleHomePaths: Record<UserRole, string> = {
  applicant: "/applicant",
  analyst: "/analyst/tasks",
  board: "/board/queue",
  expert: "/expert/queue",
  admin: "/admin/users",
};

export function roleHomePath(role: UserRole): string {
  return roleHomePaths[role];
}
