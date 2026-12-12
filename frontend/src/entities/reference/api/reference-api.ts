import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  regionListSchema,
  regionSchema,
  sectorListSchema,
  sectorSchema,
  type Region,
  type Sector,
} from "../model/schema";

export const referenceKeys = {
  sectors: ["references", "sectors"] as const,
  regions: ["references", "regions"] as const,
};

export async function fetchSectors(): Promise<Sector[]> {
  return (
    await apiRequest("/references/sectors?include_inactive=true", { schema: sectorListSchema })
  ).items;
}

export async function fetchRegions(): Promise<Region[]> {
  return (
    await apiRequest("/references/regions?include_inactive=true", { schema: regionListSchema })
  ).items;
}

export function useSectors() {
  return useQuery({ queryKey: referenceKeys.sectors, queryFn: fetchSectors, staleTime: Infinity });
}

export function useRegions() {
  return useQuery({ queryKey: referenceKeys.regions, queryFn: fetchRegions, staleTime: Infinity });
}

export type ReferenceKind = "sectors" | "regions";

export interface ReferenceNames {
  name_ru: string;
  name_ky: string;
  name_en: string;
}

export interface ReferenceCreate extends ReferenceNames {
  code: string;
  latitude?: number;
  longitude?: number;
}

export type ReferenceUpdate = Partial<ReferenceNames> & { is_active?: boolean };

export function createReference(
  kind: ReferenceKind,
  body: ReferenceCreate,
): Promise<Sector | Region> {
  return kind === "sectors"
    ? apiRequest("/admin/references/sectors", { method: "POST", body, schema: sectorSchema })
    : apiRequest("/admin/references/regions", { method: "POST", body, schema: regionSchema });
}

export function updateReference(
  kind: ReferenceKind,
  id: string,
  body: ReferenceUpdate,
): Promise<Sector | Region> {
  return kind === "sectors"
    ? apiRequest(`/admin/references/sectors/${id}`, { method: "PATCH", body, schema: sectorSchema })
    : apiRequest(`/admin/references/regions/${id}`, {
        method: "PATCH",
        body,
        schema: regionSchema,
      });
}
