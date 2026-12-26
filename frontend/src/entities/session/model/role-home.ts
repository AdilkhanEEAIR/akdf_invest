import type { AuthUserResponse, UserRole } from "./schema";

const SECOND_STEP_PATH = "/second-step";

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

export function sessionHomePath(session: AuthUserResponse, requested?: string | null): string {
  if (session.second_step_required) {
    return SECOND_STEP_PATH;
  }
  return requested ?? roleHomePath(session.user.role);
}
