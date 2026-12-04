import { costOf, toDollars, toUnits } from '../gateway/cost.js';
import type { Prices } from '../gateway/cost.js';

/** A switch is only worth suggesting if it saves at least this share. */
export const WORTHWHILE = 0.1;
/** Average reply length at which a thinking model is worth a look. */
export const LONG_REPLY_TOKENS = 300;

export interface AdvisedModel {
  id: string;
  name: string;
  providerName: string;
  enabled: boolean;
  installed: boolean;
  capabilities: string[];
  contextLength: number | null;
  sizeBytes: string | null;
  inputPricePerMillionUsd: string;
  outputPricePerMillionUsd: string;
}

export interface AdvisedKey {
  id: string;
  seriesId: string;
  name: string;
  customer: { name: string };
  revokedAt: Date | null;
  models: {
    modelId: string;
    inputPricePerMillionUsd: string | null;
    outputPricePerMillionUsd: string | null;
  }[];
}

/** Successful requests of one key on one model. */
export interface ModelUse {
  seriesId: string;
  modelId: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  largestInput: number;
  milliseconds: number;
}

/** What a key charges for a model: its own price, else the model's. */
function pricesFor(model: AdvisedModel, key?: AdvisedKey): Prices {
  const own = key?.models.find((entry) => entry.modelId === model.id);
  return {
    input: toUnits(
      own?.inputPricePerMillionUsd ?? model.inputPricePerMillionUsd,
    ),
    output: toUnits(
      own?.outputPricePerMillionUsd ?? model.outputPricePerMillionUsd,
    ),
  };
}

const priced = ({ input, output }: Prices) => input > 0n || output > 0n;

/** Abilities an application may be relying on. Requests do not record which. */
const ABILITIES = ['tools', 'vision'];

/** An empty list means the provider did not say. */
const missingFrom = (current: AdvisedModel, other: AdvisedModel) =>
  other.capabilities.length
    ? ABILITIES.filter(
        (ability) =>
          current.capabilities.includes(ability) &&
          !other.capabilities.includes(ability),
      )
    : [];

const canReplace = (other: AdvisedModel, use: ModelUse) =>
  other.enabled &&
  other.installed &&
  other.id !== use.modelId &&
  // Embedding models cannot chat.
  (!other.capabilities.length || other.capabilities.includes('completion')) &&
  (other.contextLength === null || other.contextLength >= use.largestInput);

/** The cheapest model that does everything the current one does, else the cheapest. */
function switchFor(
  use: ModelUse,
  current: AdvisedModel,
  key: AdvisedKey,
  models: AdvisedModel[],
) {
  const cost = costOf(
    pricesFor(current, key),
    use.inputTokens,
    use.outputTokens,
  );
  const cheaper = models
    .filter((other) => canReplace(other, use))
    .map((other) => ({ other, prices: pricesFor(other, key) }))
    // No price means unknown, not free.
    .filter(({ prices }) => priced(prices))
    .map(({ other, prices }) => ({
      other,
      cost: costOf(prices, use.inputTokens, use.outputTokens),
      missing: missingFrom(current, other),
    }))
    .filter((option) => Number(cost - option.cost) >= Number(cost) * WORTHWHILE)
    .sort((a, b) => Number(a.cost - b.cost));
  const best = cheaper.find((option) => !option.missing.length) ?? cheaper[0];
  if (!best || cost === 0n) return null;

  const saving = cost - best.cost;
  const describe = (model: AdvisedModel) => ({
    name: model.name,
    providerName: model.providerName,
  });
  return {
    id: `${key.seriesId}:${current.id}`,
    keyName: key.name,
    customerName: key.customer.name,
    current: { ...describe(current), costUsd: toDollars(cost) },
    suggested: { ...describe(best.other), costUsd: toDollars(best.cost) },
    savingUsd: toDollars(saving),
    savingPercent: Math.round((Number(saving) / Number(cost)) * 100),
    requests: use.requests,
    missing: best.missing,
    capabilitiesUnknown: best.other.capabilities.length === 0,
    allowedOnKey: key.models.some((entry) => entry.modelId === best.other.id),
  };
}

export function advise(
  models: AdvisedModel[],
  keys: AdvisedKey[],
  usage: ModelUse[],
) {
  // A revoked key has nothing left to change.
  const live = new Map(
    keys.filter((key) => !key.revokedAt).map((key) => [key.seriesId, key]),
  );
  const byId = new Map(models.map((model) => [model.id, model]));
  const current = usage.flatMap((use) => {
    const key = live.get(use.seriesId);
    const model = byId.get(use.modelId);
    return key && model ? [{ use, key, model }] : [];
  });

  const switches = current
    .map(({ use, key, model }) => switchFor(use, model, key, models))
    .filter((found) => found !== null)
    .sort((a, b) => Number(toUnits(b.savingUsd) - toUnits(a.savingUsd)));

  const thinking = current
    .filter(
      ({ use, model }) =>
        model.capabilities.includes('thinking') &&
        use.outputTokens / use.requests >= LONG_REPLY_TOKENS,
    )
    .map(({ use, key, model }) => ({
      id: `${key.seriesId}:${model.id}`,
      keyName: key.name,
      customerName: key.customer.name,
      model: model.name,
      averageOutputTokens: Math.round(use.outputTokens / use.requests),
    }));

  const compared = models
    .filter((model) => model.enabled)
    .map((model) => {
      const used = usage.filter((use) => use.modelId === model.id);
      const total = (read: (use: ModelUse) => number) =>
        used.reduce((sum, use) => sum + read(use), 0);
      const requests = total((use) => use.requests);
      const output = total((use) => use.outputTokens);
      const milliseconds = total((use) => use.milliseconds);
      return {
        id: model.id,
        name: model.name,
        providerName: model.providerName,
        capabilities: model.capabilities,
        sizeBytes: model.sizeBytes,
        inputPricePerMillionUsd: model.inputPricePerMillionUsd,
        outputPricePerMillionUsd: model.outputPricePerMillionUsd,
        priced: priced(pricesFor(model)),
        requests,
        averageOutputTokens: requests ? Math.round(output / requests) : null,
        // Includes waiting and loading, so it is what a caller experiences.
        outputTokensPerSecond: milliseconds
          ? Math.round((output / milliseconds) * 10_000) / 10
          : null,
      };
    });

  return {
    switches,
    potentialSavingUsd: toDollars(
      switches.reduce((sum, found) => sum + toUnits(found.savingUsd), 0n),
    ),
    thinking,
    unpriced: compared
      .filter((model) => !model.priced)
      .map(({ id, name, providerName }) => ({ id, name, providerName })),
    models: compared,
    requests: current.reduce((sum, { use }) => sum + use.requests, 0),
  };
}
