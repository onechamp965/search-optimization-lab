const test = require("node:test");
const assert = require("node:assert/strict");
const { rates, series } = require("./store.js");

test("rates separate search results and AI citations", () => {
  assert.deepEqual(rates([
    { provider: "Google", outcome: "organic" }, { provider: "Naver", outcome: "absent" },
    { provider: "Gemini", outcome: "citation" }, { provider: "ChatGPT", outcome: "absent" }
  ]), { searchCount: 2, searchHits: 1, aiCount: 2, aiHits: 1 });
});
test("series require matching measurement conditions", () => {
  const row = { query: "test", provider: "Google", target: "https://example.org/", region: "서울", session: "signed-out", scope: "상위 10개" };
  assert.equal(series([{ ...row, date: "2026-12-20" }, { ...row, date: "2026-12-27" }]).length, 1);
  assert.equal(series([{ ...row, date: "2026-12-20" }, { ...row, region: "부산", date: "2026-12-27" }]).length, 2);
  assert.equal(series([{ ...row, session: "unknown" }]).length, 0);
});

test("version comparison matches conditions, windows and daily observations", () => {
  const { compareVersions } = require("./store.js");
  const experiment = { id: "e", versions: [
    { id: "a", publishedOn: "2026-12-01" }, { id: "b", publishedOn: "2026-12-10" },
    { id: "c", publishedOn: "2026-12-20" }
  ] };
  const base = { experimentId: "e", provider: "Google", query: "example-service", target: "https://example.org/",
    region: "서울", session: "signed-out", scope: "상위 10개" };
  const result = compareVersions(experiment, [
    { ...base, versionId: "a", date: "2026-12-02", outcome: "absent" },
    { ...base, versionId: "a", date: "2026-12-02", outcome: "organic" },
    { ...base, versionId: "b", date: "2026-12-11", outcome: "absent" },
    { ...base, versionId: "b", date: "2026-12-21", outcome: "organic" },
    { ...base, region: "부산", versionId: "a", date: "2026-12-03", outcome: "organic" }
  ], "a", "b");
  assert.equal(result.matched.length, 1);
  assert.equal(result.totals.search.delta, -100);
  assert.equal(result.totals.ai.delta, null);
  assert.equal(result.excluded, 3);
  assert.ok(compareVersions(experiment, [], "a", "c").error);
});

test("agreement counts only paired judgments", () => {
  const { agreement } = require("./store.js");
  const result = agreement([
    { analysis: { seo: { verdict: "adequate" } }, review: { seo: "adequate" } },
    { analysis: { seo: { verdict: "needs_work" } }, review: { seo: "unclear" } },
    { analysis: { seo: { verdict: "adequate" } } }
  ]);
  assert.equal(result.seo.count, 2);
  assert.equal(result.seo.matches, 1);
  assert.equal(result.seo.matrix.needs_work.unclear, 1);
  assert.equal(result.geo.count, 0);
});
