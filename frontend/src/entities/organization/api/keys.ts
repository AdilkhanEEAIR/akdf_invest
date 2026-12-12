export const organizationKeys = {
  all: ["organization"] as const,
  mine: () => [...organizationKeys.all, "mine"] as const,
};
