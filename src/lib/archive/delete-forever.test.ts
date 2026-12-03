import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deleteFailure, deletePath, deleteSummary, nameMatches } from "./delete-forever.ts";

describe("nameMatches", () => {
  it("needs the exact name", () => {
    assert.equal(nameMatches("Acme Co", "Acme Co"), true);
    assert.equal(nameMatches("  Acme Co ", "Acme Co"), true);
    assert.equal(nameMatches("acme co", "Acme Co"), false);
    assert.equal(nameMatches("", "Acme Co"), false);
    assert.equal(nameMatches("", ""), false);
  });
});

describe("delete copy and paths", () => {
  it("builds the endpoint per kind", () => {
    assert.equal(deletePath("space", "1"), "/v1/spaces/1");
    assert.equal(deletePath("project", "2"), "/v1/projects/2");
    assert.equal(deletePath("list", "3"), "/v1/lists/3");
  });
  it("states what goes", () => {
    assert.match(deleteSummary("project", "Q3"), /all tasks, comments and files in it/);
    assert.match(deleteSummary("space", "Acme"), /no projects left/);
  });
  it("explains 409 and 403", () => {
    assert.match(deleteFailure("space", 409, "x"), /projects inside this client first/);
    assert.match(deleteFailure("list", 409, "x"), /Archive the list first/);
    assert.match(deleteFailure("project", 403, "x"), /can't be deleted/);
    assert.equal(deleteFailure("project", 500, "boom"), "boom");
  });
});
