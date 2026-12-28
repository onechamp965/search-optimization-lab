const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeRecord, comparableTrends, summarizeRecords } = require("./benchmark.js");
const base = {
  query: "example-service", provider: "Google", target: "https://example.org/",
  date: "2026-12-20", outcome: "organic", rank: 4,
  region: "서울", session: "signed-out", scope: "상위 10개"
};
test("compare only matching contexts on different dates", () => {
  const next = { ...base, date: "2026-12-27", rank: 2 };
  assert.equal(comparableTrends([base, next])[0].rankChange, 2);
  assert.equal(comparableTrends([base, { ...next, region: "부산" }]).length, 0);
  assert.equal(comparableTrends([base, { ...next, date: base.date }]).length, 0);
  assert.equal(comparableTrends([base, { ...next, session: "" }]).length, 0);
});
test("citation transitions do not imply numeric rank changes", () => {
  const next = { ...base, date: "2026-12-27", outcome: "citation", rank: null };
  assert.equal(comparableTrends([base, next])[0].rankChange, null);
  assert.deepEqual(summarizeRecords([base, next]), { total: 2, organic: 1, citation: 1, absent: 0 });
});
test("invalid dates and missing ranks are rejected", () => {
  assert.equal(normalizeRecord({ ...base, date: "2026-02-31" }), null);
  assert.equal(normalizeRecord({ ...base, rank: 0 }), null);
});
