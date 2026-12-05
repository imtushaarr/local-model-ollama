/** Single requests can cost fractions of a cent, so small amounts keep two digits. */
export function money(value: string | number) {
  const amount = Number(value);
  // Whole cents are written as usual; only finer amounts need more places.
  const small = amount > 0 && amount < 0.1 && Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-9;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    ...(small ? { minimumSignificantDigits: 2, maximumSignificantDigits: 2 } : {}),
  }).format(amount);
}

export const count = (value: string | number) => Number(value).toLocaleString("en-US");

export const compact = (value: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);

export const duration = (milliseconds: number | null) =>
  milliseconds === null
    ? "—"
    : milliseconds < 1000
      ? `${milliseconds} ms`
      : `${(milliseconds / 1000).toFixed(1)} s`;

/** "2026-12-04" as "4 Dec", without moving it into the browser's time zone. */
export const shortDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Every recorded digit, so that the lines of a bill visibly add up to its total. */
export const exactMoney = (value: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
    // A string is formatted exactly, without passing through a float.
  }).format(value as Intl.StringNumericLiteral);

export const longDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
