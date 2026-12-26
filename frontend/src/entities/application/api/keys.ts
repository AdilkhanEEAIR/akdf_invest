import type { ApplicationQuery } from "./application-api";

export const applicationKeys = {
  all: ["applications"] as const,
  lists: () => [...applicationKeys.all, "list"] as const,
  list: (query: ApplicationQuery) => [...applicationKeys.lists(), query] as const,
  pipeline: (mine: boolean) => [...applicationKeys.lists(), "pipeline", mine] as const,
  queue: () => [...applicationKeys.lists(), "queue"] as const,
  tasks: () => [...applicationKeys.lists(), "tasks"] as const,
  detail: (id: string) => [...applicationKeys.all, "detail", id] as const,
  history: (id: string) => [...applicationKeys.all, "history", id] as const,
  related: (id: string, locale: string) => [...applicationKeys.all, "related", id, locale] as const,
  stages: (id: string) => [...applicationKeys.all, "stages", id] as const,
};
