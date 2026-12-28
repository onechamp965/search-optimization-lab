const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateContent } = require("./lab.js");

test("empty content has no fulfilled checks", () => {
  assert.deepEqual(evaluateContent({}).map(group => group.passed), [0, 0, 0]);
});
test("checks expose evidence and suggestions", () => {
  const results = evaluateContent({
    title: "예시 서비스 GO 도우미 사용법",
    description: "예시 서비스 GO 도우미에서 질문으로 메뉴를 찾는 방법을 안내합니다.",
    question: "예시 서비스 메뉴는 어떻게 찾나요?",
    body: "# 예시 서비스 GO 도우미 사용법\n예시 서비스 메뉴는 어떻게 찾나요?\n확인일 2026-12-27\n참고 https://example.org/"
  });
  assert.deepEqual(results.map(group => group.passed), [4, 4, 4]);
  assert.equal(results[2].checks[0].evidence, "https://example.org/");
  assert.ok(results.every(group => group.checks.every(check => check.label)));
});
