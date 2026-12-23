import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import { requirementSchema, type Requirement, type RequirementFields } from "../model/schema";

const PATH = "/admin/references/document-requirements";

export const requirementsKey = ["references", "document-requirements"] as const;

export async function fetchRequirements(): Promise<Requirement[]> {
  return (await apiRequest(PATH, { schema: z.object({ items: z.array(requirementSchema) }) }))
    .items;
}

export function useRequirements() {
  return useQuery({ queryKey: requirementsKey, queryFn: fetchRequirements });
}

export function createRequirement(body: RequirementFields): Promise<Requirement> {
  return apiRequest(PATH, { method: "POST", body, schema: requirementSchema });
}

export function updateRequirement(
  id: string,
  body: Partial<Omit<RequirementFields, "code">> & { is_active?: boolean },
): Promise<Requirement> {
  return apiRequest(`${PATH}/${id}`, { method: "PATCH", body, schema: requirementSchema });
}
