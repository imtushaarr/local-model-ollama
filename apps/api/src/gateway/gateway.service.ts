import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { ApiKey } from '../database/entities/api-key.entity.js';
import type { Provider } from '../database/entities/provider.entity.js';
import { ProviderCatalog } from '../providers/provider.catalog.js';
import { ProviderUnavailableError } from '../providers/provider.errors.js';
import { ProvidersService } from '../providers/providers.service.js';
import { AccessService } from './access.service.js';
import type { ChatAdapter, ChatCall, Generation, Usage } from './adapter.js';
import { chatRequest } from './chat.schema.js';
import type { ChatRequest } from './chat.schema.js';
import { estimateInputTokens, estimateTokens } from './cost.js';
import { GatewayError, UpstreamError } from './gateway.error.js';
import { MeterService } from './meter.service.js';
import type { Outcome, Ticket } from './meter.service.js';
import { OllamaAdapter } from './ollama.adapter.js';
import { OpenAiAdapter } from './openai.adapter.js';

const DEFAULT_TIMEOUT_MS = 60_000;
const CALLER_LEFT = 499;

/** Where an answer is written: the HTTP response, seen from here. */
export interface Reply {
  signal: AbortSignal;
  json(body: object): void;
  event(data: object | '[DONE]'): Promise<void>;
  end(): void;
}

@Injectable()
export class GatewayService {
  private readonly logger = new Logger(GatewayService.name);

  constructor(
    private readonly access: AccessService,
    private readonly meter: MeterService,
    private readonly providers: ProvidersService,
    private readonly catalog: ProviderCatalog,
  ) {}

  async models(authorization: string | undefined) {
    const key = await this.access.authenticate(authorization);
    const allowed = await this.access.allowed(key);
    return {
      object: 'list',
      data: allowed.map(({ id, model, provider }) => ({
        id,
        object: 'model',
        created: Math.floor(model.createdAt.getTime() / 1000),
        owned_by: provider.type,
      })),
    };
  }

  async chat(authorization: string | undefined, body: unknown, reply: Reply) {
    const key = await this.access.authenticate(authorization);
    const request = parse(body);
    const target = await this.access.resolve(key, request.model);
    const stream = request.stream ?? false;
    if (stream && key.settings.streaming === false) {
      throw new GatewayError(
        400,
        'streaming_not_allowed',
        'This key does not allow streaming',
      );
    }
    const adapter = await this.adapterFor(target.provider);
    const requestId = `chatcmpl-${randomUUID().replaceAll('-', '')}`;
    const inputEstimate = estimateInputTokens(request.messages, request.tools);
    const generation = generationFor(key, request);
    const ticket = await this.meter.admit(
      key,
      target,
      requestId,
      inputEstimate,
      generation.maxTokens,
    );
    const call: ChatCall = {
      model: target.model,
      request,
      generation: { ...generation, maxTokens: ticket.maxTokens },
      timeoutMs: key.settings.timeout_ms ?? DEFAULT_TIMEOUT_MS,
      retries: key.settings.retry_attempts ?? 0,
      signal: reply.signal,
    };
    const head = {
      id: requestId,
      created: Math.floor(Date.now() / 1000),
      model: target.id,
    };
    if (stream) {
      await this.answerInPieces(
        adapter,
        call,
        head,
        inputEstimate,
        ticket,
        reply,
      );
    } else {
      await this.answerWhole(adapter, call, head, inputEstimate, ticket, reply);
    }
  }

  private async answerWhole(
    adapter: ChatAdapter,
    call: ChatCall,
    head: object,
    inputEstimate: number,
    ticket: Ticket,
    reply: Reply,
  ) {
    let answer;
    try {
      answer = await adapter.complete(call);
    } catch (error) {
      const failure = this.explain(error, reply.signal);
      await ticket.settle(failed(failure, reply.signal, inputEstimate, 0));
      throw failure;
    }
    const used = answer.usage ?? estimated(inputEstimate, answer.length);
    // Recorded before replying, so the next request sees what this one cost.
    await ticket.settle({
      status: 'success',
      httpStatus: 200,
      ...used,
      note: answer.usage ? undefined : 'Token counts are estimated',
    });
    reply.json({
      ...head,
      object: 'chat.completion',
      choices: answer.choices,
      usage: shape(used),
    });
  }

