export interface KeySettings {
  temperature?: number;
  /** A ceiling: a request may ask for less, never more. */
  max_tokens?: number;
  top_p?: number;
  top_k?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop_sequences?: string[];
  seed?: number | null;
  timeout_ms?: number;
  retry_attempts?: number;
  streaming?: boolean;
}
