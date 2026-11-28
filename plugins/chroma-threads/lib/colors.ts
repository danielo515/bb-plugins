// Automatic colours for projects and project-less (personal) threads.
//
// Every project gets a hue from a hash of its id, nudged away from hues that
// other projects already took so neighbours stay distinguishable. Personal
// threads have no project to colour by, so each family (a root thread and its
// sub-threads) is coloured by the keyword its root title shares with other
// personal titles ("ZigBee"), so related personal threads share a colour.

export type ColorSource = "project" | "family" | "topic";

export interface ThreadColor {
  hue: number;
  key: string;
  label: string;
  source: ColorSource;
}

const MIN_HUE_GAP = 22;

export function hashString(value: string): number {
  // FNV-1a, 32 bit.
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function hueDistance(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}

/**
 * Hues for `ids`, stable for a given id set: ids are visited in sorted order
 * and each takes its hashed hue, stepped by the golden angle until it is at
 * least MIN_HUE_GAP from every hue already taken (gives up after 16 steps).
 */
export function assignHues(ids: readonly string[]): Map<string, number> {
  const result = new Map<string, number>();
  const taken: number[] = [];
  for (const id of [...ids].sort()) {
    let hue = hashString(id) % 360;
    for (let step = 0; step < 16; step += 1) {
      if (taken.every((other) => hueDistance(other, hue) >= MIN_HUE_GAP)) break;
      hue = (hue + 137.508) % 360;
    }
    hue = Math.round(hue);
    taken.push(hue);
    result.set(id, hue);
  }
  return result;
}

const STOPWORDS = new Set(
  (
    "a al and an the of on or in is to for from with by at as into via sobre " +
    "con de del el en la las los lo mi mis my un una unos unas y o u para por " +
    "que como desde entre sin tras new nuevo nueva nuevos nuevas"
  ).split(" "),
);

// Generic task words that say what was done, not what it was about.
const GENERIC = new Set(
  (
    "add fix fixes fixing update implement implementation create debug debugging " +
    "check review make use improve improvement refactor support issue issues bug " +
    "bugs error errors problem problems test tests setup config configure " +
    "depuracion diagnostico revision mejora mejoras error errores problema " +
    "problemas fallo fallos prueba pruebas configuracion ajuste ajustes cambio " +
    "cambios plan analisis investigacion opinion opiniones consulta duda dudas " +
    "reclamacion"
  ).split(" "),
);

/** Rough Spanish/English singular: luces→luz, sensores→sensor, alertas→alerta. */
function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ces")) return `${word.slice(0, -3)}z`;
  if (word.length > 4 && /[rnlds]es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export interface Keyword {
  word: string;
  /** Written with a capital after the first word ("ZigBee", "Home"): likely a name. */
  proper: boolean;
}

/** Lowercase, accent-free, singular keywords of a title, in title order. */
export function titleKeywords(title: string): Keyword[] {
  const raw = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const result: Keyword[] = [];
  raw.forEach((original, index) => {
    const word = original.toLowerCase();
    if (word.length < 3 || /^\d+$/.test(word) || STOPWORDS.has(word)) return;
    // Spanish infinitives ("depurar", "subir") describe the task, not the topic.
    if (word.length >= 5 && /(ar|er|ir)$/.test(word)) return;
    const stem = singular(word);
    if (GENERIC.has(word) || GENERIC.has(stem)) return;
    const proper = index > 0 && /[A-Z]/.test(original);
    const existing = result.find((keyword) => keyword.word === stem);
    if (existing !== undefined) existing.proper ||= proper;
    else result.push({ word: stem, proper });
  });
  return result;
}

/**
 * The topic of each title: its keyword shared by the most other titles (so
 * "ZigBee sensors" and "Shelly and ZigBee" both get "zigbee"). Names written
 * with a capital win ties, then the earlier word. `shared` is false when no
 * other title has the keyword.
 */
export function pickTopics(
  titles: ReadonlyMap<string, string>,
): Map<string, { topic: string; shared: boolean } | null> {
  const keywords = new Map<string, Keyword[]>();
  const frequency = new Map<string, number>();
  for (const [id, title] of titles) {
    const words = titleKeywords(title);
    keywords.set(id, words);
    for (const { word } of words) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  // A keyword in most titles (e.g. "home" everywhere) does not separate them.
  const ceiling = Math.max(2, Math.ceil(titles.size * 0.4));
  const result = new Map<string, { topic: string; shared: boolean } | null>();
  for (const [id, words] of keywords) {
    let best: string | null = null;
    let bestScore = 1.5;
    for (const { word, proper } of words) {
      const count = frequency.get(word) ?? 0;
      if (count < 2 || count > ceiling) continue;
      const score = count + (proper ? 0.5 : 0);
      if (score > bestScore) {
        best = word;
        bestScore = score;
      }
    }
    if (best !== null) result.set(id, { topic: best, shared: true });
    else if (words[0] !== undefined) result.set(id, { topic: words[0].word, shared: false });
    else result.set(id, null);
  }
  return result;
}

export function capitalize(word: string): string {
  return word.length === 0 ? word : word[0]!.toUpperCase() + word.slice(1);
}

/** CSS colour for a hue; the same lightness reads on light and dark themes. */
export function hueColor(hue: number, alpha = 1): string {
  return alpha === 1
    ? `oklch(0.68 0.15 ${hue})`
    : `oklch(0.68 0.15 ${hue} / ${alpha})`;
}
