// Recency buckets and short age labels for thread rows.

export type BucketId = "input" | "pinned" | "now" | "hour" | "today" | "yesterday" | "week" | "month" | "older";

export const BUCKET_ORDER: readonly BucketId[] = [
  "input",
  "pinned",
  "now",
  "hour",
  "today",
  "yesterday",
  "week",
  "month",
  "older",
];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function startOfDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** The recency bucket of a thread last active at `time` (not pinned, not busy). */
export function recencyBucket(time: number, now: number): Exclude<BucketId, "input" | "pinned" | "now"> {
  if (now - time < HOUR) return "hour";
  const today = startOfDay(now);
  if (time >= today) return "today";
  if (time >= today - DAY) return "yesterday";
  if (time >= today - 6 * DAY) return "week";
  if (time >= today - 29 * DAY) return "month";
  return "older";
}

export type Lang = "es" | "en";

export function detectLang(): Lang {
  const language = typeof navigator === "undefined" ? "en" : navigator.language;
  return language.toLowerCase().startsWith("es") ? "es" : "en";
}

/** "ahora", "12 min", "3 h", "2 d", "5 sem", "4 mes" — compact on purpose. */
export function ageLabel(time: number, now: number, lang: Lang): string {
  const minutes = Math.max(0, Math.floor((now - time) / 60000));
  if (minutes < 1) return lang === "es" ? "ahora" : "now";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days} d`;
  const weeks = Math.floor(days / 7);
  if (days < 60) return lang === "es" ? `${weeks} sem` : `${weeks} w`;
  const months = Math.floor(days / 30);
  return lang === "es" ? `${months} mes` : `${months} mo`;
}

export function fullDate(time: number, lang: Lang): string {
  return new Date(time).toLocaleString(lang === "es" ? "es-ES" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
