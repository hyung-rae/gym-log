// 마이그레이션을 인메모리 Postgres(PGlite)에 적용해 테넌트 격리·정원 제한을 검증한다.
// 실행: npm run test:db
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const dir = new URL("../migrations/", import.meta.url);
const db = new PGlite();

// Supabase가 제공하는 auth 스키마·역할의 최소 스텁
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  -- Supabase 기본값: public에 새로 만든 테이블·함수는 anon/authenticated에 전체 권한
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`);
for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
await db.exec(`insert into auth.users values ('${A}'), ('${B}')`);

// 지정한 사용자로 쿼리 실행 (null = 익명)
async function as(user, sql, params) {
  await db.exec(user ? `set role authenticated; set request.jwt.claim.sub = '${user}'` : `set role anon; reset request.jwt.claim.sub`);
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const one = async (...a) => (await as(...a))[0];

const gymA = (await one(A, "select public.create_gym('A짐') as id")).id;
const gymB = (await one(B, "select public.create_gym('B짐') as id")).id;
const memberA = (await one(A, "insert into members (gym_id, name) values ($1, '김철수') returning id", [gymA])).id;
const memberB = (await one(B, "insert into members (gym_id, name) values ($1, '이영희') returning id", [gymB])).id;

test("다른 체육관 회원은 보이지 않는다", async () => {
  assert.deepEqual((await as(A, "select name from members")).map((r) => r.name), ["김철수"]);
  assert.equal((await as(A, "select * from gyms")).length, 1);
});

test("다른 체육관에 회원을 넣을 수 없다", async () => {
  await assert.rejects(as(A, "insert into members (gym_id, name) values ($1, 'x')", [gymB]), /row-level security/);
});

test("다른 체육관 회원을 수정·삭제할 수 없다", async () => {
  await as(A, "update members set name = 'hacked' where id = $1", [memberB]);
  await as(A, "delete from members where id = $1", [memberB]);
  assert.equal((await one(B, "select name from members where id = $1", [memberB])).name, "이영희");
});

test("내 gym_id로 다른 체육관 회원 출석을 만들 수 없다", async () => {
  await assert.rejects(as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, memberB]), /foreign key/);
  await as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, memberA]);
});

test("익명 사용자는 아무것도 읽을 수 없다", async () => {
  await assert.rejects(as(null, "select * from members"), /permission denied/);
  await assert.rejects(as(null, "select public.create_gym('x')"), /permission denied/);
});

test("수업 정원을 넘겨 예약할 수 없다", async () => {
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at, capacity) values ($1, '스피닝', now(), 1) returning id", [gymA])).id;
  const m2 = (await one(A, "insert into members (gym_id, name) values ($1, '박민수') returning id", [gymA])).id;
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, memberA]);
  await assert.rejects(as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, m2]), { code: "CLS01" });

  // 다른 수업 예약의 class_id를 바꿔 정원을 우회할 수 없다 (참석 여부만 수정 가능)
  const open = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '요가', now()) returning id", [gymA])).id;
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, open, m2]);
  await assert.rejects(as(A, "update class_bookings set class_id = $1 where class_id = $2", [cls, open]), /permission denied/);
  await as(A, "update class_bookings set attended = true where class_id = $1", [open]);
});

test("수업 정원을 현재 예약 인원보다 줄일 수 없다", async () => {
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at, capacity) values ($1, '필라테스', now(), 3) returning id", [gymA])).id;
  const m3 = (await one(A, "insert into members (gym_id, name) values ($1, '최지우') returning id", [gymA])).id;
  for (const m of [memberA, m3]) await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, m]);

  await assert.rejects(as(A, "update classes set capacity = 1 where id = $1", [cls]), { code: "CLS02" });
  await as(A, "update classes set capacity = 2, title = '필라테스 A' where id = $1", [cls]); // 예약 인원과 같으면 허용
  await as(A, "update classes set capacity = null where id = $1", [cls]); // 무제한
  assert.equal((await one(A, "select title, capacity from classes where id = $1", [cls])).title, "필라테스 A");
});

test("휴강 수업은 예약·참석 체크가 막히고, 되돌리면 다시 된다", async () => {
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '줌바', now()) returning id", [gymA])).id;
  const m = (await one(A, "insert into members (gym_id, name) values ($1, '휴강테스트') returning id", [gymA])).id;
  const book = (member) => as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, member]);
  await book(memberA);
  await as(A, "update class_bookings set attended = true where class_id = $1", [cls]);

  await as(A, "update classes set canceled_at = now() where id = $1", [cls]);
  await assert.rejects(book(m), { code: "CLS03" });
  await assert.rejects(as(A, "update class_bookings set attended = true where class_id = $1", [cls]), { code: "CLS03" });
  await as(A, "update class_bookings set attended = false where class_id = $1", [cls]); // 해제는 허용
  await assert.rejects(as(A, "delete from class_bookings where class_id = $1", [cls]), { code: "CLS03" }); // 예약 취소도 불가
  assert.equal((await as(A, "select * from class_bookings where class_id = $1", [cls])).length, 1); // 기록은 남는다

  await as(A, "update classes set canceled_at = null where id = $1", [cls]);
  await book(m);

  // 회원 삭제 cascade로 휴강 수업의 예약이 지워지는 것은 허용
  await as(A, "update classes set canceled_at = now() where id = $1", [cls]);
  await as(A, "delete from members where id = $1", [m]);
  assert.equal((await as(A, "select * from class_bookings where member_id = $1", [m])).length, 0);
});

test("예약이 있는 수업은 삭제할 수 없고, 체육관 삭제는 막지 않는다", async () => {
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '복싱', now()) returning id", [gymA])).id;
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, memberA]);
  await assert.rejects(as(A, "delete from classes where id = $1", [cls]), { code: "CLS04" });

  await as(A, "delete from class_bookings where class_id = $1", [cls]);
  await as(A, "delete from classes where id = $1", [cls]); // 예약이 없으면 삭제 가능
  assert.equal((await as(A, "select * from classes where id = $1", [cls])).length, 0);

  // 체육관 삭제 cascade로 예약 있는 수업이 지워지는 것은 허용
  const C = "00000000-0000-0000-0000-00000000000c";
  await db.query("insert into auth.users values ($1)", [C]);
  const gymC = (await one(C, "select public.create_gym('C짐') as id")).id;
  const mC = (await one(C, "insert into members (gym_id, name) values ($1, '정우성') returning id", [gymC])).id;
  const cC = (await one(C, "insert into classes (gym_id, title, starts_at) values ($1, '요가', now()) returning id", [gymC])).id;
  await as(C, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymC, cC, mC]);
  await db.query("delete from public.gyms where id = $1", [gymC]);
  assert.equal((await db.query("select * from public.classes where id = $1", [cC])).rows.length, 0);
});

// 반복 수업 RPC. args는 이름 붙인 인자 객체
async function series(user, fn, args) {
  const names = Object.keys(args);
  const sql = `select public.${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
  return (await one(user, sql, Object.values(args))).r;
}
const seriesRows = (sid) =>
  as(A, "select id, starts_at, instructor, title, capacity, canceled_at from classes where series_id = $1 order by starts_at", [sid]);
