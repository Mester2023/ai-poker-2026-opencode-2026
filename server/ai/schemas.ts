import { z } from 'zod';

/** Structured output schema for a bot's poker decision. */
export const actionDecisionSchema = z.object({
  type: z
    .enum(['fold', 'check', 'call', 'bet', 'raise', 'all-in'])
    .describe('Must exactly match one of the provided legal action types.'),
  amount: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe(
      'For bet/raise: the TOTAL target betThisRound (not the increment), within minAmount/maxAmount. Omit for fold/check. For call/all-in the server normalizes the amount.',
    ),
  reason: z
    .string()
    .max(200)
    .optional()
    .describe('One short sentence explaining the decision.'),
});

export type ActionDecision = z.infer<typeof actionDecisionSchema>;
