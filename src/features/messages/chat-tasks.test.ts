import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canToggleChatTasks, quickAddTitle, splitChatTasks } from "./chat-tasks.ts";

const st = (id: string, category: string) => ({ id, category }) as never;
const t = (id: string, status_id: string, extra: object = {}) => ({ id, status_id, parent_task_id: null, completed_at: null, ...extra }) as never;

describe("chat tasks", () => {
  it("only owners toggle", () => {
    assert.equal(canToggleChatTasks("owner"), true);
    for (const r of ["admin", "management", "member", "guest", undefined] as const) assert.equal(canToggleChatTasks(r), false);
  });

  it("splits open and done, skipping subtasks, done newest first", () => {
    const statuses = [st("a", "todo"), st("d", "done")];
    const r = splitChatTasks(
      [t("1", "a"), t("2", "d", { completed_at: "2026-12-01T00:00:00Z" }), t("3", "d", { completed_at: "2026-12-02T00:00:00Z" }), t("4", "a", { parent_task_id: "1" })],
      statuses,
    );
    assert.deepEqual(r.open.map((x) => x.id), ["1"]);
    assert.deepEqual(r.done.map((x) => x.id), ["3", "2"]);
  });

  it("quick add titles", () => {
    assert.equal(quickAddTitle("  Send deck "), "Send deck");
    assert.equal(quickAddTitle("   "), null);
    assert.equal(quickAddTitle("x".repeat(501)), null);
  });
});
