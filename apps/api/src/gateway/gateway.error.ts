/** A refusal or failure, reported to the caller in OpenAI's error shape. */
export class GatewayError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }

  body() {
    return {
      error: { message: this.message, type: this.code, code: this.code },
    };
  }
}

/** The provider did not deliver an answer. */
export class UpstreamError extends GatewayError {
  constructor(
    status: number,
    message: string,
    /** Whether asking again might work. */
    readonly retryable = false,
    readonly kind: 'error' | 'timeout' = 'error',
  ) {
    super(status, kind === 'timeout' ? 'timeout' : 'upstream_error', message);
  }
}
