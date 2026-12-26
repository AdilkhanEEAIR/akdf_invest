import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import {
  assignmentPageSchema,
  assignmentPeopleSchema,
  assignmentSchema,
  type Assignment,
  type AssignmentBox,
  type AssignmentPage,
  type AssignmentPerson,
  type AssignmentState,
} from "../model/schema";

export interface AssignmentInput {
  assignee_id: string;
  text: string;
  due_on: string;
  application_id: string | null;
}

export type AssignmentAction = "finish" | "accept" | "return" | "cancel";

export const assignmentKeys = {
  all: ["assignments"] as const,
  list: (box: AssignmentBox, state: AssignmentState, page: number) =>
    [...assignmentKeys.all, "list", { box, state, page }] as const,
  one: (id: string) => [...assignmentKeys.all, "one", id] as const,
  people: () => [...assignmentKeys.all, "people"] as const,
};

function fetchAssignments(
  box: AssignmentBox,
  state: AssignmentState,
  page: number,
): Promise<AssignmentPage> {
  const query = new URLSearchParams({ box, state, page: String(page) });
  return apiRequest(`/assignments?${query.toString()}`, { schema: assignmentPageSchema });
}

export function useAssignments(
  box: AssignmentBox,
  state: AssignmentState,
  page: number,
  enabled = true,
) {
  return useQuery({
    queryKey: assignmentKeys.list(box, state, page),
    queryFn: () => fetchAssignments(box, state, page),
    enabled,
  });
}

export function useAssignment(id: string | null) {
  return useQuery({
    queryKey: assignmentKeys.one(id ?? ""),
    queryFn: () => apiRequest(`/assignments/${id ?? ""}`, { schema: assignmentSchema }),
    enabled: id !== null,
  });
}

async function fetchPeople(): Promise<AssignmentPerson[]> {
  return (await apiRequest("/assignments/people", { schema: assignmentPeopleSchema })).items;
}

export function useAssignmentPeople(enabled = true) {
  return useQuery({ queryKey: assignmentKeys.people(), queryFn: fetchPeople, enabled });
}

export function createAssignment(input: AssignmentInput): Promise<Assignment> {
  return apiRequest("/assignments", { method: "POST", body: input, schema: assignmentSchema });
}

export function moveAssignment(
  id: string,
  action: AssignmentAction,
  words: string,
): Promise<Assignment> {
  const text = words.trim() || null;
  const bodies = {
    finish: { report: text },
    return: { note: text },
    cancel: { note: text },
    accept: undefined,
  };
  return apiRequest(`/assignments/${id}/${action}`, {
    method: "POST",
    body: bodies[action],
    schema: assignmentSchema,
  });
}
