import { cookies } from "next/headers";
import { NAV_COOKIE, parseNavMode, type NavMode } from "../model/nav-mode";

export async function getNavMode(): Promise<NavMode> {
  return parseNavMode((await cookies()).get(NAV_COOKIE)?.value);
}
