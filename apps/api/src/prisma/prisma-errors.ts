import { Prisma } from '../generated/prisma/client.js';

export const UNIQUE_CONSTRAINT = 'P2002';
export const FOREIGN_KEY_CONSTRAINT = 'P2003';
export const RECORD_NOT_FOUND = 'P2025';

export function isPrismaError(error: unknown, code: string) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}
