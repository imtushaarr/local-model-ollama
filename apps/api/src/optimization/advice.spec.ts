import { advise } from './advice.js';
import type { AdvisedKey, AdvisedModel, ModelUse } from './advice.js';

const model = (
  name: string,
  price: string,
  changes: Partial<AdvisedModel> = {},
): AdvisedModel => ({
  id: name,
  name,
  providerName: 'Local',
  enabled: true,
  installed: true,
  capabilities: ['completion'],
  contextLength: 8000,
  sizeBytes: null,
  inputPricePerMillionUsd: price,
  outputPricePerMillionUsd: price,
  ...changes,
});

const key = (changes: Partial<AdvisedKey> = {}): AdvisedKey => ({
  id: 'k',
  seriesId: 's',
  name: 'Production',
  customer: { name: 'Acme' },
  revokedAt: null,
  models: [],
  ...changes,
});

const use: ModelUse = {
  seriesId: 's',
  modelId: 'big',
  requests: 10,
  inputTokens: 500_000,
  outputTokens: 500_000,
  largestInput: 1000,
  milliseconds: 10_000,
};

const suggested = (models: AdvisedModel[], k = key()) =>
  advise(models, [k], [use]).switches.map((found) => found.suggested.name);

describe('advise', () => {
  it('works out the saving for the same tokens', () => {
    const { switches, potentialSavingUsd } = advise(
      [model('big', '10'), model('small', '2')],
      [key()],
      [use],
    );
    expect(switches[0]).toMatchObject({
      current: { costUsd: '10.00000000' },
      suggested: { name: 'small', costUsd: '2.00000000' },
      savingUsd: '8.00000000',
      savingPercent: 80,
      allowedOnKey: false,
    });
    expect(potentialSavingUsd).toBe('8.00000000');
  });

  it('never treats a missing price as free', () => {
    const found = advise(
      [model('big', '10'), model('unpriced', '0')],
      [key()],
      [use],
    );
    expect(found.switches).toEqual([]);
    expect(found.unpriced.map((m) => m.name)).toEqual(['unpriced']);
  });

  it('ignores a trifling saving', () => {
    expect(suggested([model('big', '10'), model('close', '9.5')])).toEqual([]);
  });

  it('prefers a model that keeps every ability, and says what is lost', () => {
    const big = model('big', '10', { capabilities: ['completion', 'tools'] });
    const plain = model('plain', '1');
    const able = model('able', '5', { capabilities: ['completion', 'tools'] });
    expect(suggested([big, plain, able])).toEqual(['able']);
    const only = advise([big, plain], [key()], [use]).switches[0];
    expect(only.missing).toEqual(['tools']);
  });

  it('skips models that could not take over', () => {
    expect(
      suggested([
        model('big', '10'),
        model('off', '1', { enabled: false }),
        model('gone', '1', { installed: false }),
        model('embed', '1', { capabilities: ['embedding'] }),
        model('tiny', '1', { contextLength: 500 }),
      ]),
    ).toEqual([]);
  });

  it("uses the key's own prices", () => {
    const own = key({
      models: [
        {
          modelId: 'small',
          inputPricePerMillionUsd: '20',
          outputPricePerMillionUsd: '20',
        },
      ],
    });
    expect(suggested([model('big', '10'), model('small', '2')], own)).toEqual(
      [],
    );
  });

  it('leaves revoked keys alone', () => {
    expect(
      suggested(
        [model('big', '10'), model('small', '1')],
        key({ revokedAt: new Date() }),
      ),
    ).toEqual([]);
  });

  it('points out long replies from thinking models', () => {
    const thinker = model('big', '0', {
      capabilities: ['completion', 'thinking'],
    });
    expect(advise([thinker], [key()], [use]).thinking).toEqual([
      expect.objectContaining({ averageOutputTokens: 50_000 }),
    ]);
  });
});
