import type { Model } from '../database/entities/model.entity.js';
import type { ChatRequest } from './chat.schema.js';

/** Sampling and length, after the key's settings and limits are applied. */
export interface Generation {
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  topK?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stop?: string[];
  seed?: number;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface ChatCall {
  model: Model;
  request: ChatRequest;
  generation: Generation;
  timeoutMs: number;
  retries: number;
  /** Aborted when the caller goes away. */
  signal: AbortSignal;
}

/** One piece of a streamed answer, as OpenAI shapes it. */
export interface Piece {
  choices: object[];
  usage?: Usage;
  /** Characters of generated text, to estimate tokens if usage never comes. */
  length: number;
}

export interface Completion {
  choices: object[];
  usage?: Usage;
  length: number;
}

export interface ChatAdapter {
  complete(call: ChatCall): Promise<Completion>;
  /** Resolves once the provider has accepted the request. */
  stream(call: ChatCall): Promise<AsyncIterable<Piece>>;
}
