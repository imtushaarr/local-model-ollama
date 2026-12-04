import { z } from 'zod';

// Matches numeric(18,8). Sent as text so no precision is lost.
export const price = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,8})?$/, 'Use a price such as 0 or 1.25');

// Only how the model is run. Response length belongs to the API key, so
// num_predict is not accepted: it would override the key's max_tokens.
const providerOptions = z.strictObject({
  num_ctx: z.int().min(512).max(1_000_000).optional(),
  keep_alive: z
    .string()
    .regex(/^(-1|\d{1,6}(ms|s|m|h)?)$/, 'Use a time such as 5m, 1h or -1')
    .optional(),
  repeat_penalty: z.number().min(0).max(2).optional(),
});

export const updateModel = z.strictObject({
  enabled: z.boolean().optional(),
  displayName: z.string().trim().min(1).max(200).nullable().optional(),
  inputPricePerMillionUsd: price.optional(),
  outputPricePerMillionUsd: price.optional(),
  /** Ollama only. Replaces the stored options as a whole. */
  providerOptions: providerOptions.optional(),
});

export type UpdateModel = z.infer<typeof updateModel>;
