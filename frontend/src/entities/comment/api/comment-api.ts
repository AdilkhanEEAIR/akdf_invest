import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { commentListSchema, commentSchema, type Comment } from "../model/schema";

export const commentKeys = {
  list: (applicationId: string) => ["comments", applicationId] as const,
};

export async function fetchComments(applicationId: string): Promise<Comment[]> {
  return (
    await apiRequest(`/applications/${applicationId}/comments`, { schema: commentListSchema })
  ).items;
}

export function addComment(applicationId: string, body: string): Promise<Comment> {
  return apiRequest(`/applications/${applicationId}/comments`, {
    method: "POST",
    body: { body },
    schema: commentSchema,
  });
}

export function useComments(applicationId: string) {
  return useQuery({
    queryKey: commentKeys.list(applicationId),
    queryFn: () => fetchComments(applicationId),
  });
}
