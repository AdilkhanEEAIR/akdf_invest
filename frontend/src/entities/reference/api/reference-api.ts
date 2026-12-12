import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { regionListSchema, sectorListSchema, type Region, type Sector } from "../model/schema";

export const referenceKeys = {
  sectors: ["references", "sectors"] as const,
  regions: ["references", "regions"] as const,
};

export async function fetchSectors(): Promise<Sector[]> {
  return (await apiRequest("/references/sectors", { schema: sectorListSchema })).items;
}

export async function fetchRegions(): Promise<Region[]> {
  return (await apiRequest("/references/regions", { schema: regionListSchema })).items;
}

export function useSectors() {
  return useQuery({ queryKey: referenceKeys.sectors, queryFn: fetchSectors, staleTime: Infinity });
}

export function useRegions() {
  return useQuery({ queryKey: referenceKeys.regions, queryFn: fetchRegions, staleTime: Infinity });
}
