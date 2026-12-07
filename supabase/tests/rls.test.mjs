// 마이그레이션을 인메모리 Postgres(PGlite)에 적용해 테넌트 격리·정원 제한을 검증한다.
// 실행: npm run test:db
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { passState } from "../../lib/membership.ts";

const dir = new URL("../migrations/", import.meta.url);
const db = new PGlite();

// Supabase가 제공하는 auth 스키마·역할의 최소 스텁
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, encrypted_password text, phone text unique, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth, public to anon, authenticated;
  -- Supabase 기본값: public에 새로 만든 테이블·함수는 anon/authenticated에 전체 권한
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`);
for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
// 테스트 전용: 관리자 권한(sys)으로 직접 넣는 회원 기록에 계정을 만들어 붙인다.
// 실제로는 회원 기록이 add_member_by_code로만 생기고 계정이 반드시 있다 (20261207100000)
await db.exec(`
  create function test_member_user() returns trigger language plpgsql as $$
  begin
    if new.user_id is null and current_user not in ('authenticated', 'anon') then
      new.user_id := gen_random_uuid();
      insert into auth.users (id) values (new.user_id);
    end if;
    return new;
  end $$;
  create trigger a_test_member_user before insert on public.members for each row execute function test_member_user();
  -- 테스트 전용: 상품 없이 넣는 이용권에는 "입장 · 횟수 제한 없음" 상품을 만들어 붙인다.
  -- 실제로는 이용권이 반드시 상품에서 발급된다 (20261207150000). definer라 다른 체육관 거부 검사는 이용권 insert가 맡는다
  create function test_membership_product() returns trigger language plpgsql security definer as $$
  begin
    if new.product_id is null then
      insert into public.pass_products (gym_id, name, duration_days)
      values (new.gym_id, coalesce(new.name, '테스트권'), 30) returning id into new.product_id;
    end if;
    return new;
  end $$;
  create trigger a_test_membership_product before insert on public.memberships for each row execute function test_membership_product();
  -- 테스트 전용: 수업(course) 없이 넣는 일정에는 같은 값의 수업을 만들어 붙인다 (이름 순서상 classes_course보다 먼저).
  -- 실제로는 일정이 반드시 수업에서 나온다 (20261208000000). definer라 권한 검사는 일정 insert의 RLS가 맡는다
  create function test_class_course() returns trigger language plpgsql security definer as $$
  begin
    if new.course_id is null then
      insert into public.courses (gym_id, title, kind, instructor_id, duration_min, capacity)
      values (new.gym_id, new.title, coalesce(new.kind, 'group'), new.instructor_id, coalesce(new.duration_min, 50), new.capacity)
      returning id into new.course_id;
    end if;
    return new;
  end $$;
  create trigger a_test_class_course before insert on public.classes for each row execute function test_class_course();
