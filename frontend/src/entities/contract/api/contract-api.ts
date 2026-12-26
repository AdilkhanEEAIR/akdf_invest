import { useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest, apiUpload } from "@/shared/api";
import {
  approverListSchema,
  contractListSchema,
  contractSchema,
  termChangesSchema,
  toApproveSchema,
  type Contract,
  type ContractKind,
} from "../model/schema";

export const contractKeys = {
  all: ["contracts"] as const,
  project: (projectId: string) => ["contracts", "project", projectId] as const,
  approvers: ["contracts", "approvers"] as const,
  toApprove: ["contracts", "to-approve"] as const,
};

export function useContracts(projectId: string) {
  return useQuery({
    queryKey: contractKeys.project(projectId),
    queryFn: () =>
      apiRequest(`/portfolio/projects/${projectId}/contracts`, { schema: contractListSchema }),
  });
}

export function useApprovers() {
  return useQuery({
    queryKey: contractKeys.approvers,
    queryFn: () => apiRequest("/contracts/approvers", { schema: approverListSchema }),
  });
}

export function useContractsToApprove(enabled = true) {
  return useQuery({
    queryKey: contractKeys.toApprove,
    queryFn: () => apiRequest("/contracts/to-approve", { schema: toApproveSchema }),
    enabled,
  });
}

export function useContractChanges(id: string, otherId: string) {
  return useQuery({
    queryKey: [...contractKeys.all, "compare", id, otherId] as const,
    queryFn: () => apiRequest(`/contracts/${id}/compare/${otherId}`, { schema: termChangesSchema }),
  });
}

export function createContract(
  projectId: string,
  body: { kind: ContractKind; fund_signatory: string; special_terms: string | null },
): Promise<Contract> {
  return apiRequest(`/portfolio/projects/${projectId}/contracts`, {
    method: "POST",
    body,
    schema: contractSchema,
  });
}

export function sendContract(id: string, approverIds: string[]): Promise<Contract> {
  return apiRequest(`/contracts/${id}/send`, {
    method: "POST",
    body: { approver_ids: approverIds },
    schema: contractSchema,
  });
}

export function decideContract(
  id: string,
  body: { decision: "approved" | "returned"; note: string | null },
): Promise<Contract> {
  return apiRequest(`/contracts/${id}/decide`, { method: "POST", body, schema: contractSchema });
}

export function cancelContract(id: string): Promise<Contract> {
  return apiRequest(`/contracts/${id}/cancel`, { method: "POST", schema: contractSchema });
}

export function signContract(id: string, signedOn: string, scan: File): Promise<Contract> {
  const form = new FormData();
  form.set("signed_on", signedOn);
  form.set("file", scan);
  return apiUpload(`/contracts/${id}/sign`, { form, schema: contractSchema });
}

export function contractFileUrl(id: string, file: "file" | "scan"): string {
  return `${API_PREFIX}/contracts/${id}/${file}`;
}
