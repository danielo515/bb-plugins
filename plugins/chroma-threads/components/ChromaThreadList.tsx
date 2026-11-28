import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import {
  experimental_ThreadActionsContextMenu as ThreadActionsContextMenu,
  experimental_ThreadActionsMenu as ThreadActionsMenu,
  experimental_ThreadStatusGlyph as ThreadStatusGlyph,
  experimental_resolveThreadStatus as resolveThreadStatus,
  experimental_useSidebarThreadSplit as useSidebarThreadSplit,
  experimental_useSidebarThreads as useSidebarThreads,
  useSidebarThreadDraft,
  useSidebarThreadRowStatus,
  type PluginSidebarThread,
  type PluginThreadActionTarget,
  type PluginThreadListProps,
} from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { hueColor, type ThreadColor } from "@/lib/colors";
import {
  buildModel,
  flattenDescendants,
  type AttentionFilter,
  type Family,
  type Group,
  type LegendEntry,
  type ThreadNode,
} from "@/lib/model";
import { strings, type Strings } from "@/lib/strings";
import { ageLabel, detectLang, fullDate, type Lang } from "@/lib/time";
import { isHueMap, isMode, isStringArray, usePersistentState } from "@/hooks/usePersistentState";

// bb's own "needs you" colour; themes without it fall back to primary.
const ATTENTION = "var(--attention,var(--primary))";
const ATTENTION_FG = "var(--attention-foreground,var(--primary-foreground))";
const ATTENTION_SURFACE = `color-mix(in oklab, ${ATTENTION} 14%, transparent)`;

const PERSONAL_GRADIENT =
  "linear-gradient(135deg, oklch(0.7 0.14 20), oklch(0.7 0.14 140), oklch(0.7 0.14 260))";