const iso = (rows) => rows.map((r) => r.starts_at.toISOString());

test("반복 수업: 요일·횟수/종료일로 회차가 KST 시각에 펼쳐진다", async () => {
  // 2026-12-08(화)부터 화·목 4회, 19:00 KST = 10:00Z
  const sid = await series(A, "create_class_series", {
    p_gym_id: gymA, p_title: "스피닝", p_instructor: null, p_starts_on: "2026-12-08", p_start_time: "19:00", p_weekdays: [2, 4], p_count: 4,
  });
  assert.deepEqual(iso(await seriesRows(sid)), [
    "2026-12-08T10:00:00.000Z", "2026-12-10T10:00:00.000Z", "2026-12-15T10:00:00.000Z", "2026-12-17T10:00:00.000Z",
  ]);

  // 종료일 포함: 12-07(월)~12-28 매주 월
  const sid2 = await series(A, "create_class_series", {
    p_gym_id: gymA, p_title: "요가", p_instructor: null, p_starts_on: "2026-12-07", p_start_time: "07:00", p_weekdays: [1], p_until: "2026-12-28",
  });
  assert.equal((await seriesRows(sid2)).length, 4);
});

test("반복 수업: 잘못된 조건·100개 초과·다른 체육관은 거부되고 아무것도 만들지 않는다", async () => {
  const base = { p_gym_id: gymA, p_title: "거부됨", p_instructor: null, p_starts_on: "2026-12-07", p_start_time: "09:00" };
  const make = (extra) => series(A, "create_class_series", { ...base, ...extra });
  await assert.rejects(make({ p_weekdays: [], p_count: 3 }), { code: "CLS05" }); // 요일 없음
  await assert.rejects(make({ p_weekdays: [8], p_count: 3 }), { code: "CLS05" }); // 없는 요일
  await assert.rejects(make({ p_weekdays: [1] }), { code: "CLS05" }); // 종료 조건 없음
  await assert.rejects(make({ p_weekdays: [1], p_count: 3, p_until: "2027-01-31" }), { code: "CLS05" }); // 둘 다
  await assert.rejects(make({ p_weekdays: [2], p_until: "2026-12-07" }), { code: "CLS05" }); // 기간 안에 화요일 없음
  await assert.rejects(make({ p_starts_on: "infinity", p_weekdays: [1], p_count: 3 }), { code: "CLS05" }); // 끝나지 않는 펼치기 방지
  await assert.rejects(make({ p_weekdays: [1], p_until: "infinity" }), { code: "CLS05" });
  await assert.rejects(make({ p_weekdays: [1], p_count: 101 }), { code: "CLS06" });
  await assert.rejects(make({ p_weekdays: [1, 2, 3, 4, 5, 6, 7], p_until: "2027-12-31" }), { code: "CLS06" });
  await assert.rejects(make({ p_gym_id: gymB, p_weekdays: [1], p_count: 1 }), /row-level security/);
  await assert.rejects(series(null, "create_class_series", { ...base, p_weekdays: [1], p_count: 1 }), /permission denied/);
  assert.equal((await as(A, "select * from classes where title = '거부됨'")).length, 0);
});

