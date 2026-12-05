import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { providerFetch } from '../providers/address-policy.js';
import type {
  ChatAdapter,
  ChatCall,
  Completion,
  Piece,
  Usage,
} from './adapter.js';
import type { ChatMessage } from './chat.schema.js';
import { GatewayError, UpstreamError } from './gateway.error.js';
import { parseJson, send } from './upstream.js';

const answer = z.object({
  message: z
    .object({
      content: z.string().optional(),
      thinking: z.string().optional(),
      tool_calls: z
        .array(
          z.object({
            function: z.object({ name: z.string(), arguments: z.unknown() }),
          }),
        )
        .optional(),
    })
    .optional(),
  done: z.boolean().optional(),
  done_reason: z.string().optional(),
  prompt_eval_count: z.number().optional(),
  eval_count: z.number().optional(),
  error: z.string().optional(),
});
type Answer = z.infer<typeof answer>;

/**
 * Uses Ollama's own chat API, not its OpenAI-compatible one, which cannot set
 * machine options such as num_ctx and keep_alive.
 */
export class OllamaAdapter implements ChatAdapter {
  constructor(private readonly baseUrl: string) {}

  async complete(call: ChatCall): Promise<Completion> {
    const upstream = await this.send(call, false);
    const reply = read(await upstream.json());
    const message = translate(reply);
    return {
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: message.content ?? '',
            reasoning: message.reasoning,
            tool_calls: message.tool_calls,
          },
          finish_reason: finishReason(reply, !!message.tool_calls),
        },
      ],
      usage: usageOf(reply),
      length: message.length,
    };
  }

  async stream(call: ChatCall) {
    const upstream = await this.send(call, true);
    return pieces(upstream.lines());
  }

  private send(call: ChatCall, stream: boolean) {
    const { model, request, generation } = call;
    const { num_ctx, repeat_penalty, keep_alive } = model.providerOptions;
    const format = request.response_format;
    return send({
      url: `${this.baseUrl}/api/chat`,
      fetch: providerFetch,
      timeoutMs: call.timeoutMs,
      retries: call.retries,
      signal: call.signal,
      body: {
        model: model.name,
        messages: request.messages.map(toOllama),
        stream,
        tools: request.tool_choice === 'none' ? undefined : request.tools,
        think: request.reasoning_effort === 'none' ? false : undefined,
        format:
          format?.type === 'json_object'
            ? 'json'
            : format?.type === 'json_schema'
              ? (format.json_schema as { schema?: object } | undefined)?.schema
              : undefined,
        // Ollama reads a bare number as seconds, but not a numeric string.
        keep_alive:
          keep_alive && /^-?\d+$/.test(keep_alive)
            ? Number(keep_alive)
            : keep_alive,
        options: {
          num_ctx,
          repeat_penalty,
          num_predict: generation.maxTokens,
          temperature: generation.temperature,
          top_p: generation.topP,
          top_k: generation.topK,
          frequency_penalty: generation.frequencyPenalty,
          presence_penalty: generation.presencePenalty,
          stop: generation.stop,
          seed: generation.seed,
        },
      },
    });
  }
}

async function* pieces(lines: AsyncIterable<string>): AsyncIterable<Piece> {
  let first = true;
  let calls = 0;
  for await (const line of lines) {
    if (!line.trim()) continue;
    const reply = read(parseJson(line));
    const { content, reasoning, tool_calls, length } = translate(reply);
    const delta = {
      role: first ? 'assistant' : undefined,
      content,
      reasoning,
      tool_calls: tool_calls?.map((call) => ({ index: calls++, ...call })),
    };
    first = false;
    yield {
      choices: [
        {
          index: 0,
          delta,
          finish_reason: reply.done ? finishReason(reply, calls > 0) : null,
        },
      ],
      usage: reply.done ? usageOf(reply) : undefined,
      length,
    };
    if (reply.done) return;
  }
  throw new UpstreamError(502, 'The answer ended before it was finished');
}

function read(value: unknown): Answer {
  const parsed = answer.safeParse(value);
  if (!parsed.success) {
    throw new UpstreamError(502, 'The provider did not answer like Ollama');
  }
  if (parsed.data.error) {
    throw new UpstreamError(502, `Ollama: ${parsed.data.error.slice(0, 300)}`);
  }
  return parsed.data;
}

function translate({ message }: Answer) {
  const toolCalls = message?.tool_calls?.map((call) => ({
    id: `call_${randomUUID().replaceAll('-', '')}`,
    type: 'function' as const,
    function: {
      name: call.function.name,
      arguments: JSON.stringify(call.function.arguments ?? {}),
    },
  }));
  return {
    content: message?.content,
    reasoning: message?.thinking || undefined,
    tool_calls: toolCalls?.length ? toolCalls : undefined,
    length:
      (message?.content?.length ?? 0) +
      (message?.thinking?.length ?? 0) +
      (toolCalls ? JSON.stringify(toolCalls).length : 0),
  };
}

const finishReason = (reply: Answer, calledTools: boolean) =>
  calledTools
    ? 'tool_calls'
    : reply.done_reason === 'length'
      ? 'length'
      : 'stop';

const usageOf = (reply: Answer): Usage | undefined =>
  reply.eval_count === undefined
    ? undefined
    : {
        inputTokens: reply.prompt_eval_count ?? 0,
        outputTokens: reply.eval_count,
      };

function toOllama(message: ChatMessage) {
  const { role, content } = message;
  const parts = Array.isArray(content) ? content : [];
  const text = Array.isArray(content)
    ? parts
        .filter((part) => part.type === 'text')
        .map((part) => String(part.text))
        .join('\n')
    : (content ?? '');
  const images = parts
    .filter((part) => part.type !== 'text')
    .map((part) => {
      const url = (part.image_url as { url?: unknown } | undefined)?.url;
      const data =
        typeof url === 'string'
          ? /^data:image\/[a-z+.-]+;base64,(.+)$/s.exec(url)?.[1]
          : undefined;
      // Fetching an address on a caller's behalf would reach into this network.
      if (!data) {
        throw new GatewayError(
          400,
          'invalid_request_error',
          'Send images as base64 data URLs. Other content types are not supported.',
        );
      }
      return data;
    });
  const calls = message.tool_calls as
    { function?: { name?: string; arguments?: string } }[] | undefined;
  return {
    role: role === 'developer' ? 'system' : role,
    content: text,
    images: images.length ? images : undefined,
    tool_calls: calls?.map((call) => ({
      function: {
        name: call.function?.name,
        arguments: parseJson(call.function?.arguments ?? '{}') ?? {},
      },
    })),
    tool_name: typeof message.name === 'string' ? message.name : undefined,
  };
}
