# bb-plugin-chroma-threads

A sidebar thread list that combines time and project instead of making you pick
one. Threads are grouped by recency — Needs you, Pinned, Running, Last hour, Today,
Yesterday, This week, This month, Older (collapsed) — and every row carries its
project's colour, with the full title wrapped instead of truncated. A
Time | Project toggle switches to one group per project.

- **Project colours** are automatic: each project's hue comes from a hash of its
  id, nudged so projects stay at least 22° apart. Click a legend dot to shift
  it, Alt+click to go back to the automatic hue.
- **Personal threads** (no project) get a dashed bar, coloured by the keyword
  their title shares with other personal titles — every "ZigBee …" thread
  shares a colour. Task words (fix, debug, depurar, revisión, …) are ignored.
- **Legend chips** filter by project (several at once); the search box matches
  title, project and branch, accent-insensitive.
- **Attention**: a thread waiting for you (a question or an approval) jumps to
  the top *Needs you* group with a pulsing dot, a tinted row and a "Needs you"
  tag; an unread thread gets a solid dot on the left and a bold title. Above
  the list, "2 need you · 4 unread" counts them; click either to show only
  those. "Needs you" uses bb's own attention colour (`--attention`, amber in
  the default palette); unread uses `primary`. Ordinary rows have no dot, so
  a dot on the left always means one of the two.
- Each row shows its age (3 h, 2 d) in its colour, the project or topic, the
  branch, and the usual thread menu on `…` and right click. Sub-threads fold
  under their parent.

Labels follow the browser language (Spanish or English).

Select it per client in **Settings → Appearance → Sidebar thread list →
Chroma Threads**.

Mode, legend filters, colour overrides and collapsed groups are per browser, in
`localStorage` under `chroma-threads:*`. Nothing is stored server-side.

Project colours are computed `oklch()` values, the one place the plugin does
not use host tokens: they are the data being shown, not theme chrome. Lightness
and chroma are fixed so they read on light and dark palettes.

```sh
bb plugin install git:https://github.com/danielo515/bb-plugins.git@main --plugin chroma-threads
```
