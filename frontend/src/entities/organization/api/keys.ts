export const organizationKeys = {
  all: ["organization"] as const,
  ofApplication: (id: string) => [...organizationKeys.all, "application", id] as const,
  mine: () => [...organizationKeys.all, "mine"] as const,
};
