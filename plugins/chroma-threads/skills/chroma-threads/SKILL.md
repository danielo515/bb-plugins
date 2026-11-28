---
name: chroma-threads
description: Explain or troubleshoot the Chroma Threads sidebar list (threads grouped by recency, coloured by project, personal threads coloured by title topic).
---

# Chroma Threads

A replacement sidebar thread list (`experimental_threadList`, id `chroma`).
Activate it under Settings → Appearance → Sidebar if another list is pinned.

- **Time mode** (default): Pinned, Running (busy or waiting for input), Last
  hour, Today, Yesterday, This week, This month, Older (collapsed by default).
  A family (a thread and its sub-threads) is placed by its latest activity.
  Each bucket header shows a bar with the colour mix of its threads.
- **Project mode**: one group per project, most recently active first.
- **Colours**: each project gets an automatic hue (hash of its id, spread so
  projects don't collide). Personal threads use a dashed bar and a hue from
  the first significant word of the family's root title, so "Home Assistant…"
  threads share a colour. Click a legend dot to shift a project's hue,
  Alt+click to reset it.
- **Legend chips** filter by project (several can be selected). Search
  matches title, project and branch, accent-insensitive.
- Rows show the full title (wrapped, never truncated), the age of the last
  activity, and project/branch. Hover for exact dates.

All preferences are client-local (`localStorage`, prefix `chroma-threads:`).
The plugin has no settings, RPC or CLI.
