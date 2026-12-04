import { z } from 'zod';
import {
  AUDIENCES,
  CUSTOMER_TYPES,
} from '../database/entities/customer.entity.js';

const name = z.string().trim().min(1).max(200);
const type = z.enum(CUSTOMER_TYPES);
const audience = z.enum(AUDIENCES);
const externalId = z.string().trim().min(1).max(255).nullable();

export const createCustomer = z.strictObject({
  name,
  type: type.default('application'),
  audience: audience.default('internal'),
  externalId: externalId.default(null),
});

export const updateCustomer = z.strictObject({
  name: name.optional(),
  type: type.optional(),
  audience: audience.optional(),
  externalId: externalId.optional(),
  enabled: z.boolean().optional(),
});

export type CreateCustomer = z.infer<typeof createCustomer>;
export type UpdateCustomer = z.infer<typeof updateCustomer>;
