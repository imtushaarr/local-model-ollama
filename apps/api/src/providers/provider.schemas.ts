import { z } from 'zod';

const baseUrl = z
  .url({ protocol: /^https?$/, abort: true })
  .max(500)
  .refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password && !url.search && !url.hash;
  }, 'Use a plain address, without credentials, query or fragment')
  .transform((value) => value.replace(/\/+$/, ''));

const name = z.string().trim().min(1).max(120);
// Printable characters only: it is sent in a header.
const apiKey = z
  .string()
  .trim()
  .min(8)
  .max(500)
  .regex(/^[\x21-\x7e]+$/, 'An API key has no spaces or special characters');

export const createProvider = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('ollama'),
    name: name.optional(),
    baseUrl: baseUrl.default('http://127.0.0.1:11434'),
  }),
  // Hosted providers have fixed addresses; only the key is given.
  z.strictObject({
    type: z.enum([
      'openai',
      'openrouter',
      'deepseek',
      'groq',
      'nvidia',
      'mistral',
      'xai',
      'together',
      'fireworks',
      'cerebras',
    ]),
    name: name.optional(),
    apiKey,
  }),
]);

export const updateProvider = z.strictObject({
  name: name.optional(),
  apiKey: apiKey.optional(),
});

/** A model in Ollama's library, optionally namespaced and tagged. */
export const modelName = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(
    /^([a-z0-9][a-z0-9_-]*\/)?[a-z0-9][a-z0-9._-]*(:[a-z0-9][a-z0-9._-]*)?$/,
    'Use a name from ollama.com/search, such as qwen3.5:4b',
  )
  .refine(
    (value) => !/[:-]cloud$/.test(value),
    'Cloud models are not supported yet. Choose a local one.',
  )
  .transform((value) => (value.includes(':') ? value : `${value}:latest`));

export const download = z.strictObject({ name: modelName });

export type CreateProvider = z.infer<typeof createProvider>;
export type UpdateProvider = z.infer<typeof updateProvider>;
export type Download = z.infer<typeof download>;