  private async answerInPieces(
    adapter: ChatAdapter,
    call: ChatCall,
    head: object,
    inputEstimate: number,
    ticket: Ticket,
    reply: Reply,
  ) {
    const chunk = { ...head, object: 'chat.completion.chunk' };
    let usage: Usage | undefined;
    let length = 0;
    let started = false;
    try {
      const pieces = await adapter.stream(call);
      for await (const piece of pieces) {
        usage = piece.usage ?? usage;
        length += piece.length;
        if (!piece.choices.length) continue;
        started = true;
        await reply.event({ ...chunk, choices: piece.choices });
      }
    } catch (error) {
      const failure = this.explain(error, reply.signal);
      // What was generated before the break is still used, and paid for.
      const partial =
        usage ?? (length ? estimated(inputEstimate, length) : undefined);
      await ticket.settle(
        failed(
          failure,
          reply.signal,
          partial?.inputTokens ?? (reply.signal.aborted ? inputEstimate : 0),
          partial?.outputTokens ?? 0,
        ),
      );
      if (!started) throw failure;
      await reply.event(failure.body());
      return reply.end();
    }
    const used = usage ?? estimated(inputEstimate, length);
    await ticket.settle({
      status: 'success',
      httpStatus: 200,
      ...used,
      note: usage ? undefined : 'Token counts are estimated',
    });
    if (call.request.stream_options?.include_usage) {
      await reply.event({ ...chunk, choices: [], usage: shape(used) });
    }
    await reply.event('[DONE]');
    reply.end();
  }

  private async adapterFor(provider: Provider): Promise<ChatAdapter> {
    if (provider.type === 'ollama' && provider.baseUrl) {
      return new OllamaAdapter(provider.baseUrl);
    }
    const hosted = this.catalog.hosted(provider.type);
    if (!hosted) {
      throw new GatewayError(502, 'upstream_error', 'Unsupported provider');
    }
    try {
      const secret = await this.providers.apiKey(provider);
      return new OpenAiAdapter(provider.type, hosted.baseUrl, secret);
    } catch (error) {
      if (!(error instanceof ProviderUnavailableError)) throw error;
      throw new GatewayError(
        502,
        'upstream_error',
        'The provider is not set up',
      );
    }
  }

  private explain(error: unknown, signal: AbortSignal) {
    if (error instanceof GatewayError) return error;
    if (signal.aborted) {
      return new GatewayError(CALLER_LEFT, 'cancelled', 'The caller left');
    }
    this.logger.error(error);
    return new GatewayError(500, 'server_error', 'The gateway failed');
  }
}

function parse(body: unknown): ChatRequest {
  const parsed = chatRequest.safeParse(body);
  if (parsed.success) return parsed.data;
  const [issue] = parsed.error.issues;
  throw new GatewayError(
    400,
    'invalid_request_error',
    `${issue.path.join('.') || 'body'}: ${issue.message}`,
  );
}

/**
 * The key's settings are the starting point and a request may adjust them,
 * except that max_tokens can only be lowered.
 */
function generationFor({ settings }: ApiKey, request: ChatRequest): Generation {
  const asked = request.max_completion_tokens ?? request.max_tokens;
  const ceiling = settings.max_tokens;
  const stop = typeof request.stop === 'string' ? [request.stop] : request.stop;
  return {
    maxTokens: asked && ceiling ? Math.min(asked, ceiling) : (asked ?? ceiling),
    temperature: request.temperature ?? settings.temperature,
    topP: request.top_p ?? settings.top_p,
    topK: settings.top_k,
    frequencyPenalty: request.frequency_penalty ?? settings.frequency_penalty,
    presencePenalty: request.presence_penalty ?? settings.presence_penalty,
    stop:
      stop ??
      (settings.stop_sequences?.length ? settings.stop_sequences : undefined),
    seed: request.seed ?? settings.seed ?? undefined,
  };
}

const estimated = (inputTokens: number, length: number): Usage => ({
  inputTokens,
  outputTokens: estimateTokens(length),
});

function failed(
  failure: GatewayError,
  signal: AbortSignal,
  inputTokens: number,
  outputTokens: number,
): Outcome {
  const cancelled = signal.aborted;
  const timedOut =
    failure instanceof UpstreamError && failure.kind === 'timeout';
  // A provider that failed outright is not charged for.
  const charged = cancelled || outputTokens > 0;
  return {
    status: cancelled ? 'cancelled' : timedOut ? 'timeout' : 'error',
    httpStatus: cancelled ? CALLER_LEFT : failure.status,
    inputTokens: charged ? inputTokens : 0,
    outputTokens,
    note: failure.message,
  };
}

const shape = ({ inputTokens, outputTokens }: Usage) => ({
  prompt_tokens: inputTokens,
  completion_tokens: outputTokens,
  total_tokens: inputTokens + outputTokens,
});
