import type { Task } from "@/lib/api/types";

/** Case and accent insensitive words of a search box. */
function words(raw: string): string[] {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/** Tasks whose title contains every word typed (order does not matter). An empty box keeps everything. */
export function filterTasksByText<T extends Pick<Task, "title">>(tasks: readonly T[], raw: string): T[] {
  const ws = words(raw);
  if (ws.length === 0) return tasks.slice();
  return tasks.filter((t) => {
    const title = words(t.title).join(" ");
    return ws.every((w) => title.includes(w));
  });
}
