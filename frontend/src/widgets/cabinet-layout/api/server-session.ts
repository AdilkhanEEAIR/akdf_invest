import { cookies } from "next/headers";
import { authUserResponseSchema, type AuthUserResponse } from "@/entities/session";
import { backendUrl } from "@/shared/config";

const ACCESS_COOKIE = "akdf_access";

export async function getServerSession(): Promise<AuthUserResponse | null> {
  const access = (await cookies()).get(ACCESS_COOKIE);
  if (!access) {
    return null;
  }
  try {
    const response = await fetch(`${backendUrl()}/api/v1/auth/me`, {
      headers: { Accept: "application/json", Cookie: `${ACCESS_COOKIE}=${access.value}` },
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    const parsed = authUserResponseSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
