import { useCallback, useState } from "react";

const PREFIX = "chroma-threads:";

function read<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/** useState mirrored to localStorage; stored values are validated on read. */
export function usePersistentState<T>(
  key: string,
  fallback: T,
  isValid: (value: unknown) => value is T,
): [T, (update: T | ((previous: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => read(key, fallback, isValid));
  const set = useCallback(
    (update: T | ((previous: T) => T)) => {
      setValue((previous) => {
        const next =
          typeof update === "function" ? (update as (previous: T) => T)(previous) : update;
        try {
          window.localStorage.setItem(PREFIX + key, JSON.stringify(next));
        } catch {
          // Storage full or disabled: keep the in-memory value.
        }
        return next;
      });
    },
    [key],
  );
  return [value, set];
}

export const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

export const isHueMap = (value: unknown): value is Record<string, number> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((hue) => typeof hue === "number" && hue >= 0 && hue < 360);

export const isMode = (value: unknown): value is "time" | "project" =>
  value === "time" || value === "project";
