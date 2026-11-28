import type { BucketId, Lang } from "./time";

const STRINGS = {
  es: {
    buckets: {
      input: "Te necesitan",
      pinned: "Fijados",
      now: "En marcha",
      hour: "Última hora",
      today: "Hoy",
      yesterday: "Ayer",
      week: "Esta semana",
      month: "Este mes",
      older: "Más antiguos",
    } satisfies Record<BucketId, string>,
    search: "Buscar hilos…",
    byTime: "Tiempo",
    byProject: "Proyecto",
    personal: "Personal",
    loading: "Cargando hilos…",
    error: "No se pudieron cargar los hilos.",
    empty: "No hay hilos que coincidan.",
    clearFilters: "Quitar filtros",
    subthreads: (count: number) => `${count} subhilo${count === 1 ? "" : "s"}`,
    recolor: "Clic: cambiar color · Alt+clic: color automático",
    filter: (name: string) => `Mostrar solo ${name}`,
    menu: "Acciones del hilo",
    lastActivity: "Última actividad",
    created: "Creado",
    needsYou: "Te necesita",
    needsYouCount: (count: number) => `${count} te necesita${count === 1 ? "" : "n"}`,
    unreadCount: (count: number) => `${count} sin leer`,
    showOnly: "Mostrar solo estos",
  },
  en: {
    buckets: {
      input: "Needs you",
      pinned: "Pinned",
      now: "Running",
      hour: "Last hour",
      today: "Today",
      yesterday: "Yesterday",
      week: "This week",
      month: "This month",
      older: "Older",
    } satisfies Record<BucketId, string>,
    search: "Search threads…",
    byTime: "Time",
    byProject: "Project",
    personal: "Personal",
    loading: "Loading threads…",
    error: "Couldn't load threads.",
    empty: "No matching threads.",
    clearFilters: "Clear filters",
    subthreads: (count: number) => `${count} sub-thread${count === 1 ? "" : "s"}`,
    recolor: "Click: change colour · Alt+click: automatic colour",
    filter: (name: string) => `Show only ${name}`,
    menu: "Thread actions",
    lastActivity: "Last activity",
    created: "Created",
    needsYou: "Needs you",
    needsYouCount: (count: number) => `${count} need${count === 1 ? "s" : ""} you`,
    unreadCount: (count: number) => `${count} unread`,
    showOnly: "Show only these",
  },
};

export type Strings = (typeof STRINGS)["es"];

export function strings(lang: Lang): Strings {
  return STRINGS[lang];
}
