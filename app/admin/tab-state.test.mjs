import { test } from "node:test";
import assert from "node:assert/strict";
import { addTab, closeTab, crossDetail, openTab, parseTabs, syncTab, EMPTY } from "./tab-state.ts";

const s = (hrefs, active = "a") => ({ tabs: hrefs.map((href, i) => ({ id: "abc"[i], href })), active, titles: {} });

test("탭이 없으면 현재 경로로 새 탭", () => {
  const r = syncTab(EMPTY, "/admin/members", "n");
  assert.deepEqual(r.tabs, [{ id: "n", href: "/admin/members" }]);
  assert.equal(r.active, "n");
});

test("링크 이동은 현재 탭의 경로만 바꾼다", () => {
  const r = syncTab(s(["/admin", "/admin/classes"], "b"), "/admin/classes/1", "n");
  assert.deepEqual(r.tabs.map((t) => t.href), ["/admin", "/admin/classes/1"]);
  const same = s(["/admin"]);
  assert.equal(syncTab(same, "/admin", "n"), same); // 변화 없으면 같은 객체 (불필요한 저장 방지)
});

test("현재 탭을 닫으면 오른쪽, 없으면 왼쪽 탭으로 이동", () => {
  assert.deepEqual(closeTab(s(["/admin", "/admin/members", "/admin/classes"], "b"), "b", "n"), {
    state: { ...s(["/admin", "/admin/classes"], "c"), tabs: [{ id: "a", href: "/admin" }, { id: "c", href: "/admin/classes" }] },
    go: "/admin/classes",
  });
  const r = closeTab(s(["/admin", "/admin/members"], "b"), "b", "n");
  assert.equal(r.go, "/admin");
  assert.equal(r.state.active, "a");
});

test("다른 탭을 닫으면 이동하지 않고, 마지막 탭을 닫으면 대시보드 새 탭", () => {
  const r = closeTab(s(["/admin", "/admin/members"], "a"), "b", "n");
  assert.equal(r.go, undefined);
  assert.equal(r.state.tabs.length, 1);
  const last = closeTab(s(["/admin/members"]), "a", "n");
  assert.deepEqual(last.state.tabs, [{ id: "n", href: "/admin" }]);
  assert.equal(last.go, "/admin");
});

test("저장값 검증: 내부 경로만 남긴다", () => {
  const r = parseTabs({
    tabs: [{ id: "a", href: "/ok" }, { id: "b", href: "javascript:alert(1)" }, { id: "c", href: "//evil.com" }, { href: "/no-id" }],
    active: 1,
    titles: [],
  });
  assert.deepEqual(r, { tabs: [{ id: "a", href: "/ok" }], active: "", titles: {} });
  assert.deepEqual(parseTabs(null), EMPTY);
});

test("상세 탭이 자기 목록으로 돌아오면 이미 열린 목록 탭으로 합친다", () => {
  const r = syncTab(s(["/admin/members", "/admin/members/7"], "b"), "/admin/members", "n");
  assert.deepEqual(r.tabs.map((t) => t.href), ["/admin/members"]);
  assert.equal(r.active, "a");
  // 상세가 아닌 탭(대시보드)에서 목록으로 가면 합치지 않는다
  const r2 = syncTab(s(["/admin/members", "/admin"], "b"), "/admin/members", "n");
  assert.deepEqual(r2.tabs.map((t) => t.href), ["/admin/members", "/admin/members"]);
});

test("새 탭은 현재 탭 오른쪽에, 같은 경로 탭이 있으면 그 탭으로", () => {
  const r = openTab(s(["/admin", "/admin/members", "/admin/classes"], "b"), "/admin/members/7", "n");
  assert.deepEqual(r.tabs.map((t) => t.href), ["/admin", "/admin/members", "/admin/members/7", "/admin/classes"]);
  assert.equal(r.active, "n");
  const again = openTab(r, "/admin/members/7", "m");
  assert.equal(again.tabs.length, 4);
  assert.equal(again.active, "n");
});

test("뒤에 열기(Cmd 클릭)는 현재 탭에 머물고, 같은 경로 탭이 있으면 아무것도 안 한다", () => {
  const base = s(["/admin", "/admin/members"], "a");
  const r = openTab(base, "/admin/members/7", "n", true);
  assert.deepEqual(r.tabs.map((t) => t.href), ["/admin", "/admin/members/7", "/admin/members"]);
  assert.equal(r.active, "a");
  assert.equal(openTab(base, "/admin/members", "n", true), base);
});

test("+ 버튼은 같은 경로가 있어도 현재 탭 오른쪽에 새로 연다", () => {
  const r = addTab(s(["/admin", "/admin/members"], "a"), "/admin", "n");
  assert.deepEqual(r.tabs.map((t) => t.id), ["a", "n", "b"]);
  assert.equal(r.active, "n");
});

test("상세에서 다른 종류의 상세로 갈 때만 새 탭", () => {
  assert.equal(crossDetail("/admin/classes/1", "/admin/members/7"), true);
  assert.equal(crossDetail("/admin/classes/1", "/admin/classes/2"), false); // 이전·다음 회차
  assert.equal(crossDetail("/admin/members", "/admin/members/7"), false); // 목록→상세
  assert.equal(crossDetail("/admin", "/admin/classes/1"), false); // 대시보드→상세
  assert.equal(crossDetail("/admin/members/7", "/admin/classes"), false); // 상세→목록
});
