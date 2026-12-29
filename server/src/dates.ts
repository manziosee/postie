/** Calendar dates are plain YYYY-MM-DD strings. All arithmetic is done here, never by the model. */
const DAY = 86_400_000;

const parse = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export const isDate = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(parse(value)) &&
  new Date(parse(value)).toISOString().startsWith(value);

export const addDays = (iso: string, days: number) => new Date(parse(iso) + days * DAY).toISOString().slice(0, 10);

/** Days from a to b. Positive when b is later. */
export const daysBetween = (a: string, b: string) => Math.round((parse(b) - parse(a)) / DAY);

export const realToday = (now = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export const clockTime = (now = new Date()) => `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

export const dayAndMonth = (iso: string) => new Date(parse(iso)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

export const longDate = (iso: string) =>
  new Date(parse(iso)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The model sometimes writes 2027-01-15 in a sentence. Readers get "15 January 2027". */
export const inWords = (text: string) => text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => (isDate(d) ? longDate(d) : d));
