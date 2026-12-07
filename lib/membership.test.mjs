// 실행: npm run test:lib (Node 24가 .ts 타입을 지우고 바로 import)
import { test } from "node:test";
import assert from "node:assert/strict";
import { passCount, passDuration, passEnd, passSentence, passState, passTerms } from "./membership.ts";

test("passEnd: 시작일 + n개월 - 1일, 없는 날은 말일로", () => {
  assert.equal(passEnd("2026-01-01", 1), "2026-01-31");
  assert.equal(passEnd("2026-03-15", 3), "2026-06-14");
  assert.equal(passEnd("2026-01-31", 1), "2026-02-28");
  assert.equal(passEnd("2028-01-31", 1), "2028-02-29"); // 윤년
  assert.equal(passEnd("2026-11-10", 12), "2027-11-09");
  assert.equal(passEnd("2026-12-01", 1), "2026-12-31"); // 연말
});

test("passState: 유효·임박·예정·만료·없음", () => {
  const today = "2026-12-06";
  assert.deepEqual(passState([], today), { state: "none", endsOn: null });
  assert.deepEqual(passState([{ starts_on: "2026-09-01", ends_on: "2026-11-30" }], today), { state: "expired", endsOn: null });
  assert.deepEqual(passState([{ starts_on: "2026-12-01", ends_on: "2027-02-28" }], today), { state: "valid", endsOn: "2027-02-28" });
  assert.deepEqual(passState([{ starts_on: "2026-11-13", ends_on: "2026-12-13" }], today), { state: "soon", endsOn: "2026-12-13" });
  assert.deepEqual(passState([{ starts_on: "2026-12-06", ends_on: "2026-12-06" }], today), { state: "soon", endsOn: "2026-12-06" }); // 오늘 끝
  assert.deepEqual(passState([{ starts_on: "2026-12-10", ends_on: "2027-01-09" }], today), { state: "upcoming", endsOn: "2027-01-09" });
  // 임박이어도 이어서 재등록했으면 최종 종료일 기준
  const renewed = [{ starts_on: "2026-11-13", ends_on: "2026-12-12" }, { starts_on: "2026-12-13", ends_on: "2027-03-12" }];
  assert.deepEqual(passState(renewed, today), { state: "valid", endsOn: "2027-03-12" });
});

test("이용권 상품 문구: 횟수권은 유효기간 안에 N회, 기간권은 유효기간 동안 제한 없이", () => {
  const pt = { duration_months: 3, duration_days: null, total_count: 10 };
  const gym = { duration_months: null, duration_days: 30, total_count: null };
  assert.deepEqual([passCount(pt), passDuration(pt), passTerms(pt)], ["10회", "3개월", "10회 · 유효기간 3개월"]);
  assert.deepEqual([passCount(gym), passDuration(gym), passTerms(gym)], ["횟수 제한 없음", "30일", "횟수 제한 없음 · 유효기간 30일"]);
  assert.equal(passSentence(pt), "시작일부터 3개월 안에 10회 쓸 수 있습니다. 유효기간이 지나면 남은 횟수는 쓸 수 없습니다.");
  assert.equal(passSentence(gym), "시작일부터 30일 동안 횟수 제한 없이 쓸 수 있습니다.");
});