test("반복 수업: 이후 모두 수정은 날짜를 유지하고 시각·내용만 바꾸며, 실패하면 전부 취소된다", async () => {
  const sid = await series(A, "create_class_series", {
    p_gym_id: gymA, p_title: "크로스핏", p_instructor: null, p_starts_on: "2026-12-08", p_start_time: "19:00", p_weekdays: [2], p_count: 4,
  });
  const [, r2, , r4] = await seriesRows(sid);
  const edit = (id, extra) =>
    series(A, "update_class_series", {
      p_class_id: id, p_title: "크로스핏", p_instructor: "김코치", p_starts_at: "2026-12-15T20:30:00+09:00", p_duration_min: 60, p_capacity: null, ...extra,
    });

  assert.equal(await edit(r2.id), 3); // 2회차부터 3개
  let rows = await seriesRows(sid);
  assert.deepEqual(iso(rows), [
    "2026-12-08T10:00:00.000Z", "2026-12-15T11:30:00.000Z", "2026-12-22T11:30:00.000Z", "2026-12-29T11:30:00.000Z",
  ]);
  assert.deepEqual(rows.map((r) => r.instructor), [null, "김코치", "김코치", "김코치"]);

  await assert.rejects(edit(r2.id, { p_starts_at: "2026-12-16T20:30:00+09:00" }), { code: "CLS07" }); // 날짜 변경 불가

  // 4회차에 2명 예약 → 정원 1로 줄이면 전체 취소
  const m = (await one(A, "insert into members (gym_id, name) values ($1, '시리즈') returning id", [gymA])).id;
  for (const mm of [memberA, m]) await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, r4.id, mm]);
  await assert.rejects(edit(r2.id, { p_title: "바뀌면 안 됨", p_capacity: 1 }), { code: "CLS02" });
  assert.equal((await seriesRows(sid)).filter((r) => r.title === "바뀌면 안 됨").length, 0);

  // 반복 수업이 아니면 거부
  const single = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '단건', now()) returning id", [gymA])).id;
  await assert.rejects(edit(single), { code: "CLS08" });
});

