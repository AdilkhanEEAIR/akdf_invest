export const applicationKeys = {
  all: ["applications"] as const,
  lists: () => [...applicationKeys.all, "list"] as const,
  list: (page: number) => [...applicationKeys.lists(), page] as const,
  detail: (id: string) => [...applicationKeys.all, "detail", id] as const,
  history: (id: string) => [...applicationKeys.all, "history", id] as const,
};
