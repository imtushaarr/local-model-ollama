import type { Model } from '../database/entities/model.entity.js';
import type { Provider } from '../database/entities/provider.entity.js';

/** Seen in the latest sync. Missing models are kept for their history. */
export const isInstalled = (model: Model, provider: Provider) =>
  model.lastSeenAt !== null &&
  model.lastSeenAt.getTime() === provider.lastSyncedAt?.getTime();
