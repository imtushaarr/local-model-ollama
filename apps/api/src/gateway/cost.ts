// Money is counted in units of 1e-8 dollars, the precision it is stored with,
// using whole numbers so that nothing is lost to rounding.
const SCALE = 100_000_000n;
const PER_MILLION = 1_000_000n;

export interface Prices {
  input: bigint;
  output: bigint;
}

export function toUnits(dollars: string) {
  const [whole, fraction = ''] = dollars.split('.');
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(8, '0').slice(0, 8));
}

export const toDollars = (units: bigint) =>
  `${units / SCALE}.${String(units % SCALE).padStart(8, '0')}`;

/** Rounded up: a priced request is never free. */
export function costOf(
  prices: Prices,
  inputTokens: number,
  outputTokens: number,
) {
  const total =
    prices.input * BigInt(inputTokens) + prices.output * BigInt(outputTokens);
  return (total + PER_MILLION - 1n) / PER_MILLION;
}

/** How many output tokens the money buys; undefined if output is free. */
export function affordableOutput(prices: Prices, units: bigint) {
  if (prices.output === 0n) return undefined;
  return Number((units * PER_MILLION) / prices.output);
}

const IMAGE_TOKENS = 1000;

/** A rough count, about four characters to a token, where none is reported. */
export const estimateTokens = (characters: number) => Math.ceil(characters / 4);

export function estimateInputTokens(
  messages: object[],
  tools?: object[] | null,
) {
  let images = 0;
  const text = JSON.stringify(
    [messages, tools ?? []],
    (key, value: unknown) => {
      if (key !== 'image_url') return value;
      images += 1;
      return undefined;
    },
  );
  return estimateTokens(text.length) + images * IMAGE_TOKENS;
}