/** Re-renders every 30 s so age labels and buckets stay current. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function ChromaThreadList(props: PluginThreadListProps) {
  const lang = useMemo(detectLang, []);
  const t = strings(lang);
  const { status, threads, projects } = useSidebarThreads();
  const now = useNow();

  const [mode, setMode] = usePersistentState("mode", "time" as "time" | "project", isMode);
  const [selectedKeys, setSelectedKeys] = usePersistentState<string[]>("selected", [], isStringArray);
  const [collapsedGroups, setCollapsedGroups] = usePersistentState<string[]>(
    "collapsed-groups",
    ["older"],
    isStringArray,
  );
  const [expandedFamilies, setExpandedFamilies] = usePersistentState<string[]>(
    "expanded-families",
    [],
    isStringArray,
  );
  const [hueOverrides, setHueOverrides] = usePersistentState<Record<string, number>>(
    "hues",
    {},
    isHueMap,
  );
  const [query, setQuery] = useState("");
  const [attention, setAttention] = useState<AttentionFilter>(null);

  const model = useMemo(
    () =>
      buildModel({
        threads,
        projects,
        hueOverrides,
        mode,
        query,
        selectedKeys,
        attention,
        now,
        personalLabel: t.personal,
        bucketLabels: t.buckets,
      }),
    [threads, projects, hueOverrides, mode, query, selectedKeys, attention, now, t],
  );

  const toggleIn = useCallback(
    (setter: (update: (previous: string[]) => string[]) => void, key: string) =>
      setter((previous) =>
        previous.includes(key) ? previous.filter((item) => item !== key) : [...previous, key],
      ),
    [],
  );

  const recolor = useCallback(
    (entry: LegendEntry, reset: boolean) => {
      setHueOverrides((previous) => {
        const next = { ...previous };
        if (reset) delete next[entry.key];
        else next[entry.key] = Math.round((entry.hue + 41) % 360);
        return next;
      });
    },
    [setHueOverrides],
  );

  const expanded = useMemo(() => new Set(expandedFamilies), [expandedFamilies]);
  const toggleFamily = useCallback(
    (id: string) => toggleIn(setExpandedFamilies, id),
    [setExpandedFamilies, toggleIn],
  );

  const searching = query.trim() !== "";
  const filtering = selectedKeys.length > 0 || searching || attention !== null;

  return (
    <div className="flex min-h-full w-full min-w-0 flex-col gap-1 overflow-x-hidden pb-4 text-sm" data-chroma-threads="">
      <div className="sticky top-0 z-10 flex flex-col gap-2 bg-sidebar/95 px-2 pb-2 pt-1 backdrop-blur supports-[backdrop-filter]:bg-sidebar/80">
        <div className="flex items-center gap-1.5">
          <label className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border bg-background/60 px-2 focus-within:ring-1 focus-within:ring-ring">
            <Icon name="Search" className="size-3.5 shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setQuery("");
              }}
              placeholder={t.search}
              aria-label={t.search}
              className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            />
            {searching ? (
              <button
                type="button"
                aria-label={t.clearFilters}
                onClick={() => setQuery("")}
                className="text-muted-foreground hover:text-foreground"
              >
                <Icon name="X" className="size-3.5" />
              </button>
            ) : null}
          </label>
          <div
            role="radiogroup"
            className="flex h-7 shrink-0 items-center rounded-md border border-border p-0.5 text-[11px]"
          >
            {(["time", "project"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  "h-full rounded px-1.5 transition-colors",
                  mode === value
                    ? "bg-accent font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {value === "time" ? t.byTime : t.byProject}
              </button>
            ))}
          </div>
        </div>
        <Legend
          entries={model.legend}
          selected={selectedKeys}
          t={t}
          onToggle={(key) => toggleIn(setSelectedKeys, key)}
          onRecolor={recolor}
        />
        <AttentionBar
          inputCount={model.inputCount}
          unreadCount={model.unreadCount}
          active={attention}
          onToggle={(value) => setAttention((previous) => (previous === value ? null : value))}
          t={t}
        />
        {filtering ? (
          <div className="flex items-center justify-between px-0.5 text-[11px] text-muted-foreground">
            <span>
              {model.shown} / {model.total}
            </span>
            <button
              type="button"
              className="hover:text-foreground"
              onClick={() => {
                setSelectedKeys([]);
                setQuery("");
                setAttention(null);
              }}
            >
              {t.clearFilters}
            </button>
          </div>
        ) : null}
      </div>

      {status === "loading" && threads.length === 0 ? (
        <p className="px-3 py-2 text-xs text-muted-foreground">{t.loading}</p>
      ) : status === "error" && threads.length === 0 ? (
        <p className="px-3 py-2 text-xs text-destructive">{t.error}</p>
      ) : model.groups.length === 0 ? (
        <p className="px-3 py-2 text-xs text-muted-foreground">{t.empty}</p>
      ) : (
        model.groups.map((group) => (
          <GroupSection
            key={group.id}
            group={group}
            mode={mode}
            collapsed={!searching && collapsedGroups.includes(group.id)}
            onToggle={() => toggleIn(setCollapsedGroups, group.id)}
            expanded={expanded}
            forceExpand={searching}
            onToggleFamily={toggleFamily}
            listProps={props}
            now={now}
            lang={lang}
            t={t}
          />
        ))
      )}
    </div>
  );
}

/** "2 need you · 4 unread": always visible, each one filters the list. */
function AttentionBar({
  inputCount,
  unreadCount,
  active,
  onToggle,
  t,
}: {
  inputCount: number;
  unreadCount: number;
  active: AttentionFilter;
  onToggle(value: "input" | "unread"): void;
  t: Strings;
}) {
  if (inputCount === 0 && unreadCount === 0 && active === null) return null;
  const pill = "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium transition-colors";
  return (
    <div className="flex flex-wrap gap-1">
      {inputCount > 0 || active === "input" ? (
        <button
          type="button"
          aria-pressed={active === "input"}
          title={t.showOnly}
          onClick={() => onToggle("input")}
          className={cn(
            pill,
            active === "input" ? "font-semibold" : "text-foreground hover:brightness-110",
          )}
          style={{
            borderColor: ATTENTION,
            background: active === "input" ? ATTENTION : ATTENTION_SURFACE,
            color: active === "input" ? ATTENTION_FG : undefined,
          }}
        >
          <AttentionDot kind="input" inverted={active === "input"} />
          {t.needsYouCount(inputCount)}
        </button>
      ) : null}
      {unreadCount > 0 || active === "unread" ? (
        <button
          type="button"
          aria-pressed={active === "unread"}
          title={t.showOnly}
          onClick={() => onToggle("unread")}
          className={cn(
            pill,
            active === "unread"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border text-foreground hover:bg-accent",
          )}
        >
          <AttentionDot kind="unread" inverted={active === "unread"} />
          {t.unreadCount(unreadCount)}
        </button>
      ) : null}
    </div>
  );
}

