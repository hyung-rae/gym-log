<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules

- 문서: `docs/wiki/README.md`. 코드 규칙은 `docs/wiki/development.md`.
- **UI를 만들거나 바꿀 때는 먼저 `docs/wiki/ui-guidelines.md`를 읽고 따른다.** 공통 클래스(`.btn` `.input` `.card` `.data-table` …)와 컴포넌트(`PageHeader`, `SubmitButton`, `MemberSearch`, `ErrorNote`)를 재사용하고, 규칙에 없는 패턴이 필요하면 문서에 먼저 추가한다.
