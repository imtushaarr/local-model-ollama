import { z } from 'zod';

export const renameOrganization = z.strictObject({
  name: z.string().trim().min(1).max(120),
});

export type RenameOrganization = z.output<typeof renameOrganization>;
