import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import test from "node:test";
import { runDemo } from "../examples/demo/run-demo.mjs";

test("the end-to-end demo runs and every step behaves as narrated", async () => {
  const lines = [];
  const { directory, steps } = await runDemo({ log: (line) => lines.push(line) });
  try {
    assert.ok(steps >= 30, `expected the full demo, ran ${steps} steps`);
    assert.match(lines.join("\n"), /Demo complete/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