/** The left-column marker: a pulsing ring for "needs you", a solid dot for unread. */
function AttentionDot({ kind, inverted = false }: { kind: "input" | "unread"; inverted?: boolean }) {
  if (kind === "unread") {
    return (
      <span
        aria-hidden
        className={cn("size-2 shrink-0 rounded-full", inverted ? "bg-primary-foreground" : "bg-primary")}
      />
    );
  }
  const fill = { background: inverted ? ATTENTION_FG : ATTENTION };
  return (
    <span aria-hidden className="relative flex size-2.5 shrink-0">
      <span className="absolute inset-0 animate-ping rounded-full opacity-70" style={fill} />
      <span className="relative size-2.5 rounded-full" style={fill} />
    </span>
  );
}

function Legend({
  entries,
  selected,
  t,
  onToggle,
  onRecolor,
}: {
  entries: readonly LegendEntry[];
  selected: readonly string[];
  t: Strings;
  onToggle(key: string): void;
  onRecolor(entry: LegendEntry, reset: boolean): void;
}) {
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map((entry) => {
        const isSelected = selected.includes(entry.key);
        const dimmed = selected.length > 0 && !isSelected;
        const color = hueColor(entry.hue);
        return (
          <span
            key={entry.key}
            className={cn(
              "inline-flex h-6 max-w-full items-center gap-1 rounded-full border pl-1 pr-2 text-[11px] transition-opacity",
              dimmed && "opacity-45",
            )}
            style={{
              borderColor: entry.dashed ? undefined : hueColor(entry.hue, isSelected ? 0.9 : 0.35),
              background: isSelected && !entry.dashed ? hueColor(entry.hue, 0.16) : undefined,
            }}
          >
            <button
              type="button"
              title={entry.dashed ? undefined : t.recolor}
              disabled={entry.dashed}
              aria-label={entry.dashed ? undefined : `${t.recolor}: ${entry.label}`}
              onClick={(event) => onRecolor(entry, event.altKey)}
              className="size-3.5 shrink-0 rounded-full ring-1 ring-black/10 enabled:hover:scale-110"
              style={{ background: entry.dashed ? PERSONAL_GRADIENT : color }}
            />
            <button
              type="button"
              aria-pressed={isSelected}
              title={t.filter(entry.label)}
              onClick={() => onToggle(entry.key)}
              className="flex min-w-0 items-center gap-1"
            >
              <span className="truncate">{entry.label}</span>
              <span className="tabular-nums text-muted-foreground">{entry.count}</span>
            </button>
          </span>
        );
      })}
    </div>
  );
}

