import { z } from "zod";

export const voteChoices = ["for", "against", "abstain", "recused"] as const;
export const roundResults = ["approved", "rejected", "returned", "no_quorum", "withdrawn"] as const;

export const voteSchema = z.object({
  voter_id: z.string(),
  full_name: z.string(),
  choice: z.enum(voteChoices),
  reason_code: z.string().nullable(),
  comment: z.string().nullable(),
  created_at: z.string(),
  dissent: z.string().nullish(),
  dissent_at: z.string().nullish(),
});

export const roundSchema = z.object({
  position: z.number(),
  opened_at: z.string(),
  closed_at: z.string().nullable(),
  result: z.enum(roundResults).nullable(),
  quorum: z.number(),
  proposal: z.object({
    amount: z.number(),
    share_percent: z.number(),
    conditions: z.string().nullable(),
    rationale: z.string(),
  }),
  members: z.array(z.object({ user_id: z.string(), full_name: z.string() })),
  voted: z.number(),
  can_vote: z.boolean(),
  my_vote: z.enum(voteChoices).nullable(),
  can_dissent: z.boolean().optional(),
  dissent_until: z.string().nullish(),
  votes: z.array(voteSchema).nullable(),
});

export const votingSchema = z.object({ enabled: z.boolean(), rounds: z.array(roundSchema) });
export const reasonSchema = z.object({ code: z.string(), name: z.string() });

export type VoteChoice = (typeof voteChoices)[number];
export type VotingRound = z.infer<typeof roundSchema>;
export type Voting = z.infer<typeof votingSchema>;
export type RejectionReason = z.infer<typeof reasonSchema>;

export interface VotePayload {
  choice: VoteChoice;
  reason_code: string | null;
  comment: string | null;
}
