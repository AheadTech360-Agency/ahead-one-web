import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chatsSpec, withoutChats, kpiSpec, narrow, personSpec, projectSpec, unassignedSpec } from "./task-lists.ts";

const NOW = new Date("2026-12-02T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetDays: number) => new Date(NOW.getTime() + offsetDays * DAY).toISOString();
const mt = (id: string, project: string, extra: { assignees?: unknown[]; completed_at?: string | null } = {}) =>
  ({ task: { id, project_id: project, assignees: extra.assignees ?? [], completed_at: extra.completed_at ?? null } }) as never;
const USER = { id: "u1", full_name: "Umer Adnan", email: "umer@x.test" };

describe("what each dashboard number asks for", () => {
  it("open tasks: everything open, soonest first", () => {
    const s = kpiSpec("open", {}, NOW);
    assert.deepEqual(s.query, { state: "open", sort: "due" });
    assert.equal(s.title, "Open tasks");
    assert.equal(s.keep, undefined);
  });

  it("overdue: open tasks due by now", () => {
    const s = kpiSpec("overdue", {}, NOW);
    assert.equal(s.query.due_to, NOW.toISOString());
    assert.equal(s.query.state, "open");
  });

  it("completed this week: finished tasks, newest first, only the last 7 days", () => {
    const s = kpiSpec("done", {}, NOW);
    assert.equal(s.query.state, "done");
    assert.equal(s.query.sort, "updated");
    assert.ok(s.within?.(mt("a", "p", { completed_at: iso(-3) })));
    assert.ok(!s.within?.(mt("b", "p", { completed_at: iso(-9) })));
    assert.ok(!s.within?.(mt("c", "p", { completed_at: null })));
  });

  it("a person's row asks for that person and says whose list it is", () => {
    const s = personSpec(USER, "open", {}, NOW);
    assert.equal(s.query.assignee, "u1");
    assert.equal(s.title, "Umer Adnan's open tasks");
    assert.equal(personSpec(USER, "overdue", {}, NOW).title, "Umer Adnan's overdue tasks");
    assert.equal(personSpec(USER, "done", {}, NOW).query.state, "done");
    assert.equal(personSpec({ id: "u2", full_name: null, email: "a@x.test" }, "open", {}, NOW).title, "a@x.test's open tasks");
  });

  it("a single project goes to the API; a client is narrowed in the browser", () => {
    assert.equal(kpiSpec("open", { projectId: "p1" }, NOW).query.project_id, "p1");
    const s = kpiSpec("open", { projectIds: new Set(["p1", "p2"]), label: "Northwind" }, NOW);
    assert.equal(s.query.project_id, undefined);
    assert.ok(s.keep?.(mt("t", "p1")));
    assert.ok(!s.keep?.(mt("t", "p9")));
    assert.equal(s.description, "Across Northwind.");
  });

  it("unassigned keeps only tasks nobody owns, inside the scope", () => {
    const s = unassignedSpec({ projectIds: new Set(["p1"]) }, NOW);
    assert.ok(s.keep?.(mt("a", "p1")));
    assert.ok(!s.keep?.(mt("b", "p1", { assignees: [{ id: "u1" }] })));
    assert.ok(!s.keep?.(mt("c", "p2")));
  });

  it("a project row asks for that project's open or overdue tasks", () => {
    assert.deepEqual(projectSpec({ id: "p1", name: "Launch" }, "open", NOW).query, { state: "open", sort: "due", project_id: "p1" });
    assert.equal(projectSpec({ id: "p1", name: "Launch" }, "overdue", NOW).query.due_to, NOW.toISOString());
  });

  it("different lists never share a cache key", () => {
    const keys = [
      kpiSpec("open", {}, NOW).key,
      kpiSpec("overdue", {}, NOW).key,
      kpiSpec("open", { projectId: "p1" }, NOW).key,
      kpiSpec("open", { projectIds: new Set(["p1"]) }, NOW).key,
      personSpec(USER, "open", {}, NOW).key,
      personSpec(USER, "overdue", {}, NOW).key,
      unassignedSpec({}, NOW).key,
      projectSpec({ id: "p1", name: "x" }, "open", NOW).key,
    ];
    assert.equal(new Set(keys).size, keys.length);
  });
});

describe("private tasks stay out of team lists", () => {
  it("drops tasks in private projects, so the list matches the figure it came from", () => {
    const s = kpiSpec("open", { exclude: new Set(["mine"]) }, NOW);
    const r = narrow([mt("1", "p1"), mt("2", "mine"), mt("3", "p2")], s);
    assert.deepEqual(r.items.map((x) => x.task.id), ["1", "3"]);
  });
  it("works together with a client scope and with the unassigned list", () => {
    const scope = { projectIds: new Set(["p1", "mine"]), exclude: new Set(["mine"]) };
    assert.deepEqual(narrow([mt("1", "p1"), mt("2", "mine"), mt("3", "p2")], kpiSpec("open", scope, NOW)).items.map((x) => x.task.id), ["1"]);
    assert.deepEqual(narrow([mt("1", "p1"), mt("2", "mine")], unassignedSpec({ exclude: new Set(["mine"]) }, NOW)).items.map((x) => x.task.id), ["1"]);
  });
  it("lists with and without the exclusion do not share a cache key", () => {
    assert.notEqual(kpiSpec("open", {}, NOW).key, kpiSpec("open", { exclude: new Set(["x"]) }, NOW).key);
    assert.equal(kpiSpec("open", { exclude: new Set() }, NOW).key, kpiSpec("open", {}, NOW).key);
  });
});

describe("narrowing a fetched list", () => {
  it("keeps the right tasks in order", () => {
    const s = kpiSpec("open", { projectIds: new Set(["p1"]) }, NOW);
    const r = narrow([mt("1", "p1"), mt("2", "p2"), mt("3", "p1")], s);
    assert.deepEqual(r.items.map((x) => x.task.id), ["1", "3"]);
    assert.equal(r.exhausted, false);
  });

  it("stops at the first task outside the window and says there is nothing more to fetch", () => {
    const s = kpiSpec("done", {}, NOW);
    const r = narrow([mt("1", "p", { completed_at: iso(-1) }), mt("2", "p", { completed_at: iso(-6) }), mt("3", "p", { completed_at: iso(-8) }), mt("4", "p", { completed_at: iso(-1) })], s);
    assert.deepEqual(r.items.map((x) => x.task.id), ["1", "2"]);
    assert.equal(r.exhausted, true);
  });
});

describe("the Chats group", () => {
  it("group figures cover only chat projects", () => {
    const s = chatsSpec("open", ["c1", "c2"], NOW);
    assert.equal(s.title, "Open tasks");
    assert.ok(s.keep?.(mt("a", "c1")));
    assert.ok(!s.keep?.(mt("b", "other")));
    assert.match(s.description, /every chat/);
  });

  it("one chat asks the API for its project", () => {
    const s = chatsSpec("overdue", ["c1"], NOW, { projectId: "c1", name: "design" });
    assert.equal(s.query.project_id, "c1");
    assert.equal(s.query.due_to, NOW.toISOString());
    assert.match(s.description, /#design/);
  });

  it("keeps chat projects out of other lists", () => {
    const ex = withoutChats(new Set(["p1"]), ["c1"]);
    assert.deepEqual([...ex].sort(), ["c1", "p1"]);
    assert.deepEqual([...withoutChats(undefined, [])], []);
  });
});
