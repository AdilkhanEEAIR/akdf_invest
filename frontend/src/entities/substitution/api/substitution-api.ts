import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  substitutionListSchema,
  substitutionSchema,
  type Substitution,
  type SubstitutionList,
} from "../model/schema";

export interface SubstitutionInput {
  substitute_id: string;
  starts_on: string;
  ends_on: string;
}

export const substitutionKeys = {
  all: ["substitutions"] as const,
  of: (userId: string | null) => [...substitutionKeys.all, userId ?? "me"] as const,
};

function base(userId: string | null): string {
  return userId ? `/admin/users/${userId}/substitutions` : "/users/me/substitutions";
}

function fetchSubstitutions(userId: string | null): Promise<SubstitutionList> {
  return apiRequest(base(userId), { schema: substitutionListSchema });
}

export function useSubstitutions(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: substitutionKeys.of(userId),
    queryFn: () => fetchSubstitutions(userId),
    enabled,
  });
}

export function createSubstitution(
  userId: string | null,
  input: SubstitutionInput,
): Promise<Substitution> {
  return apiRequest(base(userId), { method: "POST", body: input, schema: substitutionSchema });
}

export function cancelSubstitution(userId: string | null, id: string): Promise<Substitution> {
  return apiRequest(`${base(userId)}/${id}/cancel`, {
    method: "POST",
    schema: substitutionSchema,
  });
}
