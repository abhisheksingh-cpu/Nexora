import test from "node:test";
import assert from "node:assert/strict";
import { validateGoal, validateTarget, effortSteps } from "./runPreparation.ts";

test("goals are trimmed and bounded", () => {
  assert.equal(validateGoal("  Check the search results  "), "Check the search results");
  assert.throws(() => validateGoal("short"), /10 characters/);
  assert.throws(() => validateGoal("x".repeat(5001)), /5,000/);
});

test("targets require a full HTTP URL", () => {
  assert.equal(validateTarget(" https://example.com "), "https://example.com/");
  assert.equal(validateTarget("http://localhost:8000/demo"), "http://localhost:8000/demo");
  assert.throws(() => validateTarget("example.com"), /complete website URL/);
  assert.throws(() => validateTarget("javascript:alert(1)"), /HTTP and HTTPS/);
  assert.throws(() => validateTarget("file:///etc/passwd"), /HTTP and HTTPS/);
});

test("URL credentials are rejected", () => {
  assert.throws(() => validateTarget("https://student:password@example.com"), /Credentials page/);
});

test("effort maps to bounded budgets", () => {
  assert.deepEqual([effortSteps("low"), effortSteps("medium"), effortSteps("high"), effortSteps("unknown")], [10, 20, 30, 20]);
});
