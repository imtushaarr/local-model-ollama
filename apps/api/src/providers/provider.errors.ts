/** A provider could not be reached or gave an unusable answer. */
export class ProviderUnavailableError extends Error {}

/** The provider refused the API key. */
export class ProviderKeyRejectedError extends ProviderUnavailableError {}

export interface DiscoveredModel {
  name: string;
  sizeBytes: number | null;
  capabilities: string[];
  contextLength: number | null;
}
