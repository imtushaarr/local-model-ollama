import { z } from 'zod';
import type {
  ChatAdapter,
  ChatCall,
  Completion,
  Piece,
  Usage,
} from './adapter.js';
import { UpstreamError } from './gateway.error.js';
import { explanation, parseJson, redact, send } from './upstream.js';

const usage = z
  .object({ prompt_tokens: z.number(), completion_tokens: z.number() })
  .nullish();
const completion = z.object({
  choices: z.array(z.looseObject({})),
  usage,
});
const chunk = z.object({
  choices: z.array(z.looseObject({})).default([]),
  usage,
  x_groq: z.object({ usage }).nullish(),
});

/** Providers that follow OpenAI's chat API. */
export class OpenAiAdapter implements ChatAdapter {
  constructor(
    private readonly type: string,
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  async complete(call: ChatCall): Promise<Completion> {
    const upstream = await this.send(call, false);
    const parsed = completion.safeParse(await upstream.json());
    if (!parsed.success) {
      throw new UpstreamError(502, 'The provider sent an unreadable answer');
    }
    const { choices } = parsed.data;
    return {
      choices,
      usage: usageOf(parsed.data.usage),
      length: choices.reduce<number>(
        (sum, choice) => sum + generated(choice.message),
        0,
      ),
    };
  }

  async stream(call: ChatCall) {
    const upstream = await this.send(call, true);
    return this.pieces(upstream.lines());
  }

  private async *pieces(lines: AsyncIterable<string>): AsyncIterable<Piece> {
    let finished = false;
    for await (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      const value = parseJson(data);
      const failure = explanation(data);
      if (failure) {
        throw new UpstreamError(502, redact(failure, this.apiKey));
      }
      const parsed = chunk.safeParse(value);
      if (!parsed.success) continue;
      const { choices } = parsed.data;
      finished ||= choices.some((choice) => !!choice.finish_reason);
      yield {
        choices,
        usage: usageOf(parsed.data.usage ?? parsed.data.x_groq?.usage),
        length: choices.reduce<number>(
          (sum, choice) => sum + generated(choice.delta),
          0,
        ),
      };
    }
    if (!finished) {
      throw new UpstreamError(502, 'The answer ended before it was finished');
    }
  }

  private send(call: ChatCall, stream: boolean) {
    const { request, generation } = call;
    // OpenAI itself has retired max_tokens; the others still expect it.
    const limit =
      this.type === 'openai' ? 'max_completion_tokens' : 'max_tokens';
    return send({
      url: `${this.baseUrl}/chat/completions`,
      headers: { authorization: `Bearer ${this.apiKey}` },
      secret: this.apiKey,
      timeoutMs: call.timeoutMs,
      retries: call.retries,
      signal: call.signal,
      body: {
        model: call.model.name,
        messages: request.messages,
        stream,
        // Mistral reports usage unasked, and refuses the request for it.
        stream_options:
          stream && this.type !== 'mistral'
            ? { include_usage: true }
            : undefined,
        [limit]: generation.maxTokens,
        temperature: generation.temperature,
        top_p: generation.topP,
        // Zero is the default, and some models refuse the field altogether.
        frequency_penalty: generation.frequencyPenalty || undefined,
        presence_penalty: generation.presencePenalty || undefined,
        stop: generation.stop,
        seed: generation.seed,
        response_format: request.response_format ?? undefined,
        tools: request.tools ?? undefined,
        tool_choice: request.tool_choice,
        parallel_tool_calls: request.parallel_tool_calls ?? undefined,
        reasoning_effort: request.reasoning_effort ?? undefined,
      },
    });
  }
}

const usageOf = (found: z.infer<typeof usage>): Usage | undefined =>
  found
    ? {
        inputTokens: found.prompt_tokens,
        outputTokens: found.completion_tokens,
      }
    : undefined;

function generated(message: unknown) {
  const { content, reasoning, reasoning_content, tool_calls } = (message ??
    {}) as Record<string, unknown>;
  return [content, reasoning, reasoning_content].reduce<number>(
    (sum, text) => sum + (typeof text === 'string' ? text.length : 0),
    tool_calls ? JSON.stringify(tool_calls).length : 0,
  );
}