test("반복 수업: 이후 모두 휴강·되돌리기는 기준 회차부터만 적용된다", async () => {
  const sid = await series(A, "create_class_series", {
    p_gym_id: gymA, p_title: "필라테스", p_instructor: null, p_starts_on: "2026-12-07", p_start_time: "10:00", p_weekdays: [1], p_count: 4,
  });
  const [, , r3] = await seriesRows(sid);
  assert.equal(await series(A, "set_class_series_canceled", { p_class_id: r3.id, p_canceled: true }), 2);
  assert.deepEqual((await seriesRows(sid)).map((r) => !!r.canceled_at), [false, false, true, true]);
  assert.equal(await series(A, "set_class_series_canceled", { p_class_id: r3.id, p_canceled: true }), 0); // 이미 휴강
  assert.equal(await series(A, "set_class_series_canceled", { p_class_id: r3.id, p_canceled: false }), 2);
  assert.deepEqual((await seriesRows(sid)).map((r) => !!r.canceled_at), [false, false, false, false]);
});

test("수업 참석 체크는 그날 출석이 없을 때만 수업 시각으로 출석을 남긴다", async () => {
  const newMember = async (name) => (await one(A, "insert into members (gym_id, name) values ($1, $2) returning id", [gymA, name])).id;
  const newClass = async (startsAt) =>
    (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '참석연동', $2) returning id", [gymA, startsAt])).id;
  const book = (cls, m) => as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, m]);
  const attend = (cls, m, v) => as(A, "update class_bookings set attended = $3 where class_id = $1 and member_id = $2", [cls, m, v]);
  const visits = async (m) => (await as(A, "select checked_in_at from attendances where member_id = $1 order by checked_in_at", [m])).map((r) => r.checked_in_at.toISOString());

  // 출석 없는 날: 수업 시작 시각으로 1건. 해제·재체크해도 1건, 해제해도 남는다
  const m1 = await newMember("참석1");
  const c1 = await newClass("2026-11-02T19:00:00+09:00");
  await book(c1, m1);
  await attend(c1, m1, true);
  await attend(c1, m1, false);
  await attend(c1, m1, true);
  assert.deepEqual(await visits(m1), ["2026-11-02T10:00:00.000Z"]);

  // 같은 KST 날짜 오전에 이미 출석 → 새로 만들지 않음 (KST 00:30 = 전날 15:30Z도 같은 날)
  const m2 = await newMember("참석2");
  await as(A, "insert into attendances (gym_id, member_id, checked_in_at) values ($1, $2, '2026-11-03T00:30:00+09:00')", [gymA, m2]);
  const c2 = await newClass("2026-11-03T19:00:00+09:00");
  await book(c2, m2);
  await attend(c2, m2, true);
  assert.equal((await visits(m2)).length, 1);

  // 정지 회원: 참석 체크는 성공, 출석은 건너뜀
  const m3 = await newMember("참석3");
  const c3 = await newClass("2026-11-04T19:00:00+09:00");
  await book(c3, m3);
  await as(A, "update members set status = 'paused' where id = $1", [m3]);
  await attend(c3, m3, true);
  assert.equal((await as(A, "select attended from class_bookings where class_id = $1", [c3]))[0].attended, true);
  assert.equal((await visits(m3)).length, 0);

  // 시작 전 수업: 참석은 켜지지만 출석은 만들지 않는다 (미래 출석이 "오늘 출석"에 잡히지 않게)
  const m4 = await newMember("참석4");
  const c4 = await newClass(new Date(Date.now() + 7 * 864e5).toISOString());
  await book(c4, m4);
  await attend(c4, m4, true);
  assert.equal((await visits(m4)).length, 0);

  // 처음부터 attended=true로 넣어도 같은 규칙, 한 문장 여러 행(전원 참석)도 회원마다 따로 판단
  const m5 = await newMember("참석5");
  const m6 = await newMember("참석6");
  const c5 = await newClass("2026-11-05T19:00:00+09:00");
  await as(A, "insert into class_bookings (gym_id, class_id, member_id, attended) values ($1, $2, $3, true)", [gymA, c5, m5]);
  assert.deepEqual(await visits(m5), ["2026-11-05T10:00:00.000Z"]);
  await book(c5, m6);
  await as(A, "update class_bookings set attended = true where class_id = $1 and attended = false", [c5]);
  assert.equal((await visits(m6)).length, 1);
});

