import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";

export const EXTERNAL_OVERVIEW_PATH = "/api/v1/external/overview";

const apiKeySchema = z.object({
  id: z.string(),
  name: z.string(),
  prefix: z.string(),
  expires_on: z.string(),
  state: z.enum(["active", "expired", "revoked"]),
  created_by: z.string().nullable(),
  created_at: z.string(),
  last_used_at: z.string().nullable(),
});
const issuedKeySchema = apiKeySchema.extend({ key: z.string() });
const apiKeysSchema = z.object({ items: z.array(apiKeySchema) });

export type ApiKey = z.infer<typeof apiKeySchema>;
export type IssuedApiKey = z.infer<typeof issuedKeySchema>;

export interface ApiKeyInput {
  name: string;
  expires_on: string;
}

export const apiKeyKeys = { all: ["api-keys"] as const };

export function useApiKeys() {
  return useQuery({
    queryKey: apiKeyKeys.all,
    queryFn: async () => (await apiRequest("/admin/api-keys", { schema: apiKeysSchema })).items,
  });
}

export function issueApiKey(input: ApiKeyInput): Promise<IssuedApiKey> {
  return apiRequest("/admin/api-keys", { method: "POST", body: input, schema: issuedKeySchema });
}

export function revokeApiKey(id: string): Promise<ApiKey> {
  return apiRequest(`/admin/api-keys/${id}/revoke`, { method: "POST", schema: apiKeySchema });
}
