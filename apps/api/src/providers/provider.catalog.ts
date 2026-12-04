import { Injectable } from '@nestjs/common';
import type { ProviderType } from '../database/entities/providers.js';

export interface HostedProvider {
  /** Fixed here, so that a key is only ever sent to its own provider. */
  baseUrl: string;
  /**
   * A path that answers only to a valid key, where listing models does not.
   * null: the provider offers none, so a key is unproven until first used.
   */
  keyCheckPath?: string | null;
}

/** Providers that follow OpenAI's API format. */
const HOSTED: Partial<Record<ProviderType, HostedProvider>> = {
  openai: { baseUrl: 'https://api.openai.com/v1' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', keyCheckPath: '/key' },
  deepseek: { baseUrl: 'https://api.deepseek.com' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1' },
  nvidia: {
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyCheckPath: null,
  },
  mistral: { baseUrl: 'https://api.mistral.ai/v1' },
  xai: { baseUrl: 'https://api.x.ai/v1' },
  together: { baseUrl: 'https://api.together.xyz/v1' },
  fireworks: { baseUrl: 'https://api.fireworks.ai/inference/v1' },
  cerebras: { baseUrl: 'https://api.cerebras.ai/v1' },
};

const AVAILABLE: [ProviderType, string][] = [
  ['ollama', 'Ollama (Local)'],
  ['openai', 'OpenAI'],
  ['openrouter', 'OpenRouter'],
  ['deepseek', 'DeepSeek'],
  ['groq', 'Groq'],
  ['nvidia', 'NVIDIA'],
  ['mistral', 'Mistral AI'],
  ['xai', 'xAI (Grok)'],
  ['together', 'Together AI'],
  ['fireworks', 'Fireworks AI'],
  ['cerebras', 'Cerebras'],
];

/** Listed so people know what is planned. They cannot be connected yet. */
const COMING_SOON = [
  'Anthropic',
  'Google Gemini',
  'Google Vertex AI',
  'Azure OpenAI',
  'AWS Bedrock',
  'Cohere',
  'Perplexity',
  'Hugging Face',
  'Replicate',
  'SambaNova',
  'AI21 Labs',
  'Ollama Cloud',
];

/** Offered for Ollama in addition to whatever is downloaded or typed in. */
export const OLLAMA_SUGGESTIONS = [
  { name: 'phi4:latest', label: 'Phi-4', sizeBytes: 9_053_115_905 },
  { name: 'mistral:latest', label: 'Mistral', sizeBytes: 4_372_823_897 },
  { name: 'gemma3:4b', label: 'Gemma 3 4B', sizeBytes: 3_350_272_259 },
  {
    name: 'llama3.3:latest',
    label: 'Llama 3.3 70B',
    sizeBytes: 42_520_413_354,
  },
  { name: 'deepseek-r1:8b', label: 'DeepSeek R1 8B', sizeBytes: 5_225_375_560 },
  { name: 'qwen3.5:4b', label: 'Qwen 3.5 4B', sizeBytes: 3_324_173_757 },
  { name: 'qwen3.5:9b', label: 'Qwen 3.5 9B', sizeBytes: 6_550_825_373 },
];

@Injectable()
export class ProviderCatalog {
  list() {
    return [
      ...AVAILABLE.map(([type, label]) => ({
        type,
        label,
        needsKey: type !== 'ollama',
        keyVerified: this.hosted(type)?.keyCheckPath !== null,
        available: true,
      })),
      ...COMING_SOON.map((label) => ({
        type: label.toLowerCase().replaceAll(' ', '-'),
        label,
        needsKey: true,
        keyVerified: false,
        available: false,
      })),
    ];
  }

  label(type: ProviderType) {
    return AVAILABLE.find(([known]) => known === type)?.[1] ?? type;
  }

  hosted(type: ProviderType) {
    return HOSTED[type];
  }
}
