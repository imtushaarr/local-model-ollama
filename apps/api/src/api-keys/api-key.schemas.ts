import { z } from 'zod';
import { createCustomer } from '../customers/customer.schemas.js';
import { price } from '../models/model.schemas.js';

const name = z.string().trim().min(1).max(120);

const allowedModel = z.strictObject({
  modelId: z.uuid().toLowerCase(),
  // null: charge the model's own price.
  inputPricePerMillionUsd: price.nullable().default(null),
  outputPricePerMillionUsd: price.nullable().default(null),
});
const models = z
  .array(allowedModel)
  .max(200)
  .refine(
    (list) => new Set(list.map((entry) => entry.modelId)).size === list.length,
    'A model is listed twice',
  );

const settings = z.strictObject({
  temperature: z.number().min(0).max(2).optional(),
  max_tokens: z.int().min(1).max(1_000_000).optional(),
  top_p: z.number().min(0).max(1).optional(),
  top_k: z.int().min(0).max(1000).optional(),
  frequency_penalty: z.number().min(-2).max(2).optional(),
  presence_penalty: z.number().min(-2).max(2).optional(),
  stop_sequences: z.array(z.string().min(1).max(100)).max(8).optional(),
  seed: z.int().nullable().optional(),
  timeout_ms: z.int().min(1000).max(600_000).optional(),
  retry_attempts: z.int().min(0).max(5).optional(),
  streaming: z.boolean().optional(),
});

const creditLimitUsd = price.nullable();
const requestsPerMinute = z.int().min(1).max(100_000).nullable();
const expiresAt = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .refine((value) => value > new Date(), 'The expiry must be in the future')
  .nullable();

/** Given to a new key unless it states its own. */
export const DEFAULT_KEY_SETTINGS = {
  temperature: 0.7,
  max_tokens: 2048,
  top_p: 0.9,
  top_k: 40,
  frequency_penalty: 0,
  presence_penalty: 0,
  timeout_ms: 60000,
  retry_attempts: 2,
  streaming: true,
};

export const createApiKey = z
  .strictObject({
    name,
    // Whom the key is for: an existing customer, or one created with it.
    customerId: z.uuid().optional(),
    customer: createCustomer.optional(),
    models: models.default([]),
    settings: settings.default(DEFAULT_KEY_SETTINGS),
    creditLimitUsd: creditLimitUsd.default(null),
    requestsPerMinute: requestsPerMinute.default(null),
    expiresAt: expiresAt.default(null),
  })
  .refine(
    (input) => !input.customerId !== !input.customer,
    'Give either customerId or customer',
  );

/** models and settings, when given, replace what is stored as a whole. */
export const updateApiKey = z.strictObject({
  name: name.optional(),
  enabled: z.boolean().optional(),
  models: models.optional(),
  settings: settings.optional(),
  creditLimitUsd: creditLimitUsd.optional(),
  requestsPerMinute: requestsPerMinute.optional(),
  expiresAt: expiresAt.optional(),
});

export type AllowedModel = z.infer<typeof allowedModel>;
export type CreateApiKey = z.infer<typeof createApiKey>;
export type UpdateApiKey = z.infer<typeof updateApiKey>;
