// 실행: npm run test:lib
import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutLanes } from "./calendar.ts";
import { addMonths, kstMinutes, monthStart } from "./time.ts";

test("달 이동", () => {
  assert.equal(monthStart("2026-12-17"), "2026-12-01");
  assert.equal(addMonths("2026-12-17", 1), "2027-01-01");
  assert.equal(addMonths("2026-01-31", 1), "2026-02-01");
  assert.equal(addMonths("2026-03-31", -1), "2026-02-01");
  assert.equal(addMonths("2026-01-15", -1), "2025-12-01");
  assert.equal(addMonths("2026-01-15", 13), "2027-02-01");
});

test("KST 하루 중 분", () => {
  assert.equal(kstMinutes("2026-12-06T15:30:00Z"), 30); // KST 00:30
  assert.equal(kstMinutes("2026-12-07T10:00:00Z"), 19 * 60);
});

test("겹치는 수업 칸 나누기", () => {
  const r = layoutLanes([
    { s: 0, e: 60 },
    { s: 30, e: 90 },
    { s: 60, e: 120 }, // 첫 칸이 비었으니 0번 칸
    { s: 120, e: 180 }, // 안 겹침 → 새 묶음
  ]).map(({ lane, lanes }) => [lane, lanes]);
  assert.deepEqual(r, [[0, 2], [1, 2], [0, 2], [0, 1]]);
});
