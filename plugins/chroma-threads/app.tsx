// Chroma Threads — a sidebar thread list that groups threads by recency (or
// by project) and colours every row by project, so both "when" and "where"
// are visible at once. Personal threads, which have no project, are coloured
// by the topic their title starts with.
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { ChromaThreadList } from "@/components/ChromaThreadList";

export default definePluginApp((app) => {
  app.slots.experimental_threadList({
    id: "chroma",
    title: "Chroma Threads",
    description: "Threads by recency, coloured by project, with full titles.",
    component: ChromaThreadList,
  });
});
