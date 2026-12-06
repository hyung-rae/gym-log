import { test } from "node:test";
import assert from "node:assert/strict";
import { closeTab, parseTabs, syncTab, EMPTY } from "./tab-state.ts";

const s = (hrefs, active = "a") => ({ tabs: hrefs.map((href, i) => ({ id: "abc"[i], href })), active, titles: {} });

test("탭이 없으면 현재 경로로 새 탭", () => {
  const r = syncTab(EMPTY, "/members", "n");
  assert.deepEqual(r.tabs, [{ id: "n", href: "/members" }]);
  assert.equal(r.active, "n");
});

test("링크 이동은 현재 탭의 경로만 바꾼다", () => {
  const r = syncTab(s(["/", "/classes"], "b"), "/classes/1", "n");
  assert.deepEqual(r.tabs.map((t) => t.href), ["/", "/classes/1"]);
  const same = s(["/"]);
  assert.equal(syncTab(same, "/", "n"), same); // 변화 없으면 같은 객체 (불필요한 저장 방지)
});

test("현재 탭을 닫으면 오른쪽, 없으면 왼쪽 탭으로 이동", () => {
  assert.deepEqual(closeTab(s(["/", "/members", "/classes"], "b"), "b", "n"), {
    state: { ...s(["/", "/classes"], "c"), tabs: [{ id: "a", href: "/" }, { id: "c", href: "/classes" }] },
    go: "/classes",
  });
  const r = closeTab(s(["/", "/members"], "b"), "b", "n");
  assert.equal(r.go, "/");
  assert.equal(r.state.active, "a");
});

test("다른 탭을 닫으면 이동하지 않고, 마지막 탭을 닫으면 대시보드 새 탭", () => {
  const r = closeTab(s(["/", "/members"], "a"), "b", "n");
  assert.equal(r.go, undefined);
  assert.equal(r.state.tabs.length, 1);
  const last = closeTab(s(["/members"]), "a", "n");
  assert.deepEqual(last.state.tabs, [{ id: "n", href: "/" }]);
  assert.equal(last.go, "/");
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