test("나중에 추가되는 테이블도 익명에게 열리지 않는다", async () => {
  await db.exec("create table public.later (id int)");
  await assert.rejects(as(null, "select * from later"), /permission denied/);
});

test("정지·만료 회원은 출석할 수 없다", async () => {
  const m = (await one(A, "insert into members (gym_id, name, status) values ($1, '정지회원', 'paused') returning id", [gymA])).id;
  await assert.rejects(as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, m]), /활성 회원만/);
});

test("전화번호는 숫자만 저장되고 체육관 안에서 중복될 수 없다", async () => {
  const m = await one(A, "insert into members (gym_id, name, phone) values ($1, '최지우', '010-1111-2222') returning phone", [gymA]);
  assert.equal(m.phone, "01011112222");
  assert.equal((await one(A, "insert into members (gym_id, name, phone) values ($1, '번호없음', ' - ') returning phone", [gymA])).phone, null);
  await assert.rejects(as(A, "insert into members (gym_id, name, phone) values ($1, '중복', '01011112222')", [gymA]), /duplicate key/);
  await as(B, "insert into members (gym_id, name, phone) values ($1, '다른짐', '01011112222')", [gymB]); // 다른 체육관은 허용
});

test("이용권: 다른 체육관 회원에게 만들 수 없고, 다른 체육관 이용권은 보이지 않는다", async () => {
  const ins = "insert into memberships (gym_id, member_id, name, starts_on, ends_on) values ($1, $2, '3개월권', '2026-12-01', '2027-02-28') returning id";
  await assert.rejects(as(A, ins, [gymA, memberB]), /foreign key/);
  await assert.rejects(as(A, ins, [gymB, memberB]), /row-level security/);
  await as(B, ins, [gymB, memberB]);
  assert.equal((await as(A, "select * from memberships where member_id = $1", [memberB])).length, 0);
  await as(A, "delete from memberships where member_id = $1", [memberB]);
  assert.equal((await as(B, "select * from memberships where member_id = $1", [memberB])).length, 1);
});

test("이용권: 종료일이 시작일보다 빠를 수 없고, 다른 회원으로 옮길 수 없다", async () => {
  const ins = "insert into memberships (gym_id, member_id, name, starts_on, ends_on) values ($1, $2, '1개월권', $3, $4) returning id";
  await assert.rejects(as(A, ins, [gymA, memberA, "2026-12-10", "2026-12-09"]), { code: "23514" });
  const id = (await one(A, ins, [gymA, memberA, "2026-12-10", "2026-12-10"])).id; // 하루짜리는 허용
  const other = (await one(A, "insert into members (gym_id, name) values ($1, '이동대상') returning id", [gymA])).id;
  await assert.rejects(as(A, "update memberships set member_id = $1 where id = $2", [other, id]), /permission denied/);
  await as(A, "update memberships set ends_on = '2027-01-09', memo = '연장' where id = $1", [id]);
});

test("이용권이 없어도 활성 회원은 출석할 수 있다 (경고만, PRD D-2)", async () => {
  const m = (await one(A, "insert into members (gym_id, name) values ($1, '이용권없음') returning id", [gymA])).id;
  await as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, m]);
});

test("회원 삭제 시 출석·예약·이용권이 함께 지워진다", async () => {
  await as(A, "delete from members where id = $1", [memberA]);
  assert.equal((await as(A, "select * from attendances where member_id = $1", [memberA])).length, 0);
  assert.equal((await as(A, "select * from class_bookings where member_id = $1", [memberA])).length, 0);
  assert.equal((await as(A, "select * from memberships where member_id = $1", [memberA])).length, 0);
});
