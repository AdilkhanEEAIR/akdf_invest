import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { contactListSchema, contactSchema, type Contact, type ContactInput } from "../model/schema";

export const contactKeys = {
  list: (applicationId: string) => ["contacts", applicationId] as const,
};

export async function fetchContacts(applicationId: string): Promise<Contact[]> {
  return (
    await apiRequest(`/applications/${applicationId}/contacts`, { schema: contactListSchema })
  ).items;
}

export function useContacts(applicationId: string) {
  return useQuery({
    queryKey: contactKeys.list(applicationId),
    queryFn: () => fetchContacts(applicationId),
  });
}

export function addContact(applicationId: string, input: ContactInput): Promise<Contact> {
  return apiRequest(`/applications/${applicationId}/contacts`, {
    method: "POST",
    body: input,
    schema: contactSchema,
  });
}

export function updateContact(id: string, input: Partial<ContactInput>): Promise<Contact> {
  return apiRequest(`/contacts/${id}`, { method: "PATCH", body: input, schema: contactSchema });
}

export function finishContactStep(id: string): Promise<Contact> {
  return apiRequest(`/contacts/${id}/step-done`, { method: "POST", schema: contactSchema });
}
