import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { API_PREFIX, apiRequest, apiUpload } from "@/shared/api";
import {
  documentListSchema,
  documentSchema,
  type Document,
  type DocumentKind,
} from "../model/schema";

export const DOCUMENTS_REFRESH_MS = 3000;

export const documentKeys = {
  list: (applicationId: string) => ["documents", applicationId] as const,
};

export async function fetchDocuments(applicationId: string): Promise<Document[]> {
  return (
    await apiRequest(`/applications/${applicationId}/documents`, { schema: documentListSchema })
  ).items;
}

export function uploadDocument(
  applicationId: string,
  kind: DocumentKind,
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<Document> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  return apiUpload(`/applications/${applicationId}/documents`, {
    schema: documentSchema,
    form,
    ...(onProgress ? { onProgress } : {}),
  });
}

export function deleteDocument(documentId: string): Promise<undefined> {
  return apiRequest(`/documents/${documentId}`, { method: "DELETE", schema: z.undefined() });
}

export function downloadUrl(documentId: string): string {
  return `${API_PREFIX}/documents/${documentId}/download`;
}

export function useDocuments(applicationId: string) {
  return useQuery({
    queryKey: documentKeys.list(applicationId),
    queryFn: () => fetchDocuments(applicationId),
    refetchInterval: (query) =>
      query.state.data?.some((document) => document.text_status === "pending")
        ? DOCUMENTS_REFRESH_MS
        : false,
  });
}
