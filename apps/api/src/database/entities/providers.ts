export const PROVIDER_TYPES = [
  'ollama',
  'openai',
  'anthropic',
  'google',
  'mistral',
  'openrouter',
  'deepseek',
  'groq',
  'nvidia',
  'xai',
  'together',
  'fireworks',
  'cerebras',
] as const;

export type ProviderType = (typeof PROVIDER_TYPES)[number];
