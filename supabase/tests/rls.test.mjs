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
  await assert.rejects(as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, m2]), /정원이 가득/);

  // 다른 수업 예약의 class_id를 바꿔 정원을 우회할 수 없다 (참석 여부만 수정 가능)
  const open = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '요가', now()) returning id", [gymA])).id;
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, open, m2]);
  await assert.rejects(as(A, "update class_bookings set class_id = $1 where class_id = $2", [cls, open]), /permission denied/);
  await as(A, "update class_bookings set attended = true where class_id = $1", [open]);
});

test("나중에 추가되는 테이블도 익명에게 열리지 않는다", async () => {
  await db.exec("create table public.later (id int)");
  await assert.rejects(as(null, "select * from later"), /permission denied/);
});

test("회원 삭제 시 출석·예약이 함께 지워진다", async () => {
  await as(A, "delete from members where id = $1", [memberA]);
  assert.equal((await as(A, "select * from attendances where member_id = $1", [memberA])).length, 0);
  assert.equal((await as(A, "select * from class_bookings where member_id = $1", [memberA])).length, 0);
});