`);
// 관리자 권한(RLS 없이)으로 실행: 테스트 데이터 준비용
const sys = async (sql, params) => (await db.query(sql, params)).rows;
const sysOne = async (...a) => (await sys(...a))[0];
// 그 회원 이용권의 상품을 그 체육관의 모든 수업에 연결한다 (회원 셀프 예약은 수업이 받는 상품만 쓴다)
const linkPasses = (memberId) =>
  sys("insert into course_pass_products (course_id, product_id, gym_id) select c.id, m.product_id, c.gym_id from courses c join memberships m on m.gym_id = c.gym_id where m.member_id = $1 on conflict do nothing", [memberId]);

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
await db.exec(`insert into auth.users values ('${A}'), ('${B}')`);

// 카카오로 로그인한 회원 계정 (JWT app_metadata.provider = 'kakao'). 나머지는 이메일 계정
const KAKAO = new Set();
// 익명 로그인 계정 (키오스크 기기, JWT is_anonymous = true)
const ANON = new Set();
// 지정한 사용자로 쿼리 실행 (null = 익명)
async function as(user, sql, params) {
  const claims = JSON.stringify({
    sub: user,
    is_anonymous: ANON.has(user),
    app_metadata: { provider: KAKAO.has(user) ? "kakao" : ANON.has(user) ? "anonymous" : "email" },
  });
  await db.exec(
    user
      ? `set role authenticated; set request.jwt.claim.sub = '${user}'; set request.jwt.claims = '${claims}'`
      : `set role anon; reset request.jwt.claim.sub; reset request.jwt.claims`,
  );
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const one = async (...a) => (await as(...a))[0];

const gymA = (await one(A, "select public.create_gym('A짐') as id")).id;
const gymB = (await one(B, "select public.create_gym('B짐') as id")).id;
const memberA = (await sysOne("insert into members (gym_id, name) values ($1, '김철수') returning id", [gymA])).id;
const memberB = (await sysOne("insert into members (gym_id, name) values ($1, '이영희') returning id", [gymB])).id;

test("다른 체육관 회원은 보이지 않는다", async () => {
  assert.deepEqual((await as(A, "select name from members")).map((r) => r.name), ["김철수"]);
  assert.equal((await as(A, "select * from gyms")).length, 1);
});

test("다른 체육관에 회원을 넣을 수 없다", async () => {
  await assert.rejects(as(A, "insert into members (gym_id, name) values ($1, 'x')", [gymB]), { code: "42501" });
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

test("체육관 대표 번호·주소는 create_gym 인자로 저장되고, 빈 값은 null", async () => {
  await as(A, "select public.create_gym('연락처짐', '021234567', '서울 강남구 테헤란로 1', ' ')");
  const g = await sysOne("select phone, address, address_detail from gyms where name = '연락처짐'");
  assert.deepEqual(g, { phone: "021234567", address: "서울 강남구 테헤란로 1", address_detail: null });
  assert.equal((await sysOne("select phone from gyms where id = $1", [gymA])).phone, null); // 이름만 넘기는 호출(/onboarding)
});

test("익명 사용자는 아무것도 읽을 수 없다", async () => {
  await assert.rejects(as(null, "select * from members"), /permission denied/);
  await assert.rejects(as(null, "select public.create_gym('x')"), /permission denied/);
});

test("수업 정원을 넘겨 예약할 수 없다", async () => {
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at, capacity) values ($1, '스피닝', now(), 1) returning id", [gymA])).id;
  const m2 = (await sysOne("insert into members (gym_id, name) values ($1, '박민수') returning id", [gymA])).id;
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, memberA]);
  await assert.rejects(as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, m2]), { code: "CLS01" });

  // 다른 수업 예약의 class_id를 바꿔 정원을 우회할 수 없다 (참석 여부만 수정 가능)
  const open = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '요가', now()) returning id", [gymA])).id;
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, open, m2]);
  await assert.rejects(as(A, "update class_bookings set class_id = $1 where class_id = $2", [cls, open]), /permission denied/);
  await as(A, "update class_bookings set attended = true where class_id = $1", [open]);
});

test("수업 정원을 현재 예약 인원보다 줄일 수 없다", async () => {
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at, capacity) values ($1, '필라테스', now() + interval '1 hour', 3) returning id", [gymA])).id;
  const m3 = (await sysOne("insert into members (gym_id, name) values ($1, '최지우') returning id", [gymA])).id;
  for (const m of [memberA, m3]) await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, m]);

  // 정원 · 이름은 수업에서 바꾸고, 아직 시작 안 한 일정에 반영된다 (20261208000000). 일정에서는 못 바꾼다
  const course = (await one(A, "select course_id from classes where id = $1", [cls])).course_id;
  await assert.rejects(as(A, "update classes set capacity = 1 where id = $1", [cls]), /permission denied/);
  await assert.rejects(as(A, "update courses set capacity = 1 where id = $1", [course]), { code: "CLS02" });
  await as(A, "update courses set capacity = 2, title = '필라테스 A' where id = $1", [course]); // 예약 인원과 같으면 허용
  await as(A, "update courses set capacity = null where id = $1", [course]); // 무제한
  assert.equal((await one(A, "select title, capacity from classes where id = $1", [cls])).title, "필라테스 A");
});

test("휴강 수업은 예약·참석 체크가 막히고, 되돌리면 다시 된다", async () => {
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '줌바', now()) returning id", [gymA])).id;
  const m = (await sysOne("insert into members (gym_id, name) values ($1, '휴강테스트') returning id", [gymA])).id;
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

  // 예약 기록이 있는 회원은 삭제 자체가 막힌다 (회원 PRD X-1, MEM02). 휴강 수업 예약의 cascade 삭제는 체육관 삭제 때만 생긴다
  await as(A, "update classes set canceled_at = now() where id = $1", [cls]);
  await assert.rejects(as(A, "delete from members where id = $1", [m]), { code: "MEM02" });
  assert.equal((await as(A, "select * from class_bookings where member_id = $1", [m])).length, 1);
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
  const mC = (await sysOne("insert into members (gym_id, name) values ($1, '정우성') returning id", [gymC])).id;
  const cC = (await one(C, "insert into classes (gym_id, title, starts_at) values ($1, '요가', now()) returning id", [gymC])).id;
  await as(C, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymC, cC, mC]);
  await db.query("delete from public.gyms where id = $1", [gymC]); // 예약 기록 있는 회원도 함께 지워진다 (MEM02는 직접 삭제만)
  assert.equal((await db.query("select * from public.classes where id = $1", [cC])).rows.length, 0);
  assert.equal((await db.query("select * from public.members where id = $1", [mC])).rows.length, 0);
});

// 수업 재설계 (20261208000000): 수업(courses) → 반복 규칙(course_schedules) → 일정(classes)
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
const COACH = "00000000-0000-0000-0000-0000000000f6"; // gymA 직원(강사). 아래 반복 테스트들만 쓰고 마지막에 지운다
const course = async (user, title, extra = {}) =>
  (await one(user, "insert into courses (gym_id, title, kind, instructor_id, duration_min, capacity) values ($1, $2, $3, $4, $5, $6) returning id",
    [extra.gym ?? gymA, title, extra.kind ?? "group", extra.instructor ?? null, extra.duration ?? 50, extra.capacity ?? null])).id;
// 오늘(KST) + n일부터 반복
const schedule = async (user, courseId, n, time = "10:00", days = ALL_DAYS, member = null) =>
  (await one(user, "select public.create_schedule($1, public.kst_today() + $2::int, $3, $4, $5) as r", [courseId, n, time, days, member])).r;
const ensure = (user, n) => as(user, "select public.ensure_classes($1, public.kst_today() + $2::int)", [gymA, n]);
const sessions = (sid) => sys("select id, starts_at, (starts_at at time zone 'Asia/Seoul')::time::text as t, ((starts_at at time zone 'Asia/Seoul')::date - public.kst_today()) as d from classes where schedule_id = $1 order by starts_at", [sid]);

test("수업 색: 비우면 수업 수에 따라 돌아가며 정해지고, 1~8 안에서 바꾼다", async () => {
  const before = Number((await sysOne("select count(*) as n from courses where gym_id = $1", [gymA])).n);
  const c1 = await course(A, "색 1");
  const c2 = await course(A, "색 2");
  const color = async (id) => (await sysOne("select color from courses where id = $1", [id])).color;
  assert.equal(await color(c1), (before % 8) + 1);
  assert.equal(await color(c2), ((before + 1) % 8) + 1);
  await as(A, "update courses set color = 5 where id = $1", [c1]);
  assert.equal(await color(c1), 5);
  await assert.rejects(as(A, "update courses set color = 9 where id = $1", [c1]), /check constraint/);
  await sys("delete from courses where id in ($1, $2)", [c1, c2]);
});

test("수업 → 일정: 값을 복사하고, 수업을 고치면 앞으로의 일정에만 반영된다", async () => {
  const co = await course(A, "요가", { duration: 60, capacity: 5 });
  const add = async (at, extra = "") =>
    (await one(A, `insert into classes (gym_id, course_id, starts_at${extra ? ", duration_min" : ""}) values ($1, $2, ${at}${extra}) returning id`, [gymA, co])).id;
  const past = await add("now() - interval '1 day'");
  const next = await add("now() + interval '1 day'");
  const short = await add("now() + interval '2 days'", ", 30"); // 이 일정만 길이를 바꿈
  const row = (id) => sysOne("select title, kind, capacity, duration_min from classes where id = $1", [id]);
  assert.deepEqual(await row(next), { title: "요가", kind: "group", capacity: 5, duration_min: 60 });
  assert.equal((await row(short)).duration_min, 30);

  await as(A, "update courses set title = '요가 A', capacity = 8, duration_min = 70 where id = $1", [co]);
  assert.deepEqual(await row(next), { title: "요가 A", kind: "group", capacity: 8, duration_min: 70 });
  assert.deepEqual(await row(short), { title: "요가 A", kind: "group", capacity: 8, duration_min: 30 }); // 따로 바꾼 길이는 그대로
  assert.deepEqual(await row(past), { title: "요가", kind: "group", capacity: 5, duration_min: 60 }); // 지난 일정은 당시 값

  // 일정에서는 시각 · 길이 · 강사 · 휴강만, 구분은 수업에서도 못 바꾼다
  await as(A, "update classes set starts_at = starts_at + interval '1 hour', duration_min = 45 where id = $1", [next]);
  await assert.rejects(as(A, "update classes set title = '몰래' where id = $1", [next]), /permission denied/);
  await assert.rejects(as(A, "update courses set kind = 'private' where id = $1", [co]), /permission denied/);

  // 일정이 있는 수업은 못 지운다 → 숨김. 숨긴 수업은 일정에 넣을 수 없다
  await assert.rejects(as(A, "delete from courses where id = $1", [co]), { code: "23503" });
  await as(A, "update courses set archived_at = now() where id = $1", [co]);
  await assert.rejects(add("now() + interval '3 days'"), { code: "CLS05" });

  // 다른 체육관: 수업이 안 보이고, 남의 수업으로 일정을 넣을 수 없다
  assert.equal((await as(B, "select * from courses where id = $1", [co])).length, 0);
  await assert.rejects(as(B, "insert into classes (gym_id, course_id, starts_at) values ($1, $2, now())", [gymB, co]), { code: "23503" });
  await assert.rejects(as(B, "insert into courses (gym_id, title) values ($1, '남의 체육관')", [gymA]), /row-level security/);
  await assert.rejects(as(null, "select * from courses"), /permission denied/);
});

test("반복 규칙: 끝 없이 이어 만들고, 두 번 만들지 않으며, 지운 일정은 다시 만들지 않는다", async () => {
  await db.query("insert into auth.users (id) values ($1)", [COACH]);
  await db.query("insert into gym_staff (gym_id, user_id, role, name) values ($1, $2, 'staff', '반복코치')", [gymA, COACH]);
  const co = await course(A, "스피닝");
  const sid = await schedule(A, co, 0, "19:00");
  // 넣자마자 4주 앞까지: 오늘 ~ 오늘+28
  let rows = await sessions(sid);
  assert.deepEqual(rows.map((r) => r.d), Array.from({ length: 29 }, (_, i) => i));
  assert.ok(rows.every((r) => r.t === "19:00:00")); // KST 시각

  await ensure(A, 35);
  await ensure(A, 35); // 다시 불러도 그대로
  await ensure(COACH, 20); // 직원도 부른다. 더 가까운 날짜는 아무것도 안 한다
  assert.equal((await sessions(sid)).length, 36);
  // 지운 일정은 다시 생기지 않는다
  await as(A, "delete from classes where id = $1", [rows[10].id]);
  await ensure(A, 40);
  rows = await sessions(sid);
  assert.equal(rows.length, 40);
  assert.ok(!rows.some((r) => r.d === 10));
  // 한 번에 최대 1년 앞까지
  await ensure(A, 5000);
  assert.equal((await sessions(sid)).at(-1).d, 366);

  // 평일만: 요일이 맞는 날짜에만 생긴다
  const wd = await schedule(A, await course(A, "평일반"), 0, "07:00", [1, 2, 3, 4, 5]);
  const days = await sys("select extract(isodow from starts_at at time zone 'Asia/Seoul')::int as w from classes where schedule_id = $1", [wd]);
  assert.ok(days.length >= 20 && days.every((r) => r.w <= 5));

  // 잘못된 조건 · 권한
  await assert.rejects(schedule(A, co, 0, "19:00", []), { code: "CLS05" });
  await assert.rejects(schedule(A, co, 0, "19:00", [8]), { code: "CLS05" });
  await assert.rejects(schedule(B, co, 0), { code: "23503" }); // 다른 체육관은 수업이 안 보인다
  await assert.rejects(schedule(COACH, co, 0), /row-level security/); // 직원은 자기가 강사인 수업만
  const own = await course(COACH, "코치 수업", { instructor: COACH });
  assert.equal((await sessions(await schedule(COACH, own, 0))).length, 29);
  await assert.rejects(schedule(null, co, 0), /permission denied/);
  await assert.rejects(as(B, "select public.ensure_classes($1, public.kst_today() + 7)", [gymA]), { code: "42501" });
  await assert.rejects(as(A, "select public.generate_classes($1, public.kst_today() + 7)", [gymA]), /permission denied/); // 내부용
  // 숨긴 수업은 더 만들지 않는다
  const hidden = await course(A, "숨길 수업");
  const hs = await schedule(A, hidden, 0);
  await as(A, "update courses set archived_at = now() where id = $1", [hidden]);
  await ensure(A, 60);
  assert.equal((await sessions(hs)).length, 29);
});

test("반복 끝내기 · 바꾸기: 그 뒤의 예약 없는 일정만 지우고, 예약 있는 일정은 남긴다", async () => {
  const co = await course(A, "필라테스 반복");
  const sid = await schedule(A, co, 1); // 내일부터 4주 앞까지: 오늘+1 ~ 오늘+29
  const rows = await sessions(sid);
  assert.equal(rows.length, 29);
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, rows[4].id, memberA]); // 오늘+5
  // 오늘+3부터 끝낸다: 오늘+1 · +2는 남고, 그 뒤는 예약 있는 하나만 남는다
  assert.equal((await one(A, "select public.end_schedule($1, public.kst_today() + 3) as r", [sid])).r, 1);
  assert.deepEqual((await sessions(sid)).map((r) => r.d), [1, 2, 5]);
  await ensure(A, 90); // 끝낸 규칙은 더 만들지 않는다
  assert.equal((await sessions(sid)).length, 3);
  await assert.rejects(as(A, "select public.end_schedule(gen_random_uuid(), public.kst_today())"), { code: "CLS08" });
  await assert.rejects(as(COACH, "select public.end_schedule($1, public.kst_today())", [sid]), { code: "CLS08" }); // 직원은 남의 수업 규칙을 못 끝낸다 (잠글 수 없어 없는 것으로 보인다)
  await assert.rejects(as(B, "select public.end_schedule($1, public.kst_today())", [sid]), { code: "CLS08" }); // 다른 체육관은 안 보인다
});

test("반복 바꾸기 · 개인 수업(PT) 반복: 회원 예약이 함께 들어가고, 끝내면 그 예약도 지운다", async () => {
  // 바꾸기: 오늘+8부터 11:00으로
  const co = await course(A, "시간 바뀌는 수업");
  const sid = await schedule(A, co, 1);
  const sid2 = (await one(A, "select public.replace_schedule($1, public.kst_today() + 8, '11:00', $2) as r", [sid, ALL_DAYS])).r;
  assert.deepEqual((await sessions(sid)).map((r) => [r.d, r.t]), Array.from({ length: 7 }, (_, i) => [i + 1, "10:00:00"]));
  const moved = await sessions(sid2);
  assert.equal(moved[0].d, 8);
  assert.ok(moved.every((r) => r.t === "11:00:00"));

  // PT: 강사 필수 · 정원 1 · 회원 필수, 일정마다 예약
  const P = (await sysOne("insert into pass_products (gym_id, name, total_count, duration_months) values ($1, 'PT 3회권', 3, 6) returning id", [gymA])).id;
  const m = (await sysOne("insert into members (gym_id, name) values ($1, 'PT회원') returning id", [gymA])).id;
  const pass = (await sysOne("insert into memberships (gym_id, member_id, product_id, starts_on) values ($1, $2, $3, public.kst_today()) returning id", [gymA, m, P])).id;
  await assert.rejects(course(A, "PT", { kind: "private" }), { code: "CLS12" });
  const pt = await course(A, "PT", { kind: "private", instructor: COACH, capacity: 5 });
  assert.equal((await sysOne("select capacity from courses where id = $1", [pt])).capacity, 1);
  await as(A, "insert into course_pass_products (gym_id, course_id, product_id) values ($1, $2, $3)", [gymA, pt, P]);
  await assert.rejects(schedule(A, pt, 1, "20:00", ALL_DAYS), { code: "CLS14" });
  const ps = await schedule(A, pt, 1, "20:00", ALL_DAYS, m);
  const booked = await sys("select b.membership_id from classes c join class_bookings b on b.class_id = c.id and b.member_id = $2 where c.schedule_id = $1 order by c.starts_at", [ps, m]);
  assert.equal(booked.length, 29);
  // 3회권: 앞의 3번만 차감하고 나머지는 차감 없이 들어간다
  assert.deepEqual(booked.map((b) => b.membership_id).slice(0, 4), [pass, pass, pass, null]);
  // 끝내면 아직 시작 안 한 일정과 그 회원 예약이 함께 지워진다
  assert.equal((await one(A, "select public.end_schedule($1, public.kst_today() + 3) as r", [ps])).r, 0);
  assert.equal((await sessions(ps)).length, 2);
  // 강사가 빈 개인 수업은 더 만들지 않고, 화면도 막지 않는다
  const ps2 = await schedule(A, pt, 40, "21:00", ALL_DAYS, m);
  await sys("delete from gym_staff where gym_id = $1 and user_id = $2", [gymA, COACH]); // 강사 직원을 지우면 수업의 강사가 빈다
  assert.equal((await sysOne("select instructor_id from courses where id = $1", [pt])).instructor_id, null);
  await ensure(A, 100);
  assert.equal((await sessions(ps2)).at(-1).d, 68);
});

test("수업 참석 체크는 그날 출석이 없을 때만 수업 시각으로 출석을 남긴다", async () => {
  const newMember = async (name) => (await sysOne("insert into members (gym_id, name) values ($1, $2) returning id", [gymA, name])).id;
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
  const m = (await sysOne("insert into members (gym_id, name, status) values ($1, '정지회원', 'paused') returning id", [gymA])).id;
  await assert.rejects(as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, m]), /활성 회원만/);
});

test("전화번호는 숫자만 저장되고 체육관 안에서 중복될 수 없다", async () => {
  const m = await sysOne("insert into members (gym_id, name, phone) values ($1, '최지우', '010-1111-2222') returning phone", [gymA]);
  assert.equal(m.phone, "01011112222");
  assert.equal((await sysOne("insert into members (gym_id, name, phone) values ($1, '번호없음', ' - ') returning phone", [gymA])).phone, null);
  await assert.rejects(sys("insert into members (gym_id, name, phone) values ($1, '중복', '01011112222')", [gymA]), /duplicate key/);
  await sys("insert into members (gym_id, name, phone) values ($1, '다른짐', '01011112222')", [gymB]); // 다른 체육관은 허용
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
  const other = (await sysOne("insert into members (gym_id, name) values ($1, '이동대상') returning id", [gymA])).id;
  await assert.rejects(as(A, "update memberships set member_id = $1 where id = $2", [other, id]), /permission denied/);
  await as(A, "update memberships set ends_on = '2027-01-09', memo = '연장' where id = $1", [id]);
});

test("이용권 판단: SQL(has_valid_pass·pass_ends_on)과 화면용 passState가 같은 결과를 낸다", async () => {
  const today = (await db.query("select public.kst_today()::text as d")).rows[0].d;
  const day = (n) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10);
  const cases = {
    없음: [],
    만료: [[-90, -1]],
    유효: [[-10, 80]],
    오늘끝: [[-30, 0]],
    오늘시작: [[0, 30]],
    예정만: [[3, 33]],
    재등록: [[-25, 5], [6, 95]],
    공백있는재등록: [[-25, 5], [20, 50]],
  };
  for (const [name, ranges] of Object.entries(cases)) {
    const m = (await sysOne("insert into members (gym_id, name) values ($1, $2) returning id", [gymA, "판단" + name])).id;
    const passes = ranges.map(([a, b]) => ({ starts_on: day(a), ends_on: day(b) }));
    for (const p of passes)
      await sys("insert into memberships (gym_id, member_id, name, starts_on, ends_on) values ($1, $2, '권', $3, $4)", [gymA, m, p.starts_on, p.ends_on]);
    const sql = (await db.query("select public.has_valid_pass($1) as valid, public.pass_ends_on($1)::text as ends", [m])).rows[0];
    const ts = passState(passes, today);
    assert.equal(sql.valid, ts.state === "valid" || ts.state === "soon", name);
    assert.equal(sql.ends, ts.endsOn, name);
  }
  // 직원은 (목록 뷰를 위해) 부를 수 있지만 RLS 범위 안에서만: 다른 체육관 회원은 이용권이 안 보인다
  const valid = (await one(A, "select id from members where name = '판단유효'")).id;
  assert.equal((await one(A, "select public.has_valid_pass($1) as v", [valid])).v, true);
  assert.equal((await one(B, "select public.has_valid_pass($1) as v, public.pass_ends_on($1) as e", [valid])).v, false);
  await assert.rejects(as(null, "select public.has_valid_pass($1)", [valid]), /permission denied/);
});

test("회원 목록 뷰: 이용권·마지막 방문·30일 미방문을 계산하고, 다른 체육관은 0행", async () => {
  const today = (await db.query("select public.kst_today()::text as d")).rows[0].d;
  const rows = await as(A, "select name, has_valid_pass, pass_ends_on::text as ends, passes, no_visit_30d, last_visit_at from member_overview where name like '판단%'");
  assert.equal(rows.length, 8);
  for (const r of rows) {
    const ts = passState(r.passes, today); // 뷰의 passes(JSON)로 화면 배지를 계산해도 SQL 판단과 같다
    assert.equal(r.has_valid_pass, ts.state === "valid" || ts.state === "soon", r.name);
    assert.equal(r.ends, ts.endsOn, r.name);
    assert.equal(r.no_visit_30d, true, r.name); // 방문 기록 없음 = 미방문
  }

  const m = (await sysOne("insert into members (gym_id, name) values ($1, '방문회원') returning id", [gymA])).id;
  await as(A, "insert into attendances (gym_id, member_id, checked_in_at) values ($1, $2, now() - interval '40 days')", [gymA, m]);
  assert.equal((await one(A, "select no_visit_30d from member_overview where id = $1", [m])).no_visit_30d, true);
  await as(A, "insert into attendances (gym_id, member_id, checked_in_at) values ($1, $2, now() - interval '2 days')", [gymA, m]);
  const r = await one(A, "select no_visit_30d, last_visit_at from member_overview where id = $1", [m]);
  assert.equal(r.no_visit_30d, false);
  assert.ok(Date.now() - r.last_visit_at.getTime() < 3 * 86_400_000);

  assert.equal((await as(B, "select * from member_overview where gym_id = $1", [gymA])).length, 0);
  await assert.rejects(as(null, "select * from member_overview"), /permission denied/);
});

test("회원 생년월일·성별: 선택 입력, 정해진 값만 저장", async () => {
  const ins = "insert into members (gym_id, name, birth_date, gender) values ($1, $2, $3, $4) returning birth_date::text as b, gender";
  assert.deepEqual(await sysOne(ins, [gymA, "정보있음", "1990-05-17", "female"]), { b: "1990-05-17", gender: "female" });
  assert.deepEqual(await sysOne(ins, [gymA, "정보없음", null, null]), { b: null, gender: null });
  await assert.rejects(sys(ins, [gymA, "성별오류", null, "x"]), { code: "23514" });
  await assert.rejects(sys(ins, [gymA, "생일오류", "1899-12-31", null]), { code: "23514" });
});

test("홀딩: 시작하면 정지, 해제하면 멈춘 일수만큼 유효했던 이용권 모두와 이어지는 재등록 이용권이 밀린다", async () => {
  const today = (await db.query("select public.kst_today()::text as d")).rows[0].d;
  const day = (n) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10);
  const m = (await sysOne("insert into members (gym_id, name) values ($1, '홀딩회원') returning id", [gymA])).id;
  const start = (user, d = null) => one(user, "select public.start_hold($1, $2) as id", [m, d]);
  const end = (user, d = null) => one(user, "select public.end_hold($1, $2) as days", [m, d]);

  await assert.rejects(start(A), { code: "HLD01" }); // 이용권 없음
  const addPass = async (a, b) =>
    (await sysOne("insert into memberships (gym_id, member_id, name, starts_on, ends_on) values ($1, $2, '권', $3, $4) returning id", [gymA, m, day(a), day(b)])).id;
  const cur = await addPass(-10, 20);
  const next = await addPass(21, 50); // 미리 재등록
  const also = await addPass(-6, -2); // 같이 쓰던 이용권 (헬스 + PT): 홀딩 중에 끝나도 멈춘 일수만큼 늘어난다 (20261207230000)
  const passes = async () => (await as(A, "select id, starts_on::text s, ends_on::text e from memberships where member_id = $1", [m])).reduce((o, r) => ({ ...o, [r.id]: [r.s, r.e] }), {});

  await assert.rejects(start(A, day(1)), { code: "HLD04" }); // 미래 시작 불가
  await assert.rejects(start(B), { code: "42501" }); // 다른 체육관
  await start(A, day(-4)); // 늦게 입력: 4일 전부터 홀딩
  assert.equal((await one(A, "select status from members where id = $1", [m])).status, "paused");
  await assert.rejects(start(A), { code: "HLD02" });
  // 홀딩 전에 열어 둔 수정 폼으로 상태를 덮어쓸 수 없다 (상태는 그대로 두고 다른 정보는 수정 가능)
  await assert.rejects(as(A, "update members set status = 'active' where id = $1", [m]), { code: "HLD07" });
  await assert.rejects(as(A, "update members set status = 'inactive' where id = $1", [m]), { code: "HLD07" });
  await as(A, "update members set status = 'paused', memo = '여행' where id = $1", [m]);
  await assert.rejects(as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, m]), { code: "MEM01" }); // 홀딩 중 출석 불가
  await assert.rejects(end(A, day(-5)), { code: "HLD06" }); // 시작일 전 해제 불가
  await assert.rejects(end(A, day(1)), { code: "HLD06" });

  assert.equal((await end(A)).days, 4);
  assert.equal((await one(A, "select status from members where id = $1", [m])).status, "active");
  assert.deepEqual(await passes(), { [cur]: [day(-10), day(24)], [next]: [day(25), day(54)], [also]: [day(-6), day(2)] });
  await assert.rejects(end(A), { code: "HLD05" });
  assert.deepEqual((await as(A, "select starts_on::text s, ends_on::text e from membership_holds where membership_id = $1", [also])).map((h) => [h.s, h.e]), [[day(-4), day(0)]]);
  assert.equal((await as(A, "select 1 from membership_holds where membership_id = $1", [next])).length, 0); // 재등록 이용권은 홀딩 기록 없이 밀리기만

  // 같은 날 시작·해제 = 0일 (실수로 누른 홀딩 취소), 이력은 이용권별로 남는다
  await start(A);
  assert.equal((await end(A)).days, 0);
  assert.deepEqual(await passes(), { [cur]: [day(-10), day(24)], [next]: [day(25), day(54)], [also]: [day(-6), day(2)] });
  const holds = await as(A, "select starts_on::text s, ends_on::text e from membership_holds where membership_id = $1 order by starts_on", [cur]);
  assert.deepEqual(holds.map((h) => [h.s, h.e]), [[day(-4), day(0)], [day(0), day(0)]]);

  // 정지·탈퇴 회원은 홀딩 불가, 홀딩 기록은 RPC로만 바뀌고 다른 체육관에는 안 보인다
  await as(A, "update members set status = 'inactive' where id = $1", [m]);
  await assert.rejects(start(A), { code: "HLD03" });
  await assert.rejects(as(A, "insert into membership_holds (gym_id, membership_id, starts_on) values ($1, $2, $3)", [gymA, cur, today]), /permission denied/);
  await assert.rejects(as(A, "update membership_holds set ends_on = null where membership_id = $1", [cur]), /permission denied/);
  assert.equal((await as(B, "select * from membership_holds")).length, 0);
  await assert.rejects(as(null, "select public.start_hold($1, null)", [m]), /permission denied/);
});

test("이용권이 없어도 직원 화면에서는 활성 회원 출석이 된다 (PRD D-2 개정: 직원은 경고만)", async () => {
  const m = (await sysOne("insert into members (gym_id, name) values ($1, '이용권없음') returning id", [gymA])).id;
  await as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, m]);
});

test("기록 있는 회원은 삭제할 수 없고(MEM02, 탈퇴로 유도), 기록 없는 회원은 삭제된다 (회원 PRD X-1·X-2)", async () => {
  const add = async (name) => (await sysOne("insert into members (gym_id, name) values ($1, $2) returning id", [gymA, name])).id;
  const del = (id) => as(A, "delete from members where id = $1", [id]);
  const exists = async (id) => (await as(A, "select 1 from members where id = $1", [id])).length === 1;

  const visited = await add("출석만");
  await as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, visited]);
  const passed = await add("이용권만");
  await sys("insert into memberships (gym_id, member_id, name, starts_on, ends_on) values ($1, $2, '권', '2026-01-01', '2026-01-31')", [gymA, passed]);
  const booked = await add("예약만");
  const cls = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '삭제보호', now() + interval '1 day') returning id", [gymA])).id;
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, booked]);
  for (const id of [visited, passed, booked, memberA]) {
    await assert.rejects(del(id), { code: "MEM02" });
    assert.ok(await exists(id));
  }
  await as(A, "update members set status = 'inactive' where id = $1", [visited]); // 대신 탈퇴

  // 잘못 추가한 회원: 기록이 없으면 삭제된다
  const wrong = await add("잘못등록");
  await del(wrong);
  assert.equal(await exists(wrong), false);

  // 기록을 먼저 지우면 삭제할 수 있다 (이용권 삭제 → 회원 삭제)
  await as(A, "delete from memberships where member_id = $1", [passed]);
  await del(passed);
  assert.equal(await exists(passed), false);
});

// 직원·키오스크 소속 (PRD 회원용 화면 M1) ---------------------------------
const K = "00000000-0000-0000-0000-0000000000a1"; // gymA 키오스크
const S = "00000000-0000-0000-0000-0000000000a2"; // gymA 직원
const X = "00000000-0000-0000-0000-0000000000a3"; // 어디에도 속하지 않은 계정

// 직원 계정은 대표가 관리자 API로 만들고(app/admin/staff/actions.ts), 키오스크는 기기 연결 코드로 붙는다. 여기서는 소속만 바로 넣는다
test("직원·키오스크 목록은 owner만 보고, 초대 코드는 없앴다", async () => {
  // 테스트 안에서 넣는다: 최상위 await는 앞 테스트(역할 전환 중)와 겹칠 수 있다
  await db.query("insert into auth.users values ($1, 'kiosk@a.test'), ($2, 's@a.test'), ($3, 'x@a.test')", [K, S, X]);
  await db.query("insert into gym_staff (gym_id, user_id, role) values ($1, $2, 'kiosk'), ($1, $3, 'staff')", [gymA, K, S]);
  const staff = await as(A, "select email, role from public.gym_staff_list()");
  assert.deepEqual(staff.map((r) => r.role).sort(), ["kiosk", "owner", "staff"]);
  assert.equal((await as(S, "select * from public.gym_staff_list()")).length, 0);
  await assert.rejects(as(A, "select public.create_invite('staff')"), /does not exist/);
  await assert.rejects(as(X, "select public.redeem_invite('ABCD2345')"), /does not exist/);
});

test("체육관 정보는 그 체육관 대표만 고친다 (직원·키오스크·다른 체육관은 0행)", async () => {
  await as(A, "update gyms set phone = '0211112222', address = '서울 중구 세종대로 1' where id = $1", [gymA]);
  for (const u of [S, K, B]) await as(u, "update gyms set phone = '0299999999' where id = $1", [gymA]);
  assert.deepEqual(await sysOne("select phone, address from gyms where id = $1", [gymA]), { phone: "0211112222", address: "서울 중구 세종대로 1" });
  await assert.rejects(as(A, "update gyms set created_at = now() where id = $1", [gymA]), /permission denied/);
});

test("키오스크는 업무 테이블을 읽거나 쓸 수 없고, 직원은 읽기만 한다", async () => {
  for (const t of ["members", "attendances", "classes", "class_bookings", "memberships", "member_overview", "courses", "course_schedules", "course_pass_products"])
    assert.equal((await as(K, `select * from ${t}`)).length, 0, t);
  await assert.rejects(as(K, "insert into members (gym_id, name) values ($1, '몰래')", [gymA]), { code: "42501" });
  await assert.rejects(as(K, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, memberA]), /row-level security/);
  assert.equal((await one(K, "select name from gyms")).name, "A짐"); // 화면 표시용 체육관 이름만
  // invoker RPC도 RLS에 막힌다, 체육관 생성도 불가
  await assert.rejects(
    as(K, "insert into courses (gym_id, title) values ($1, '몰래')", [gymA]),
    /row-level security/,
  );
  await assert.rejects(as(K, "select public.create_gym('키오스크짐')"), { code: "42501" });
  // 직원(staff)은 읽기 전용: 읽기는 되고, 쓰기는 테이블 · 쓰기 RPC 모두 막힌다 (can_write = 대표만)
  for (const t of ["members", "attendances", "classes", "memberships", "member_overview"])
    assert.ok((await as(S, `select * from ${t}`)).length > 0, t);
  await assert.rejects(as(S, "insert into members (gym_id, name) values ($1, '직원등록')", [gymA]), { code: "42501" });
  await assert.rejects(as(S, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, memberA]), /row-level security/);
  await as(S, "update members set name = 'hacked' where id = $1", [memberA]);
  await as(S, "delete from attendances where gym_id = $1", [gymA]);
  assert.equal((await one(A, "select name from members where id = $1", [memberA])).name, "김철수");
  assert.ok((await as(A, "select id from attendances where gym_id = $1", [gymA])).length > 0);
  await assert.rejects(
    as(S, "insert into courses (gym_id, title) values ($1, '직원수업')", [gymA]), // 강사가 본인이 아니면 못 만든다
    /row-level security/,
  );
  await assert.rejects(as(S, "select public.start_hold($1, null)", [memberA]), { code: "42501" });
  await assert.rejects(as(S, "select public.end_hold($1, null)", [memberA]), { code: "42501" });
  await assert.rejects(as(S, "select * from public.add_member_by_code('ABCD2345', '직원추가', null, null, null)"), { code: "42501" });
  await assert.rejects(as(S, "select * from public.member_code_lookup('ABCD2345')"), { code: "42501" });
  assert.equal(await one(A, "select public.can_write($1) as w", [gymA]).then((r) => r.w), true);
  assert.equal(await one(S, "select public.can_write($1) as w", [gymA]).then((r) => r.w), false);
  assert.equal(await one(A, "select public.can_write($1) as w", [gymB]).then((r) => r.w), false);
});

test("키오스크 출석: 뒷자리로 가린 이름을 찾고, 하루 1건, 정지 회원·이용권 없음·다른 체육관은 거부", async () => {
  const add = async (name, phone, gym = gymA) =>
    (await sysOne("insert into members (gym_id, name, phone) values ($1, $2, $3) returning id", [gym, name, phone])).id;
  const m1 = await add("김민수", "010-1111-7777");
  const m2 = await add("남궁민수", "01022227777");
  const paused = await add("박정지", "01033337777");
  await as(A, "update members set status = 'paused' where id = $1", [paused]);
  await add("이다른", "01044447777", gymB);
  const pass = (m) => // 어제~30일 뒤: 오늘 유효
    sys("insert into memberships (gym_id, member_id, name, starts_on, ends_on) select $1, $2, '권', d - 1, d + 30 from (select (now() at time zone 'Asia/Seoul')::date d) t", [gymA, m]);
  await pass(m1);

  const found = await as(K, "select * from public.kiosk_find('7777')");
  assert.deepEqual(found.map((r) => r.masked_name), ["김*수", "남**수", "박*지"]); // 다른 체육관 회원 없음, 실명·번호 없음
  assert.deepEqual(Object.keys(found[0]).sort(), ["masked_name", "member_id"]);
  assert.equal((await as(K, "select * from public.kiosk_find('0000')")).length, 0);
  await assert.rejects(as(K, "select * from public.kiosk_find('77a7')"), { code: "KSK01" });
  await assert.rejects(as(S, "select * from public.kiosk_find('7777')"), { code: "42501" }); // 키오스크 계정만
  await assert.rejects(as(X, "select * from public.kiosk_find('7777')"), { code: "42501" });

  assert.equal((await one(K, "select public.kiosk_check_in($1) as r", [m1])).r, "checked_in");
  assert.equal((await one(K, "select public.kiosk_check_in($1) as r", [m1])).r, "already");
  assert.equal((await as(A, "select * from attendances where member_id = $1", [m1])).length, 1);
  // 직원이 이미 오늘 출석을 넣었어도 already
  await as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, m2]);
  assert.equal((await one(K, "select public.kiosk_check_in($1) as r", [m2])).r, "already");
  await assert.rejects(as(K, "select public.kiosk_check_in($1)", [paused]), { code: "MEM01" });
  await pass(paused);
  await assert.rejects(as(K, "select public.kiosk_check_in($1)", [paused]), { code: "MEM01" }); // 이용권이 있어도 상태가 먼저

  // 유효 이용권이 없으면 MEM03 (PRD D-2 개정). 만료·예정만 있어도 거부, 직원은 같은 회원을 출석시킬 수 있다
  const noPass = await add("최없음", "01055557777");
  await assert.rejects(as(K, "select public.kiosk_check_in($1)", [noPass]), { code: "MEM03" });
  await sys("insert into memberships (gym_id, member_id, name, starts_on, ends_on) values ($1, $2, '예정', (now() at time zone 'Asia/Seoul')::date + 1, (now() at time zone 'Asia/Seoul')::date + 30)", [gymA, noPass]);
  await assert.rejects(as(K, "select public.kiosk_check_in($1)", [noPass]), { code: "MEM03" });
  await as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, noPass]);
  await assert.rejects(as(K, "select public.kiosk_check_in($1)", [memberB]), { code: "KSK02" });
});

test("owner가 키오스크를 해제하면 더 이상 쓸 수 없고, owner는 해제되지 않는다", async () => {
  await assert.rejects(as(S, "select public.remove_gym_staff($1)", [K]), { code: "42501" }); // 직원은 해제 불가
  await as(A, "select public.remove_gym_staff($1)", [A]); // owner 자신은 지워지지 않음
  assert.equal((await as(A, "select * from public.gym_staff_list() where role = 'owner'")).length, 1);
  await as(A, "select public.remove_gym_staff($1)", [K]);
  await assert.rejects(as(K, "select * from public.kiosk_find('7777')"), { code: "42501" });
});

// 회원 연결 (PRD 회원용 화면 M2) ----------------------------------------
const M1 = "00000000-0000-0000-0000-0000000000b1"; // 카카오 회원 계정
const M2 = "00000000-0000-0000-0000-0000000000b2";
KAKAO.add(M1).add(M2);

test("회원 코드: 휴대폰 번호가 있는 회원만 코드를 받고, 대표가 확인 후 추가하면 번호가 복사되고 코드는 1회용", async () => {
  // 테스트 안에서 넣는다: 최상위 await는 앞 테스트(역할 전환 중)와 겹칠 수 있다
  await sys("insert into auth.users (id, raw_user_meta_data) values ($1, '{\"name\": \"카톡닉\"}'), ($2, null)", [M1, M2]); // 이메일 없는 카카오 계정
  const request = async (user) => (await one(user, "select * from public.member_request_code()")).code;
  const lookup = (user, c) => one(user, "select * from public.member_code_lookup($1)", [c]);
  const addBy = async (user, c, name = "연결회원") => one(user, "select * from public.add_member_by_code($1, $2, '1990-01-02', 'female', ' 메모 ')", [c, name]);

  // 번호가 없으면 코드를 받을 수 없다 (POC: 번호는 서버가 관리자 키로 auth.users.phone에 넣는다)
  await assert.rejects(as(M1, "select * from public.member_request_code()"), { code: "MCD04" });
  await sys("update auth.users set phone = '821055550001' where id = $1", [M1]);
  // 회원(카카오) 계정만: 직원 · 소속 없는 이메일 계정은 불가
  await assert.rejects(as(S, "select * from public.member_request_code()"), { code: "42501" });
  await assert.rejects(as(X, "select * from public.member_request_code()"), { code: "42501" });

  const first = await request(M1);
  const c = await request(M1); // 다시 받으면 이전 코드는 무효
  assert.match(c, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal((await lookup(A, first)).result, "MCD01");
  // 회원 · 직원 · 다른 체육관 직원은 확인 · 추가 불가 (대표만)
  await assert.rejects(as(M1, "select * from public.member_code_lookup($1)", [c]), { code: "42501" });
  await assert.rejects(as(S, "select * from public.add_member_by_code($1, 'x', null, null, null)", [c]), { code: "42501" });
  // 코드 표는 직접 읽을 수 없다
  await assert.rejects(as(A, "select * from member_codes"), /permission denied/);

  // 확인: 닉네임 · 번호 뒷자리, 코드는 쓰지 않는다
  assert.deepEqual({ ...(await lookup(A, c.toLowerCase())) }, { result: "ok", nickname: "카톡닉", phone_tail: "0001" });
  const added = await addBy(A, c);
  assert.equal(added.result, "ok");
  const row = await one(A, "select name, phone, birth_date::text as b, gender, memo, user_id from members where id = $1", [added.member_id]);
  assert.deepEqual({ ...row }, { name: "연결회원", phone: "01055550001", b: "1990-01-02", gender: "female", memo: "메모", user_id: M1 });
  assert.equal((await lookup(A, c)).result, "MCD01"); // 1회용

  assert.deepEqual(
    (await as(M1, "select gym_name, name, status from public.my_member_links()")).map((r) => [r.gym_name, r.name, r.status]),
    [["A짐", "연결회원", "active"]],
  );
  assert.equal((await as(M2, "select * from public.my_member_links()")).length, 0);
  for (const t of ["members", "attendances", "classes", "class_bookings", "memberships"])
    assert.equal((await as(M1, `select * from ${t}`)).length, 0, t);

  // 같은 체육관에 두 번은 안 된다, 다른 체육관은 된다
  assert.equal((await addBy(A, await request(M1), "두번째")).result, "MCD02");
  assert.equal((await addBy(B, await request(M1), "B회원")).result, "ok");
  assert.equal((await as(M1, "select * from public.my_member_links()")).length, 2);

  // 대표도 회원 기록을 직접 만들거나 계정 · 번호를 바꿀 수 없다 (회원 코드로만, 번호는 계정 것)
  await assert.rejects(as(A, "insert into members (gym_id, name, user_id) values ($1, '직접', $2)", [gymA, M2]), { code: "42501" });
  await assert.rejects(as(A, "update members set user_id = $2 where id = $1", [added.member_id, M2]), { code: "42501" });
  await assert.rejects(as(A, "update members set phone = '01099990000' where id = $1", [added.member_id]), { code: "42501" });
  await as(A, "update members set memo = '새 메모', name = '실명' where id = $1", [added.member_id]); // 다른 컬럼은 그대로
  await assert.rejects(as(A, "select public.random_code()"), /permission denied/);
  await assert.rejects(as(A, "select public.local_phone('821012345678')"), /permission denied/);
});

test("회원 코드: 만료·시도 초과·키오스크, 카카오 계정은 체육관 생성 불가", async () => {
  await sys("update auth.users set phone = '821055550002' where id = $1", [M2]);
  const c = (await one(M2, "select * from public.member_request_code()")).code;
  await sys("update member_codes set expires_at = now() - interval '1 second' where code = $1", [c]);
  assert.equal((await one(A, "select * from public.member_code_lookup($1)", [c])).result, "MCD01"); // 만료

  // 키오스크는 회원을 추가할 수 없다
  const K2 = "00000000-0000-0000-0000-0000000000a4";
  await sys("insert into auth.users values ($1, 'kiosk2@a.test')", [K2]);
  await sys("insert into gym_staff (gym_id, user_id, role) values ($1, $2, 'kiosk')", [gymA, K2]);
  await assert.rejects(as(K2, "select * from public.member_code_lookup($1)", [c]), { code: "42501" });

  // 카카오 계정은 체육관을 만들 수 없다
  await assert.rejects(as(M2, "select public.create_gym('회원짐')"), { code: "42501" });

  // 틀린 코드는 1시간 10회 (invite_attempts, 키오스크 승인과 함께 센다): A는 앞에서 3번 틀렸다
  for (let i = 0; i < 7; i++) assert.equal((await one(A, "select * from public.member_code_lookup($1)", ["WRONG" + i])).result, "MCD01");
  const fresh = (await one(M2, "select * from public.member_request_code()")).code;
  assert.equal((await one(A, "select * from public.add_member_by_code($1, '초과', null, null, null)", [fresh])).result, "MCD03");
  await sys("delete from invite_attempts where user_id = $1", [A]); // 뒤의 키오스크 승인 테스트가 시도 횟수를 새로 센다
});

// 회원 시간표·예약 (PRD 회원용 화면 M3) ---------------------------------
test("회원 예약: 남은 자리만 보이고, 시작 전·2주 안·유효 이용권·활성 회원만 예약·취소", async () => {
  const M3 = "00000000-0000-0000-0000-0000000000b3";
  KAKAO.add(M3);
  await db.query("insert into auth.users values ($1, null)", [M3]);
  const me = (await sysOne("insert into members (gym_id, name, user_id) values ($1, '예약회원', $2) returning id", [gymA, M3])).id;
  const other = (await sysOne("insert into members (gym_id, name) values ($1, '다른예약자') returning id", [gymA])).id;

  const at = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
  const cls = async (h, cap = null) =>
    (await one(A, "insert into classes (gym_id, title, instructor, starts_at, capacity) values ($1, '회원수업', '강사', $2, $3) returning id", [gymA, at(h), cap])).id;
  const book = (c, user = M3) => as(user, "select public.member_book($1)", [c]);
  const cancel = (c, user = M3) => as(user, "select public.member_cancel($1)", [c]);

  const soon = await cls(24, 2);
  const past = await cls(-1);
  const far = await cls(24 * 15);
  const full = await cls(48, 1);
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, full, other]);
  const off = await cls(72);
  await as(A, "update classes set canceled_at = now() where id = $1", [off]);

  // 이용권이 없으면 MEM03 (직원은 같은 회원을 예약할 수 있다)
  await assert.rejects(book(soon), { code: "MEM03" });
  await sys("insert into memberships (gym_id, member_id, name, starts_on, ends_on) select $1, $2, '권', d - 1, d + 30 from (select (now() at time zone 'Asia/Seoul')::date d) t", [gymA, me]);
  await linkPasses(me);

  await book(soon);
  await book(soon); // 두 번 눌러도 1건
  assert.equal((await as(A, "select * from class_bookings where class_id = $1", [soon])).length, 1);
  await assert.rejects(book(past), { code: "CLS09" });
  await assert.rejects(book(far), { code: "CLS10" });
  await assert.rejects(book(full), { code: "CLS01" });
  await assert.rejects(book(off), { code: "CLS03" });
  await assert.rejects(book(memberB), { code: "42501" }); // 없는 수업 id
  const clsB = (await one(B, "insert into classes (gym_id, title, starts_at) values ($1, 'B수업', $2) returning id", [gymB, at(24)])).id;
  await assert.rejects(book(clsB), { code: "42501" }); // 연결되지 않은 체육관

  // 시간표: 인원 수와 내 예약 여부만, 다른 체육관·연결 안 된 계정은 거부
  const rows = await as(M3, "select * from public.member_classes($1, now() - interval '2 hours', now() + interval '20 days')", [gymA]);
  const row = (id) => rows.find((r) => r.id === id);
  assert.deepEqual([row(soon).booked, row(soon).mine, row(full).booked, row(full).mine, row(off).canceled], [1, true, 1, false, true]);
  assert.deepEqual(Object.keys(row(soon)).sort(), ["booked", "canceled", "capacity", "duration_min", "id", "instructor", "kind", "mine", "pass", "starts_at", "title"]);
  await assert.rejects(as(M3, "select * from public.member_classes($1, now(), now() + interval '7 days')", [gymB]), { code: "42501" });
  await assert.rejects(as(M2, "select * from public.member_classes($1, now(), now() + interval '7 days')", [gymA]), { code: "42501" });
  await assert.rejects(as(M3, "select * from public.member_classes($1, now(), now() + interval '60 days')", [gymA]), { code: "22023" });
  await assert.rejects(as(M3, "select * from public.member_classes($1, now() - interval '30 days', now())", [gymA]), { code: "22023" }); // 지난 기록은 M4 member_record로
  await assert.rejects(as(M3, "select public.my_member($1)", [gymA]), { code: "42501" }); // 헬퍼는 직접 못 부른다
  assert.equal((await as(M3, "select * from class_bookings")).length, 0); // 테이블은 RLS로 빈 결과

  // 취소: 시작 전까지, 휴강 수업은 CLS03, 이미 시작한 수업은 CLS09. 남의 예약은 그대로
  await cancel(full);
  assert.equal((await as(A, "select * from class_bookings where class_id = $1", [full])).length, 1);
  await cancel(soon);
  assert.equal((await as(A, "select * from class_bookings where class_id = $1", [soon])).length, 0);
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, past, me]); // 직원 사후 기록
  await assert.rejects(cancel(past), { code: "CLS09" });
  await as(A, "update classes set canceled_at = null where id = $1", [off]);
  await book(off);
  await as(A, "update classes set canceled_at = now() where id = $1", [off]);
  await assert.rejects(cancel(off), { code: "CLS03" });

  // 정지 회원은 MEM01 (이용권이 있어도)
  await as(A, "update members set status = 'paused' where id = $1", [me]);
  await assert.rejects(book(soon), { code: "MEM01" });
  await as(A, "update members set status = 'inactive' where id = $1", [me]);
  await assert.rejects(book(soon), { code: "MEM01" });
});

// 회원 내 기록 (PRD 회원용 화면 M4) ---------------------------------
test("회원 내 기록: 본인의 이용권·최근 출석·지난 수업만, 연결 안 된 체육관은 거부", async () => {
  const M4 = "00000000-0000-0000-0000-0000000000b4";
  KAKAO.add(M4);
  await db.query("insert into auth.users values ($1, null)", [M4]);
  const me = (await sysOne("insert into members (gym_id, name, user_id) values ($1, '기록회원', $2) returning id", [gymA, M4])).id;
  const other = (await sysOne("insert into members (gym_id, name) values ($1, '기록남') returning id", [gymA])).id;
  const record = async () => (await one(M4, "select public.member_record($1) as r", [gymA])).r;

  // 연결 직후: 빈 기록
  assert.deepEqual(await record(), { passes: [], checkins: [], month_checkins: 0, classes: [], month_classes: 0, month_attended: 0 });

  const kst = "(now() at time zone 'Asia/Seoul')::date";
  await sys(`insert into memberships (gym_id, member_id, name, starts_on, ends_on, memo) values ($1, $2, '지난권', ${kst} - 60, ${kst} - 31, '직원메모'), ($1, $2, '지금권', ${kst} - 1, ${kst} + 30, null)`, [gymA, me]);
  await as(A, "insert into attendances (gym_id, member_id, checked_in_at) values ($1, $2, now() - interval '40 days')", [gymA, me]);
  await as(A, "insert into attendances (gym_id, member_id, checked_in_at) values ($1, $2, now() - interval '1 day')", [gymA, other]);

  const at = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
  const cls = async (h) => (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '기록수업', $2) returning id", [gymA, at(h)])).id;
  const bookAs = (c, m, attended = false) => as(A, "insert into class_bookings (gym_id, class_id, member_id, attended) values ($1, $2, $3, $4)", [gymA, c, m, attended]);
  const went = await cls(-48); // 참석 → 출석도 자동으로 생긴다 (attend_to_checkin)
  const missed = await cls(-24);
  const off = await cls(-72);
  const old = await cls(-24 * 35);
  const next = await cls(24);
  await bookAs(went, me, true);
  await bookAs(went, other, true);
  await bookAs(missed, me);
  await bookAs(off, me);
  await as(A, "update classes set canceled_at = now() where id = $1", [off]);
  await bookAs(old, me);
  await bookAs(next, me); // 시작 전 예약은 "내 예약"에 있으므로 기록에 없다

  const r = await record();
  const P = "ends_on,name,starts_on,total_count,used";
  assert.deepEqual(r.passes.map((p) => [p.name, Object.keys(p).sort().join()]), [["지금권", P], ["지난권", P]]);
  assert.equal(r.checkins.length, 2); // 40일 전 + 참석 수업. 다른 회원 출석은 없음
  assert.ok(Math.abs(Date.parse(r.checkins[0]) - Date.parse(at(-48))) < 60_000); // 참석 수업 시각으로 생긴 출석이 가장 최근
  assert.equal(r.month_checkins, 1);
  assert.deepEqual(r.classes.map((c) => [c.id, c.attended, c.canceled]), [[missed, false, false], [went, true, false], [off, false, true], [old, false, false]]);
  assert.deepEqual([r.month_classes, r.month_attended], [2, 1]); // 휴강·30일 지난 수업은 빼고
  assert.deepEqual(Object.keys(r.classes[0]).sort(), ["attended", "canceled", "id", "starts_at", "title"]); // 강사·명단 등은 내보내지 않는다

  // 정지·탈퇴해도 자기 기록은 본다 (연결 유지, 회원 PRD D-5). 다른 체육관·연결 안 된 계정은 거부
  for (const status of ["paused", "inactive"]) {
    await as(A, "update members set status = $2 where id = $1", [me, status]);
    assert.equal((await record()).classes.length, 4, status);
  }
  await assert.rejects(as(M4, "select public.member_record($1)", [gymB]), { code: "42501" });
  await assert.rejects(as(M2, "select public.member_record($1)", [gymA]), { code: "42501" });
  await assert.rejects(as(null, "select public.member_record($1)", [gymA]), /permission denied/);
});

// 회원 앱 홀딩 표시 (회원용 화면 M4 + 회원 PRD 홀딩) ---------------------------------
test("회원 앱 홀딩: 연결 목록에 홀딩 시작일이 나오고, 홀딩 중에는 예약이 MEM01, 해제하면 사라진다", async () => {
  const M5 = "00000000-0000-0000-0000-0000000000b5";
  KAKAO.add(M5);
  await db.query("insert into auth.users values ($1, null)", [M5]);
  const me = (await sysOne("insert into members (gym_id, name, user_id) values ($1, '홀딩회원', $2) returning id", [gymA, M5])).id;
  await sys("insert into memberships (gym_id, member_id, name, starts_on, ends_on) select $1, $2, '권', d - 5, d + 30 from (select public.kst_today() d) t", [gymA, me]);
  const link = () => one(M5, "select status, hold_since::text as hold from public.my_member_links()");
  const c = (await one(A, "insert into classes (gym_id, title, starts_at) values ($1, '홀딩수업', now() + interval '1 day') returning id", [gymA])).id;
  await linkPasses(me);

  const m1Before = await as(M1, "select * from public.my_member_links()");
  assert.deepEqual(await link(), { status: "active", hold: null });
  await as(A, "select public.start_hold($1, public.kst_today() - 3)", [me]); // 지난 날짜로 늦게 입력
  const since = (await db.query("select (public.kst_today() - 3)::text as d")).rows[0].d;
  assert.deepEqual(await link(), { status: "paused", hold: since });
  assert.deepEqual(await as(M1, "select * from public.my_member_links()"), m1Before); // 다른 회원 계정에는 영향 없음
  await assert.rejects(as(M5, "select public.member_book($1)", [c]), { code: "MEM01" });
  // 홀딩이 열린 채 상태만 활성으로 바꾸는 것은 DB가 막는다 (guard_hold_status, HLD07)
  await assert.rejects(as(A, "update members set status = 'active' where id = $1", [me]), { code: "HLD07" });
  assert.deepEqual(await link(), { status: "paused", hold: since });
  await as(A, "select public.end_hold($1, null)", [me]);
  assert.deepEqual(await link(), { status: "active", hold: null });
  await as(M5, "select public.member_book($1)", [c]);
});

// 키오스크 기기 연결 코드 (익명 로그인) ---------------------------------
test("키오스크 기기: 익명 계정은 체육관을 만들거나 회원 연결을 못 하고, 키오스크로 붙으면 키오스크 RPC만 쓴다", async () => {
  const D1 = "00000000-0000-0000-0000-0000000000d1";
  const D2 = "00000000-0000-0000-0000-0000000000d2";
  ANON.add(D1);
  ANON.add(D2);
  await db.query("insert into auth.users values ($1, null), ($2, null)", [D1, D2]);

  await assert.rejects(as(D2, "select public.create_gym('몰래짐')"), { code: "42501" });
  await assert.rejects(as(D2, "select * from public.member_request_code()"), { code: "42501" }); // 회원 코드도 안 된다

  // 연결된 키오스크(승인 흐름은 아래 B안 테스트) → 키오스크 RPC 사용 가능, 업무 테이블은 못 읽음
  await db.query("insert into gym_staff (gym_id, user_id, role, name) values ($1, $2, 'kiosk', '입구')", [gymA, D1]);
  assert.deepEqual(await as(D1, "select role from gym_staff"), [{ role: "kiosk" }]);
  assert.ok(Array.isArray(await as(D1, "select * from public.kiosk_find('1234')")));
  assert.equal((await as(D1, "select * from members")).length, 0);

  await assert.rejects(as(D1, "select public.leave_kiosk()"), /does not exist/); // 태블릿 "연결 끊기"는 없앴다
  await assert.rejects(as(D1, "select public.is_anonymous_account()"), /permission denied/);
});

test("키오스크 연결(B안): 익명 기기가 코드를 띄우고 대표가 이름과 함께 승인, 10분·1회·시도 제한, 이름 변경·마지막 출석", async () => {
  const D3 = "00000000-0000-0000-0000-0000000000d3";
  const D4 = "00000000-0000-0000-0000-0000000000d4";
  ANON.add(D3);
  ANON.add(D4);
  await db.query("insert into auth.users values ($1, null), ($2, null)", [D3, D4]);
  const request = (user) => one(user, "select * from public.kiosk_request_pairing()");
  const approve = async (user, code, name) => (await one(user, "select public.approve_kiosk($1, $2) as r", [code, name])).r;

  // 요청은 익명 기기만. 다시 부르면 새 코드로 바뀌고 기기당 하나만 남는다. 표는 직접 못 읽는다
  await assert.rejects(request(A), { code: "42501" });
  const old = await request(D3);
  const { code } = await request(D3);
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal((await db.query("select count(*)::int as n from kiosk_pairings where user_id = $1", [D3])).rows[0].n, 1);
  await assert.rejects(as(D3, "select * from kiosk_pairings"), /permission denied/);

  // 승인은 대표만, 이름 필수(실패해도 코드는 남는다), 소문자·하이픈 허용, 1회용
  await assert.rejects(as(S, "select public.approve_kiosk($1, '입구')", [code]), { code: "42501" });
  await assert.rejects(as(K, "select public.approve_kiosk($1, '입구')", [code]), { code: "42501" });
  if (old.code !== code) assert.equal(await approve(A, old.code, "입구"), "KSK07");
  await assert.rejects(as(A, "select public.approve_kiosk($1, '  ')", [code]), { code: "23514" });
  assert.equal(await approve(A, code.toLowerCase().replace(/(....)/, "$1-"), " 1층 입구 "), "ok");
  assert.equal(await approve(A, code, "다시"), "KSK07");
  assert.deepEqual(await as(D3, "select role, name from gym_staff"), [{ role: "kiosk", name: "1층 입구" }]);
  await assert.rejects(request(D3), { code: "KSK06" }); // 이미 연결된 기기

  // 만료된 코드는 거부
  const late = await request(D4);
  await db.query("update kiosk_pairings set expires_at = now() - interval '1 second' where user_id = $1", [D4]);
  assert.equal(await approve(A, late.code, "2층"), "KSK07");

  // 틀린 코드는 1시간에 10번까지: 그 뒤엔 맞는 코드도 거부 (대입 방지)
  const fresh = await request(D4);
  for (let i = 0; i < 10 && (await approve(A, "WRONG" + i, "x")) === "KSK07"; i++);
  assert.equal(await approve(A, fresh.code, "2층"), "KSK08");
  await db.query("delete from invite_attempts where user_id = $1", [A]);
  assert.equal(await approve(A, fresh.code, "2층"), "ok");

  // 이름 변경은 대표만, 빈 이름 거부, 대표는 자기 이름도 바꾼다 (20261207220000)
  await as(A, "select public.rename_gym_staff($1, ' 정문 ')", [D3]);
  await as(A, "select public.rename_gym_staff($1, '대표 이름 바꾸기')", [A]);
  await assert.rejects(as(S, "select public.rename_gym_staff($1, '몰래')", [D3]), { code: "42501" });
  await assert.rejects(as(A, "select public.rename_gym_staff($1, '')", [D3]), { code: "23514" });
  const list = await as(A, "select user_id, role, name, last_seen_at from public.gym_staff_list()");
  assert.deepEqual(
    list.filter((r) => [A, D3].includes(r.user_id)).map((r) => [r.role, r.name, r.last_seen_at]),
    [["owner", "대표 이름 바꾸기", null], ["kiosk", "정문", null]],
  );

  // 출석하면 그 기기의 마지막 출석 시각이 남는다
  const m = (await sysOne("insert into members (gym_id, name, phone) values ($1, '출석기기', '01099998888') returning id", [gymA])).id;
  await sys("insert into memberships (gym_id, member_id, name, starts_on, ends_on) select $1, $2, '권', d - 1, d + 30 from (select (now() at time zone 'Asia/Seoul')::date d) t", [gymA, m]);
  assert.equal((await one(D3, "select public.kiosk_check_in($1) as r", [m])).r, "checked_in");
  const seen = await as(A, "select user_id, last_seen_at from public.gym_staff_list()");
  assert.ok(seen.find((r) => r.user_id === D3).last_seen_at);
  assert.equal(seen.find((r) => r.user_id === D4).last_seen_at, null);
});

test("가입 ①단계: 비밀번호까지 정한 이메일만 가입됨(대소문자·공백 무시), 인증만 하고 멈춘 계정·없는 이메일은 아님", async () => {
  const [done, halfway] = ["00000000-0000-0000-0000-0000000000e1", "00000000-0000-0000-0000-0000000000e2"];
  await db.query("insert into auth.users values ($1, 'owner@e.test', '$2a$10$hash'), ($2, 'halfway@e.test', '')", [done, halfway]);
  const registered = async (email) => (await one(null, "select public.email_registered($1) as r", [email])).r;
  assert.equal(await registered("owner@e.test"), true);
  assert.equal(await registered("  Owner@E.test "), true);
  assert.equal(await registered("halfway@e.test"), false);
  assert.equal(await registered("nobody@e.test"), false);
});

test("직원 비밀번호 변경 표시: 본인 행만 바뀌고, 대표 목록에 보인다", async () => {
  const changed = async () =>
    Object.fromEntries((await as(A, "select user_id, password_changed_at from public.gym_staff_list()")).map((r) => [r.user_id, r.password_changed_at]));
  assert.equal((await changed())[S], null);
  await as(S, "select public.mark_password_changed()");
  const after = await changed();
  assert.ok(after[S]);
  assert.equal(after[A], null); // 다른 사람 행은 그대로
  await assert.rejects(as(null, "select public.mark_password_changed()"), /permission denied/);
});

// 원격 DB는 새 함수를 authenticated에 자동으로 열지 않는다. 이 하네스는 기본으로 열어 두므로 놓친 grant를 잡지 못한다:
// 앱이 부르는 RPC마다 마이그레이션에 명시적 grant가 있는지 파일로 확인한다 (다시 만든 함수는 마지막 create 뒤에 grant)
test("앱이 부르는 RPC는 마지막으로 만든 뒤 authenticated에 grant되어 있다", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(new URL(f, dir), "utf8"));
  const sql = files.join("\n");
  const appFiles = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? appFiles(new URL(`${e.name}/`, d)) : /\.tsx?$/.test(e.name) ? [readFileSync(new URL(e.name, d), "utf8")] : [],
    );
  const names = new Set(
    [...appFiles(new URL("../../app/", import.meta.url)), ...appFiles(new URL("../../lib/", import.meta.url))].flatMap((t) =>
      [...t.matchAll(/\.rpc\(\s*"(\w+)"/g)].map((m) => m[1]),
    ),
  );
  assert.ok(names.size > 10);
  for (const n of names) {
    const created = Math.max(sql.lastIndexOf(`create function public.${n}(`), sql.lastIndexOf(`create or replace function public.${n}(`));
    const dropped = sql.lastIndexOf(`drop function public.${n}(`);
    const granted = [...sql.matchAll(new RegExp(`grant execute on function public\\.${n}\\([^)]*\\) to [^;]*authenticated`, "g"))].map((m) => m.index);
    assert.ok(created >= 0, `${n}: 함수가 없다`);
    // create or replace는 권한을 유지하므로, 마지막 drop(있으면) 뒤에 grant가 있으면 된다
    assert.ok(granted.some((i) => i > Math.max(dropped, sql.indexOf(`function public.${n}(`))), `${n}: authenticated grant 없음`);
  }
});


test("출석하면 [시작 30분 전, 끝) 안의 예약 수업이 참석으로 바뀐다 (휴강 제외, 키오스크 재출석 포함)", async () => {
  const q = async (sql, params) => (await db.query(sql, params)).rows; // 관리자 권한 (RLS 없이)
  const newMember = async (name) => (await q("insert into members (gym_id, name) values ($1, $2) returning id", [gymA, name]))[0].id;
  const newClass = async (offsetMin) =>
    (await one(A, "insert into classes (gym_id, title, starts_at, duration_min) values ($1, '출석연동', now() + make_interval(mins => $2), 50) returning id", [gymA, offsetMin])).id;
  const book = (cls, m) => as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, cls, m]);
  const attended = async (cls, m) => (await q("select attended from class_bookings where class_id = $1 and member_id = $2", [cls, m]))[0].attended;

  const m = await newMember("연동1");
  const running = await newClass(-10); // 진행 중
  const soon = await newClass(20); // 20분 뒤 시작
  const later = await newClass(120); // 2시간 뒤
  const canceled = await newClass(5);
  for (const c of [running, soon, later, canceled]) await book(c, m);
  await q("update classes set canceled_at = now() where id = $1", [canceled]); // 휴강은 예약 뒤에 (휴강 수업은 예약 불가)
  await as(A, "insert into attendances (gym_id, member_id) values ($1, $2)", [gymA, m]);
  assert.deepEqual(
    [await attended(running, m), await attended(soon, m), await attended(later, m), await attended(canceled, m)],
    [true, true, false, false],
  );
  assert.equal((await q("select 1 from attendances where member_id = $1", [m])).length, 1); // 참석→출석이 되돌아 2건 만들지 않는다

  // 오늘 아침에 이미 출석한 회원이 수업 직전 키오스크를 다시 누르면 already + 참석
  const m2 = await newMember("연동2");
  await q("insert into memberships (gym_id, member_id, name, starts_on, ends_on) select $1, $2, '권', d - 1, d + 30 from (select (now() at time zone 'Asia/Seoul')::date d) t", [gymA, m2]);
  await q("insert into attendances (gym_id, member_id, checked_in_at) values ($1, $2, greatest(now() - interval '3 hours', ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul'))", [gymA, m2]);
  const evening = await newClass(15);
  await book(evening, m2);
  const K2 = "00000000-0000-0000-0000-0000000000c1"; // 앞 테스트에서 K는 해제됐다
  await db.query("insert into auth.users (id) values ($1)", [K2]);
  await db.query("insert into gym_staff (gym_id, user_id, role) values ($1, $2, 'kiosk')", [gymA, K2]);
  assert.equal((await one(K2, "select public.kiosk_check_in($1) as r", [m2])).r, "already");
  assert.equal(await attended(evening, m2), true);

  // 내부 함수는 직접 부를 수 없다
  await assert.rejects(as(A, "select public.attend_booked_classes($1, $2, now())", [gymA, m]), /permission denied/);
});

// 이용권 상품 · 수업 강사 (기획안 #part-plan, 20261207150000) -----------------
test("이용권 상품: 발급하면 값이 복사되고 종료일이 계산된다, 판매 중지·발급된 상품 삭제·다른 체육관은 거부", async () => {
  const T = "00000000-0000-0000-0000-0000000000f1"; // gymA 직원
  await db.query("insert into auth.users (id) values ($1)", [T]);
  await db.query("insert into gym_staff (gym_id, user_id, role, name) values ($1, $2, 'staff', '상품직원')", [gymA, T]);
  const product = async (user, gym, extra = "duration_months, total_count) values ($1, '그룹 PT 30회', 3, 30")=>
    (await one(user, `insert into pass_products (gym_id, name, ${extra}) returning id`, [gym])).id;
  const P = await product(A, gymA);
  const m = (await sysOne("insert into members (gym_id, name) values ($1, '상품회원') returning id", [gymA])).id;
  const issue = (pid, starts = "2026-12-01", user = A, gym = gymA) =>
    one(user, "insert into memberships (gym_id, member_id, product_id, starts_on) values ($1, $2, $3, $4) returning name, ends_on::text e, total_count", [gym, m, pid, starts]);

  assert.deepEqual(await issue(P), { name: "그룹 PT 30회", e: "2027-02-28", total_count: 30 });
  const D = await product(A, gymA, "duration_days, total_count) values ($1, 'PT 10회', 10, 10");
  assert.deepEqual(await issue(D, "2026-12-07"), { name: "PT 10회", e: "2026-12-16", total_count: 10 });

  // 상품을 고쳐도 이미 준 이용권은 그대로. 발급 뒤 횟수는 대표만 고치고(서비스 횟수, 20261207240000) 상품은 못 바꾼다
  await as(A, "update pass_products set total_count = 20 where id = $1", [P]);
  assert.equal((await one(A, "select total_count from memberships where product_id = $1", [P])).total_count, 30);
  await as(T, "update memberships set total_count = 9 where product_id = $1", [P]); // 직원: RLS로 0행
  assert.equal((await one(A, "select total_count from memberships where product_id = $1", [P])).total_count, 30);
  await as(A, "update memberships set total_count = 32 where product_id = $1", [P]);
  assert.equal((await one(A, "select total_count from memberships where product_id = $1", [P])).total_count, 32);
  await assert.rejects(as(A, "update memberships set total_count = 0 where product_id = $1", [P]), { code: "23514" });
  await assert.rejects(as(A, "update memberships set product_id = $1 where product_id = $2", [D, P]), /permission denied/);

  // 발급된 상품은 지울 수 없고(판매 중지로), 판매 중지 상품은 새로 발급하지 않는다
  await assert.rejects(as(A, "delete from pass_products where id = $1", [P]), { code: "23503" });
  await as(A, "update pass_products set archived_at = now() where id = $1", [P]);
  await assert.rejects(issue(P), { code: "PAS01" });
  // 기간은 개월·일 중 하나만
  await assert.rejects(product(A, gymA, "duration_months, duration_days) values ($1, '둘다', 1, 1"), { code: "23514" });
  await assert.rejects(product(A, gymA, "total_count) values ($1, '기간없음', 5"), { code: "23514" });

  // 다른 체육관: 보이지 않고, 그 상품으로 발급할 수 없다. 직원은 읽기만
  const PB = await product(B, gymB);
  assert.equal((await as(A, "select * from pass_products where id = $1", [PB])).length, 0);
  await assert.rejects(issue(PB), { code: "23503" });
  assert.ok((await as(T, "select * from pass_products")).length > 0);
  await assert.rejects(product(T, gymA), /row-level security/);
});

test("수업 강사: 대표 · 직원만(키오스크 아님), 개인 수업은 강사 필수·정원 1, 직원은 자기가 강사인 수업만 쓴다", async () => {
  const T = "00000000-0000-0000-0000-0000000000f2"; // gymA 직원(강사)
  const K3 = "00000000-0000-0000-0000-0000000000f3"; // gymA 키오스크
  await db.query("insert into auth.users (id, email) values ($1, 'coach@example.com'), ($2, null)", [T, K3]);
  await db.query("insert into gym_staff (gym_id, user_id, role, name) values ($1, $2, 'staff', '김코치'), ($1, $3, 'kiosk', '입구')", [gymA, T, K3]);
  const cls = async (user, instructor, extra = "") =>
    (await one(user, `insert into classes (gym_id, title, instructor_id, starts_at${extra ? ", kind, capacity" : ""}) values ($1, '수업', $2, now() - interval '1 hour'${extra}) returning id`, [gymA, instructor])).id;

  const mine = await cls(T, T); // 직원이 자기를 강사로 등록
  const owners = await cls(A, S); // 다른 직원이 강사인 수업
  await cls(A, A); // 대표도 강사가 된다 (20261207220000)
  await assert.rejects(cls(T, S), /row-level security/); // 남을 강사로 등록 못 함
  await assert.rejects(cls(T, null), /row-level security/);
  await assert.rejects(cls(A, K3), { code: "CLS11" }); // 키오스크는 강사가 아니다
  await assert.rejects(cls(A, null, ", 'private', 1"), { code: "CLS12" }); // PT는 강사 필수
  const pt = await cls(A, T, ", 'private', 2"); // PT는 1명으로 맞춘다 (course_defaults)
  assert.equal((await sysOne("select capacity from classes where id = $1", [pt])).capacity, 1);

  // 수정: 자기 수업만, 남에게 넘길 수 없다
  const courseOf = async (id) => (await sysOne("select course_id from classes where id = $1", [id])).course_id;
  await as(T, "update classes set duration_min = 40 where id = $1", [mine]);
  await as(T, "update classes set duration_min = 40 where id = $1", [owners]); // 0행
  await as(T, "update courses set title = '내 수업' where id = $1", [await courseOf(mine)]);
  await as(T, "update courses set title = '남의 수업' where id = $1", [await courseOf(owners)]); // 0행
  assert.deepEqual((await as(A, "select duration_min from classes where id = any($1) order by duration_min", [[mine, owners]])).map((r) => r.duration_min), [40, 50]);
  assert.deepEqual((await as(A, "select title from courses where id = any($1) order by title", [[await courseOf(mine), await courseOf(owners)]])).map((r) => r.title), ["내 수업", "수업"]);
  await assert.rejects(as(T, "update classes set instructor_id = $1 where id = $2", [S, mine]), /row-level security/);

  // 예약 · 참석 · 상품 연결도 자기 수업만. 참석을 켜면 출석이 생긴다(출석 insert는 대표만이지만 트리거가 대신)
  const m = (await sysOne("insert into members (gym_id, name) values ($1, '강사회원') returning id", [gymA])).id;
  await as(T, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, mine, m]);
  await assert.rejects(as(T, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, owners, m]), /row-level security/);
  await as(T, "update class_bookings set attended = true where class_id = $1", [mine]);
  assert.equal((await sys("select 1 from attendances where member_id = $1", [m])).length, 1);
  const P = (await sysOne("insert into pass_products (gym_id, name, duration_months) values ($1, '강사상품', 1) returning id", [gymA])).id;
  await as(T, "insert into course_pass_products (gym_id, course_id, product_id) values ($1, $2, $3)", [gymA, await courseOf(mine), P]);
  await assert.rejects(as(T, "insert into course_pass_products (gym_id, course_id, product_id) values ($1, $2, $3)", [gymA, await courseOf(owners), P]), /row-level security/);

  // 강사(직원)를 지우면 수업의 강사가 비고 이름은 글자로 남는다
  await sys("delete from gym_staff where gym_id = $1 and user_id = $2", [gymA, T]);
  assert.deepEqual(await sysOne("select instructor_id, instructor from classes where id = $1", [mine]), { instructor_id: null, instructor: "김코치" });
});

test("예약 규칙: 이용권 자동 선택 · 총 횟수 · 취소·휴강·돌려주기로 횟수 복구 · PT는 회원이 못 건드림 · 키오스크는 어떤 이용권으로도", async () => {
  const M6 = "00000000-0000-0000-0000-0000000000f4";
  KAKAO.add(M6);
  await db.query("insert into auth.users values ($1, null)", [M6]);
  const me = (await sysOne("insert into members (gym_id, name, user_id) values ($1, '규칙회원', $2) returning id", [gymA, M6])).id;
  const other = (await sysOne("insert into members (gym_id, name) values ($1, '남PT') returning id", [gymA])).id;
  const product = async (name, cols) =>
    (await sysOne(`insert into pass_products (gym_id, name, duration_months, total_count) values ($1, $2, $3, $4) returning id`,
      [gymA, name, cols.months, cols.total ?? null])).id;
  const G = await product("그룹 3개월", { months: 3 });
  const T = await product("PT 3회", { months: 1, total: 3 });
  const issue = async (p) => (await sysOne("insert into memberships (gym_id, member_id, product_id, starts_on) values ($1, $2, $3, public.kst_today() - 1) returning id", [gymA, me, p])).id;
  const mG = await issue(G);
  const mT = await issue(T);

  // 다음 주(KST) 월요일 + d일, h시. 다음 주는 늘 예약 가능 기간(2주) 안이다
  const day = async (d, h = 10) => (await sysOne("select ((public.kst_today() - (extract(isodow from public.kst_today())::int - 1) + 7 + $1::int) + make_time($2::int, 0, 0)) at time zone 'Asia/Seoul' as t", [d, h])).t;
  const cls = async (d, h, products, extra = {}) => {
    const id = (await one(A, "insert into classes (gym_id, title, starts_at, kind, instructor_id, capacity) values ($1, '규칙수업', $2, $3, $4, $5) returning id",
      [gymA, await day(d, h), extra.kind ?? "group", extra.kind === "private" ? S : null, extra.kind === "private" ? 1 : null])).id;
    for (const p of products) await sys("insert into course_pass_products (gym_id, course_id, product_id) select $1, course_id, $3 from classes where id = $2", [gymA, id, p]);
    return id;
  };
  const book = (c) => as(M6, "select public.member_book($1)", [c]);
  const cancel = (c) => as(M6, "select public.member_cancel($1)", [c]);
  const used = async (c) => (await sysOne("select membership_id from class_bookings where class_id = $1 and member_id = $2", [c, me]))?.membership_id;
  const passOf = async (c) => (await as(M6, "select * from public.member_classes($1, now(), now() + interval '20 days')", [gymA])).find((r) => r.id === c)?.pass;

  // 기간권(총 횟수 없음): 같은 주에 몇 번이든 예약된다 (주 횟수 제한 없음, 20261207200000)
  const [g1, g2, g3] = [await cls(0, 10, [G]), await cls(1, 10, [G]), await cls(2, 10, [G])];
  await book(g1);
  await book(g2);
  assert.equal(await used(g1), mG);
  assert.equal(await passOf(g3), "ok");
  await book(g3);
  assert.equal((await one(A, "select public.pass_use_count($1) as n", [mG])).n, 3);
  // 시작 전 취소 · 휴강은 사용 횟수에서 빠진다
  await cancel(g2);
  await as(A, "update classes set canceled_at = now() where id = $1", [g1]);
  assert.equal((await one(A, "select public.pass_use_count($1) as n", [mG])).n, 1);

  // 두 이용권이 다 되면 종료일이 가까운 것(PT 1개월)부터. 총 3회를 다 쓰면 PAS03, 돌려주면 다시 된다
  const [t1, t2, t3, t4] = [await cls(4, 10, [G, T]), await cls(4, 12, [T]), await cls(4, 14, [T]), await cls(4, 16, [T])];
  await book(t1);
  assert.equal(await used(t1), mT);
  await book(t2);
  await book(t3);
  assert.equal(await passOf(t4), "used_up");
  await assert.rejects(book(t4), { code: "PAS03" });
  // 대표 예약은 넘쳐도 되고, 쓸 이용권이 없으면 차감 없이(null) 들어간다
  const t5 = await cls(4, 18, [T]);
  assert.equal((await one(A, "select (public.pick_pass($1, $2)).reason as r", [t5, me])).r, "used_up");
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3)", [gymA, t5, me]);
  assert.equal(await used(t5), null);
  await as(A, "update class_bookings set waived = true where class_id = $1 and member_id = $2", [t1, me]);
  await book(t4);
  assert.equal((await one(A, "select public.pass_use_count($1) as n", [mT])).n, 3);
  const rec = (await one(M6, "select public.member_record($1) as r", [gymA])).r;
  assert.deepEqual(rec.passes.find((p) => p.name === "PT 3회"), { name: "PT 3회", starts_on: rec.passes[0].starts_on, ends_on: rec.passes.find((p) => p.name === "PT 3회").ends_on, total_count: 3, used: 3 });

  // 수업이 받지 않는 이용권뿐이면 MEM03
  const none = await cls(5, 10, []);
  assert.equal(await passOf(none), "none");
  await assert.rejects(book(none), { code: "MEM03" });

  // PT: 남의 PT는 시간표에 없고, 내 PT도 회원이 직접 예약·취소하지 못한다 (CLS13)
  const ptOther = await cls(6, 10, [T], { kind: "private" });
  const ptMine = await cls(6, 12, [T], { kind: "private" });
  await as(A, "insert into class_bookings (gym_id, class_id, member_id) values ($1, $2, $3), ($1, $4, $5)", [gymA, ptOther, other, ptMine, me]);
  const rows = await as(M6, "select id, kind, mine from public.member_classes($1, now(), now() + interval '20 days')", [gymA]);
  assert.equal(rows.find((r) => r.id === ptOther), undefined);
  assert.deepEqual(rows.find((r) => r.id === ptMine), { id: ptMine, kind: "private", mine: true });
  await assert.rejects(cancel(ptMine), { code: "CLS13" });
  const ptOpen = await cls(6, 14, [T], { kind: "private" });
  await assert.rejects(book(ptOpen), { code: "CLS13" });

  // 다른 회원의 이용권을 직접 붙일 수 없다
  await assert.rejects(as(A, "insert into class_bookings (gym_id, class_id, member_id, membership_id) values ($1, $2, $3, $4)", [gymA, none, other, mG]), { code: "23503" });

  // 키오스크: 수업용 이용권(그룹 · PT)으로도 출석된다 (입장 구분 없음, 20261207180000)
  const K2 = "00000000-0000-0000-0000-0000000000c1"; // 출석 → 참석 테스트가 붙인 gymA 키오스크 (K는 앞에서 해제됐다)
  assert.equal((await one(K2, "select public.kiosk_check_in($1) as r", [me])).r, "checked_in");
});

test("강사 이름: 고르면 직원 이름 글자로, 비우면 지우고, 직원 이름을 바꾸면 따라간다. 강사 후보는 대표 · 직원, 대표는 자기 이름을 정한다", async () => {
  const T = "00000000-0000-0000-0000-0000000000f5"; // gymA 직원(강사)
  await db.query("insert into auth.users (id, email) values ($1, 'coach2@staff.gymlog.invalid')", [T]);
  await db.query("insert into gym_staff (gym_id, user_id, role, name) values ($1, $2, 'staff', '박코치')", [gymA, T]);
  const c = (await one(A, "insert into classes (gym_id, title, instructor_id, starts_at) values ($1, '이름수업', $2, now() + interval '1 day') returning id", [gymA, T])).id;
  const name = async () => (await sysOne("select instructor from classes where id = $1", [c])).instructor;
  assert.equal(await name(), "박코치");
  await sys("update gym_staff set name = '박트레이너' where gym_id = $1 and user_id = $2", [gymA, T]); // 앱은 rename_gym_staff RPC
  assert.equal(await name(), "박트레이너");
  await as(A, "update classes set instructor_id = null where id = $1", [c]);
  assert.equal(await name(), null);
  const list = await as(T, "select * from public.gym_instructors()");
  assert.ok(list.some((i) => i.user_id === T && i.name === "박트레이너"));
  assert.equal(list[0].user_id, A); // 대표가 먼저
  assert.ok(list.every((i) => i.user_id !== K)); // 키오스크 제외
  // 대표가 자기 이름을 정하면 강사 후보 · 수업의 강사 이름이 따라간다. 직원은 못 바꾼다
  await as(A, "update classes set instructor_id = $1 where id = $2", [A, c]);
  await as(A, "select public.rename_gym_staff($1, ' 김관장 ')", [A]);
  assert.equal(await name(), "김관장");
  assert.equal((await as(A, "select * from public.gym_instructors()"))[0].name, "김관장");
  await assert.rejects(as(T, "select public.rename_gym_staff($1, '몰래')", [A]), { code: "42501" });
  await as(A, "update classes set instructor_id = null where id = $1", [c]);
  assert.equal((await as(M1, "select * from public.gym_instructors()")).length, 0); // 회원 계정
});

test("반복 PT 횟수: 곧 끝나면 알리고(pt_ending), 재등록 · 횟수 수정하면 차감 없던 앞으로의 예약에 이용권을 붙인다", async () => {
  const P = (await sysOne("insert into pass_products (gym_id, name, total_count, duration_months) values ($1, 'PT 3회 알림', 3, 6) returning id", [gymA])).id;
  const pt = await course(A, "알림 PT", { kind: "private", instructor: A });
  await as(A, "insert into course_pass_products (gym_id, course_id, product_id) values ($1, $2, $3)", [gymA, pt, P]);
  const member = async (name) => (await sysOne("insert into members (gym_id, name) values ($1, $2) returning id", [gymA, name])).id;
  const issue = async (m, p = P) => (await sysOne("insert into memberships (gym_id, member_id, product_id, starts_on) values ($1, $2, $3, public.kst_today()) returning id", [gymA, m, p])).id;
  const paid = async (sid, m) => (await sys("select b.membership_id from classes c join class_bookings b on b.class_id = c.id and b.member_id = $2 where c.schedule_id = $1 order by c.starts_at", [sid, m])).map((b) => b.membership_id);
  const ending = async (user, sid, within = 3) => (await as(user, "select * from public.pt_ending($1, $2)", [gymA, within])).find((r) => r.schedule_id === sid);

  // 3회권으로 매일 반복: 앞의 3번만 차감, 나머지는 차감 없음 → 알림에 뜬다
  const m = await member("알림회원");
  const pass = await issue(m);
  const sid = await schedule(A, pt, 1, "20:00", ALL_DAYS, m);
  const n = (await paid(sid, m)).length;
  let row = await ending(A, sid);
  assert.deepEqual([row.member_name, row.title, row.left_count, row.unpaid], ["알림회원", "알림 PT", 3, n - 3]);
  assert.equal(row.next_class_id, (await sessions(sid))[0].id);
  assert.equal(new Date(row.next_unpaid_at).getTime(), new Date((await sessions(sid))[3].starts_at).getTime());
  assert.ok(await ending(S, sid)); // 직원도 본다
  assert.equal((await as(B, "select * from public.pt_ending($1)", [gymA])).length, 0); // 다른 체육관은 0행
  await assert.rejects(as(A, "select public.attach_passes($1)", [m]), { code: "42501" }); // 내부용

  // 재등록: 새 이용권이 차감 없던 앞 일정부터 붙는다
  const pass2 = await issue(m);
  assert.deepEqual((await paid(sid, m)).slice(0, 7), [pass, pass, pass, pass2, pass2, pass2, null]);
  row = await ending(A, sid);
  assert.deepEqual([row.left_count, row.unpaid], [6, n - 6]);
  // 횟수를 늘려도 붙는다
  await as(A, "update memberships set total_count = 5 where id = $1", [pass2]);
  assert.deepEqual((await paid(sid, m)).slice(6, 9), [pass2, pass2, null]);
  // 휴강 · 돌려준 예약 · 다른 회원의 예약은 건드리지 않는다
  const free = await sys("select c.id from classes c where c.schedule_id = $1 order by c.starts_at offset 8 limit 2", [sid]);
  await sys("update classes set canceled_at = now() where id = $1", [free[0].id]);
  await sys("update class_bookings set waived = true where class_id = $1", [free[1].id]);
  await as(A, "update memberships set total_count = 8 where id = $1", [pass2]);
  assert.deepEqual((await paid(sid, m)).slice(8, 13), [null, null, pass2, pass2, pass2]);
  // 횟수 제한 없는 이용권이 있으면 알리지 않는다
  const U = (await sysOne("insert into pass_products (gym_id, name, duration_months) values ($1, 'PT 무제한', 1) returning id", [gymA])).id;
  await as(A, "insert into course_pass_products (gym_id, course_id, product_id) values ($1, $2, $3)", [gymA, pt, U]);
  await issue(m, U);
  assert.equal(await ending(A, sid), undefined);

  // 차감 없는 일정이 없어도 남은 횟수가 기준 이하면 알린다
  const m2 = await member("두번남은회원");
  await issue(m2);
  const sid2 = await schedule(A, pt, 1, "21:00", ALL_DAYS, m2);
  await as(A, "select public.end_schedule($1, public.kst_today() + 3)", [sid2]); // 일정 2개만 남긴다 (둘 다 차감)
  row = await ending(A, sid2);
  assert.deepEqual([row.left_count, row.unpaid, row.next_unpaid_at], [3, 0, null]);
  assert.equal(await ending(A, sid2, 2), undefined);
  // 끝난 반복 · 숨긴 수업은 알리지 않는다
  await sys("update course_schedules set ends_on = public.kst_today() - 1 where id = $1", [sid2]);
  assert.equal(await ending(A, sid2), undefined);
});
