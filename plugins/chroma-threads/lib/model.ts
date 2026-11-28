// Turns the sidebar's live threads into coloured families grouped by recency
// or by project. Pure: no React, so it is easy to reason about and test.
import type { PluginSidebarProject, PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { assignHues, capitalize, hashString, pickTopics, type ThreadColor } from "./colors";
import { BUCKET_ORDER, recencyBucket, type BucketId } from "./time";

export const PERSONAL_KEY = "personal";

export interface ThreadNode {
  thread: PluginSidebarThread;
  children: ThreadNode[];
  /** Latest activity in this node's subtree (epoch ms). */
  lastActive: number;
  /** This node or a descendant is working or waiting on the user. */
  isBusy: boolean;
  /** This node or a descendant matches the search query. */
  matches: boolean;
  /** This node or a descendant is waiting for the user (question, approval). */
  needsInput: boolean;
  /** This node or a descendant has news the user has not read. */
  unread: boolean;
}

export interface Family {
  root: ThreadNode;
  color: ThreadColor;
  /** Project id, or PERSONAL_KEY for personal / unknown-project threads. */
  groupKey: string;
  projectName: string | null;
  isPersonal: boolean;
}

export interface Group {
  id: string;
  label: string;
  hue: number | null;
  dashed: boolean;
  families: Family[];
}

export interface LegendEntry {
  key: string;
  label: string;
  hue: number;
  dashed: boolean;
  count: number;
  lastActive: number;
}

export interface Model {
  groups: Group[];
  legend: LegendEntry[];
  total: number;
  shown: number;
  /** Visible threads waiting for the user / unread, before any filter. */
  inputCount: number;
  unreadCount: number;
}

/** Narrow the list to threads that want attention. */
export type AttentionFilter = "input" | "unread" | null;

const BUSY_STATUSES = new Set(["starting", "active", "stopping", "provisioning", "waiting-for-host"]);

function isBusy(thread: PluginSidebarThread): boolean {
  return (
    BUSY_STATUSES.has(thread.runtimeStatus) ||
    BUSY_STATUSES.has(thread.status) ||
    thread.hasPendingInteraction ||
    thread.queuedWork === "waiting"
  );
}

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export interface ModelInput {
  threads: readonly PluginSidebarThread[];
  projects: readonly PluginSidebarProject[];
  hueOverrides: Readonly<Record<string, number>>;
  mode: "time" | "project";
  query: string;
  selectedKeys: readonly string[];
  attention: AttentionFilter;
  now: number;
  personalLabel: string;
  bucketLabels: Record<BucketId, string>;
}

export function buildModel(input: ModelInput): Model {
  const { threads, projects, hueOverrides, mode, now } = input;
  const visible = threads.filter((thread) => !thread.isHidden && !thread.isArchived);
  const byId = new Map(visible.map((thread) => [thread.id, thread]));
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const queryTerms = normalize(input.query).split(/\s+/).filter(Boolean);

  const autoHues = assignHues(
    projects.filter((project) => !project.isPersonal).map((project) => project.id),
  );
  const projectHue = (id: string) => hueOverrides[id] ?? autoHues.get(id) ?? hashString(id) % 360;

  // Build the family trees. A child whose parent is not listed becomes a root.
  const childrenOf = new Map<string, PluginSidebarThread[]>();
  const roots: PluginSidebarThread[] = [];
  for (const thread of visible) {
    const parentId = thread.parentThreadId;
    if (parentId !== null && parentId !== thread.id && byId.has(parentId)) {
      const siblings = childrenOf.get(parentId) ?? [];
      siblings.push(thread);
      childrenOf.set(parentId, siblings);
    } else {
      roots.push(thread);
    }
  }

  const textOf = (thread: PluginSidebarThread) => {
    const project = projectById.get(thread.projectId);
    return normalize(
      [thread.displayTitle, project?.name ?? "", thread.environment?.branchName ?? ""].join(" "),
    );
  };

  const buildNode = (thread: PluginSidebarThread, seen: Set<string>): ThreadNode => {
    seen.add(thread.id);
    const children = (childrenOf.get(thread.id) ?? [])
      .filter((child) => !seen.has(child.id))
      .map((child) => buildNode(child, seen))
      .sort((a, b) => b.lastActive - a.lastActive);
    const ownText = queryTerms.length === 0 ? "" : textOf(thread);
    const ownMatch = queryTerms.every((term) => ownText.includes(term));
    return {
      thread,
      children,
      lastActive: Math.max(thread.updatedAt, ...children.map((child) => child.lastActive)),
      isBusy: isBusy(thread) || children.some((child) => child.isBusy),
      matches: ownMatch || children.some((child) => child.matches),
      needsInput: thread.hasPendingInteraction || children.some((child) => child.needsInput),
      unread: thread.isUnread || children.some((child) => child.unread),
    };
  };

  const isPersonalProject = (projectId: string) => {
    const project = projectById.get(projectId);
    return project === undefined || project.isPersonal;
  };
  const topics = pickTopics(
    new Map(
      roots
        .filter((root) => isPersonalProject(root.projectId))
        .map((root) => [root.id, root.displayTitle] as const),
    ),
  );

  const families: Family[] = roots.map((root) => {
    const node = buildNode(root, new Set());
    const project = projectById.get(root.projectId);
    const isPersonal = project === undefined || project.isPersonal;
    let color: ThreadColor;
    if (!isPersonal) {
      color = { hue: projectHue(project.id), key: project.id, label: project.name, source: "project" };
    } else {
      // No project to colour by: use the keyword the root title shares with
      // other personal titles ("ZigBee"), so related threads share a colour.
      const topic = topics.get(root.id) ?? null;
      color =
        topic !== null
          ? {
              hue: hueOverrides[`topic:${topic.topic}`] ?? hashString(`topic:${topic.topic}`) % 360,
              key: `topic:${topic.topic}`,
              label: capitalize(topic.topic),
              source: topic.shared ? "topic" : "family",
            }
          : { hue: hashString(root.id) % 360, key: `family:${root.id}`, label: input.personalLabel, source: "family" };
    }
    return {
      root: node,
      color,
      groupKey: isPersonal ? PERSONAL_KEY : project.id,
      projectName: isPersonal ? null : project.name,
      isPersonal,
    };
  });

  // Legend: every group that has threads, most recently active first.
  const legendMap = new Map<string, LegendEntry>();
  for (const family of families) {
    const existing = legendMap.get(family.groupKey);
    const size = 1 + countDescendants(family.root);
    if (existing === undefined) {
      legendMap.set(family.groupKey, {
        key: family.groupKey,
        label: family.isPersonal ? input.personalLabel : (family.projectName ?? family.groupKey),
        hue: family.isPersonal ? 0 : family.color.hue,
        dashed: family.isPersonal,
        count: size,
        lastActive: family.root.lastActive,
      });
    } else {
      existing.count += size;
      existing.lastActive = Math.max(existing.lastActive, family.root.lastActive);
    }
  }
  const legend = [...legendMap.values()].sort((a, b) => b.lastActive - a.lastActive);

  const selected = new Set(input.selectedKeys.filter((key) => legendMap.has(key)));
  const shownFamilies = families
    .filter((family) => selected.size === 0 || selected.has(family.groupKey))
    .filter((family) => queryTerms.length === 0 || family.root.matches)
    .filter(
      (family) =>
        input.attention === null ||
        (input.attention === "input" ? family.root.needsInput : family.root.unread),
    )
    // Threads waiting for the user lead every group.
    .sort(
      (a, b) =>
        Number(b.root.needsInput) - Number(a.root.needsInput) || b.root.lastActive - a.root.lastActive,
    );

  let groups: Group[];
  if (mode === "time") {
    const buckets = new Map<BucketId, Family[]>();
    for (const family of shownFamilies) {
      const bucket: BucketId = family.root.needsInput
        ? "input"
        : family.root.thread.isPinned
          ? "pinned"
          : family.root.isBusy
            ? "now"
            : recencyBucket(family.root.lastActive, now);
      const list = buckets.get(bucket) ?? [];
      list.push(family);
      buckets.set(bucket, list);
    }
    groups = BUCKET_ORDER.flatMap((bucket) => {
      const list = buckets.get(bucket);
      if (list === undefined) return [];
      if (bucket === "pinned") list.sort(comparePinned);
      return [{ id: bucket, label: input.bucketLabels[bucket], hue: null, dashed: false, families: list }];
    });
  } else {
    const byGroup = new Map<string, Family[]>();
    for (const family of shownFamilies) {
      const list = byGroup.get(family.groupKey) ?? [];
      list.push(family);
      byGroup.set(family.groupKey, list);
    }
    groups = legend.flatMap((entry) => {
      const list = byGroup.get(entry.key);
      if (list === undefined) return [];
      return [
        {
          id: entry.key,
          label: entry.label,
          hue: entry.dashed ? null : entry.hue,
          dashed: entry.dashed,
          families: list,
        },
      ];
    });
  }

  const shown = shownFamilies.reduce((sum, family) => sum + 1 + countDescendants(family.root), 0);
  return {
    groups,
    legend,
    total: visible.length,
    shown,
    inputCount: visible.filter((thread) => thread.hasPendingInteraction).length,
    unreadCount: visible.filter((thread) => thread.isUnread).length,
  };
}

function comparePinned(a: Family, b: Family): number {
  const keyA = a.root.thread.pinSortKey;
  const keyB = b.root.thread.pinSortKey;
  if (keyA !== null && keyB !== null) return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
  if (keyA !== null) return -1;
  if (keyB !== null) return 1;
  return (a.root.thread.pinnedAt ?? 0) - (b.root.thread.pinnedAt ?? 0);
}

export function countDescendants(node: ThreadNode): number {
  return node.children.reduce((sum, child) => sum + 1 + countDescendants(child), 0);
}

export function flattenDescendants(node: ThreadNode): PluginSidebarThread[] {
  return node.children.flatMap((child) => [child.thread, ...flattenDescendants(child)]);
}
