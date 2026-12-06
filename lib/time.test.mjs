// 실행: npm test (Node 24는 .ts를 바로 불러온다)
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, dayStartISO, kstDay, mondayOf, parseDay } from "./time.ts";

test("KST 날짜·주 계산", () => {
  assert.equal(kstDay("2026-12-06T15:30:00Z"), "2026-12-07"); // UTC 15:30 = KST 다음날 00:30
  assert.equal(dayStartISO("2026-12-07"), "2026-12-06T15:00:00.000Z");
  assert.equal(mondayOf("2026-12-06"), "2026-11-30"); // 일요일 → 그 주 월요일
  assert.equal(mondayOf("2026-12-07"), "2026-12-07");
  assert.equal(addDays("2026-12-28", 7), "2027-01-04");
  assert.equal(parseDay("2026-02-30"), null);
  assert.equal(parseDay("2026-12-07"), "2026-12-07");
  assert.equal(parseDay(["2026-12-07"]), null);
  assert.equal(parseDay("0001-01-03"), null);
  assert.equal(parseDay("9999-12-27"), null);
});