function GroupSection({
  group,
  mode,
  collapsed,
  onToggle,
  expanded,
  forceExpand,
  onToggleFamily,
  listProps,
  now,
  lang,
  t,
}: {
  group: Group;
  mode: "time" | "project";
  collapsed: boolean;
  onToggle(): void;
  expanded: ReadonlySet<string>;
  forceExpand: boolean;
  onToggleFamily(id: string): void;
  listProps: PluginThreadListProps;
  now: number;
  lang: Lang;
  t: Strings;
}) {
  const count = group.families.reduce(
    (sum, family) => sum + 1 + flattenDescendants(family.root).length,
    0,
  );
  return (
    <section className="flex flex-col">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!collapsed}
        className="group/header flex items-center gap-1.5 px-2 pb-1 pt-2 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground"
      >
        <Icon
          name="ChevronRight"
          className={cn("size-3 shrink-0 transition-transform", !collapsed && "rotate-90")}
        />
        {mode === "project" ? (
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{
              background: group.dashed || group.hue === null ? PERSONAL_GRADIENT : hueColor(group.hue),
            }}
          />
        ) : null}
        {group.id === "input" ? <AttentionDot kind="input" /> : null}
        <span className={cn("truncate", group.id === "input" && "text-foreground")}>{group.label}</span>
        <span className="tabular-nums font-normal normal-case">{count}</span>
        {mode === "time" ? <MixBar families={group.families} /> : null}
      </button>
      {collapsed ? null : (
        <ul className="flex flex-col gap-px px-1">
          {group.families.map((family) => (
            <FamilyRows
              key={family.root.thread.id}
              family={family}
              showProject={mode === "time"}
              isExpanded={forceExpand || expanded.has(family.root.thread.id)}
              onToggle={onToggleFamily}
              listProps={listProps}
              now={now}
              lang={lang}
              t={t}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** A thin bar showing which colours (projects/topics) make up a bucket. */
function MixBar({ families }: { families: readonly Family[] }) {
  const parts = useMemo(() => {
    const counts = new Map<string, { hue: number; count: number }>();
    for (const family of families) {
      const size = 1 + flattenDescendants(family.root).length;
      const entry = counts.get(family.color.key) ?? { hue: family.color.hue, count: 0 };
      entry.count += size;
      counts.set(family.color.key, entry);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  }, [families]);
  return (
    <span className="ml-auto flex h-1.5 w-16 shrink-0 overflow-hidden rounded-full opacity-80">
      {parts.map((part, index) => (
        <span key={index} style={{ flexGrow: part.count, background: hueColor(part.hue) }} />
      ))}
    </span>
  );
}

function FamilyRows({
  family,
  showProject,
  isExpanded,
  onToggle,
  listProps,
  now,
  lang,
  t,
}: {
  family: Family;
  showProject: boolean;
  isExpanded: boolean;
  onToggle(id: string): void;
  listProps: PluginThreadListProps;
  now: number;
  lang: Lang;
  t: Strings;
}) {
  const descendants = useMemo(() => flattenDescendants(family.root), [family.root]);
  const rows: { node: ThreadNode; depth: number }[] = [];
  const walk = (node: ThreadNode, depth: number) => {
    rows.push({ node, depth });
    if (depth === 0 && !isExpanded) return;
    for (const child of node.children) walk(child, depth + 1);
  };
  walk(family.root, 0);
  return (
    <>
      {rows.map(({ node, depth }) => (
        <ThreadRow
          key={node.thread.id}
          thread={node.thread}
          lastActive={node.lastActive}
          color={family.color}
          dashed={family.isPersonal}
          projectName={showProject ? family.projectName : null}
          depth={depth}
          hiddenChildren={depth === 0 && !isExpanded ? descendants : EMPTY}
          childCount={depth === 0 ? descendants.length : 0}
          isExpanded={isExpanded}
          onToggleChildren={depth === 0 ? () => onToggle(family.root.thread.id) : undefined}
          isActive={listProps.activeThreadId === node.thread.id}
          onNavigate={listProps.onNavigate}
          now={now}
          lang={lang}
          t={t}
        />
      ))}
    </>
  );
}

const EMPTY: readonly PluginSidebarThread[] = [];

/** bb's menus take a narrower thread shape; an environment without an id can't be reused. */
function actionTarget(thread: PluginSidebarThread): PluginThreadActionTarget {
  const environment = thread.environment;
  return {
    id: thread.id,
    projectId: thread.projectId,
    parentThreadId: thread.parentThreadId,
    parentNotifications: thread.parentNotifications,
    archivedAt: thread.archivedAt,
    pinnedAt: thread.pinnedAt,
    sectionId: thread.sectionId,
    isUnread: thread.isUnread,
    status: thread.status,
    environment:
      environment !== null && environment.id !== null
        ? { id: environment.id, path: environment.path }
        : null,
  };
}

const ThreadRow = memo(function ThreadRow({
  thread,
  lastActive,
  color,
  dashed,
  projectName,
  depth,
  hiddenChildren,
  childCount,
  isExpanded,
  onToggleChildren,
  isActive,
  onNavigate,
  now,
  lang,
  t,
}: {
  thread: PluginSidebarThread;
  lastActive: number;
  color: ThreadColor;
  dashed: boolean;
  projectName: string | null;
  depth: number;
  hiddenChildren: readonly PluginSidebarThread[];
  childCount: number;
  isExpanded: boolean;
  onToggleChildren?: () => void;
  isActive: boolean;
  onNavigate(): void;
  now: number;
  lang: Lang;
  t: Strings;
}) {
  const { hasUnsubmittedDraft } = useSidebarThreadDraft(thread.id);
  const rowStatus = useSidebarThreadRowStatus(thread.id);
  const { splitProps, layout } = useSidebarThreadSplit(thread.id);
  const status = resolveThreadStatus({ thread, hiddenThreads: hiddenChildren, hasUnsubmittedDraft, rowStatus });
  const [menuOpen, setMenuOpen] = useState(false);
  const target = useMemo(() => actionTarget(thread), [thread]);

  // Covers collapsed sub-threads too: resolveThreadStatus folds them in.
  const needsInput = status.indicator === "waiting-for-input";
  const unread = thread.isUnread || status.indicator === "unread-success" || status.indicator === "unread-error";

  const accent = hueColor(color.hue);
  const style = {
    "--chroma": accent,
    paddingLeft: `${10 + depth * 14}px`,
    background: isActive ? hueColor(color.hue, 0.18) : needsInput ? ATTENTION_SURFACE : undefined,
    ...(needsInput ? { boxShadow: `inset 0 0 0 1px ${ATTENTION}` } : {}),
  } as CSSProperties;
  const barStyle: CSSProperties = dashed
    ? {
        left: `${3 + depth * 14}px`,
        background: `repeating-linear-gradient(to bottom, ${accent} 0 4px, transparent 4px 7px)`,
      }
    : { left: `${3 + depth * 14}px`, background: accent };

  const meta: string[] = [];
  if (projectName !== null) meta.push(projectName);
  else if (dashed && depth === 0 && color.source === "topic") meta.push(color.label);
  if (thread.environment?.branchName) meta.push(thread.environment.branchName);

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    onNavigate();
  };

  return (
    <li className="group/row relative">
      <ThreadActionsContextMenu thread={target}>
        <a
          href={thread.href}
          data-sidebar-thread-shortcut-target=""
          data-sidebar-thread-id={thread.id}
          aria-label={thread.displayTitle}
          aria-current={isActive ? "page" : undefined}
          {...splitProps}
          onClick={onClick}
          style={style}
          title={`${thread.displayTitle}\n${t.lastActivity}: ${fullDate(lastActive, lang)}\n${t.created}: ${fullDate(thread.createdAt, lang)}`}
          className={cn(
            "relative flex items-start gap-2 rounded-md py-1.5 pr-8 no-underline transition-colors",
            !isActive && !needsInput && "hover:bg-accent/60",
            !needsInput && layout !== null && "ring-1 ring-inset ring-[color:var(--chroma)]",
          )}
        >
          <span aria-hidden className="absolute inset-y-1.5 w-[3px] rounded-full" style={barStyle} />
          <span className="mt-[3px] flex size-4 shrink-0 items-center justify-center" title={status.label ?? undefined}>
            {needsInput ? (
              <AttentionDot kind="input" />
            ) : unread && (status.indicator === "none" || status.indicator === "unread-success") && status.rowStatus === null ? (
              <AttentionDot kind="unread" />
            ) : status.indicator !== "none" || status.rowStatus !== null ? (
              <ThreadStatusGlyph indicator={status.indicator} rowStatus={status.rowStatus} size="compact" />
            ) : null}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className={cn(
                "whitespace-normal break-words text-[13px] leading-snug [overflow-wrap:anywhere]",
                unread || needsInput ? "font-semibold text-foreground" : "text-foreground/90",
              )}
            >
              {thread.displayTitle}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight text-muted-foreground">
              {needsInput ? (
                <span
                  className="shrink-0 rounded px-1 font-semibold"
                  style={{ background: ATTENTION, color: ATTENTION_FG }}
                >
                  {t.needsYou}
                </span>
              ) : null}
              <span
                className={cn("shrink-0 tabular-nums", unread && "font-semibold")}
                style={{ color: depth === 0 ? accent : undefined }}
              >
                {ageLabel(lastActive, now, lang)}
              </span>
              {meta.map((item, index) => (
                <span
                  key={index}
                  className={cn("flex min-w-0 items-center gap-1.5", index === 0 && "max-w-[60%] shrink-0")}
                >
                  <span aria-hidden>·</span>
                  <span className="truncate">{item}</span>
                </span>
              ))}
              {thread.isPinned && depth === 0 ? <Icon name="Pin" className="size-3 shrink-0" /> : null}
            </span>
          </span>
        </a>
      </ThreadActionsContextMenu>

      <div
        className={cn(
          "absolute right-1 top-1 flex items-center gap-0.5",
          !menuOpen && "opacity-0 focus-within:opacity-100 group-hover/row:opacity-100",
        )}
      >
        <ThreadActionsMenu
          thread={target}
          onOpenChange={setMenuOpen}
          align="end"
          trigger={(triggerProps) => (
            <button
              type="button"
              aria-label={t.menu}
              {...triggerProps}
              className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Icon name="MoreHorizontal" className="size-3.5" />
            </button>
          )}
        />
      </div>

      {onToggleChildren !== undefined && childCount > 0 ? (
        <button
          type="button"
          onClick={onToggleChildren}
          aria-expanded={isExpanded}
          className="mb-0.5 ml-[34px] flex items-center gap-1 rounded px-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          <Icon name="ChevronRight" className={cn("size-3 transition-transform", isExpanded && "rotate-90")} />
          {t.subthreads(childCount)}
        </button>
      ) : null}
    </li>
  );
});

