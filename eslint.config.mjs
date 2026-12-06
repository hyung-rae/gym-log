import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// docs/wiki/ui-guidelines.md 중 기계로 잡을 수 있는 규칙. 클래스 문자열(따옴표·템플릿 리터럴)을 검사한다.
// shortcut: globals.css의 @apply와 dark: 짝 누락은 검사하지 않는다. 위반이 반복되면 stylelint나 스크립트로 확장.
const PALETTE = "slate|gray|zinc|stone|orange|yellow|lime|green|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const classRules = [
  [String.raw`\[#[0-9a-fA-F]{3,8}\]`, "임의 hex 색 금지: neutral·brand 또는 의미색(emerald/amber/red)을 쓴다. (ui-guidelines 4절)"],
  [String.raw`(^|[\s:])outline-none(\s|$)`, "포커스 윤곽을 지우지 않는다. (ui-guidelines 11절)"],
  [String.raw`\b(bg|text|border|ring|divide|outline|fill|stroke|from|via|to|shadow|accent|caret|decoration)-(${PALETTE})-\d`, "허용 외 색상: neutral·brand(+투명도) + emerald/amber/red만 쓴다. (ui-guidelines 4절)"],
  [String.raw`\btext-\[(?!11px\]|#)`, "임의 글자 크기 금지: text-xs/sm/lg/2xl만 쓴다. (ui-guidelines 3절)"],
];
const uiRules = {
  files: ["app/**/*.{ts,tsx}"],
  rules: {
    "no-restricted-syntax": [
      "error",
      ...classRules.flatMap(([re, message]) => [
        { selector: `Literal[value=/${re}/]`, message },
        { selector: `TemplateElement[value.raw=/${re}/]`, message },
      ]),
      {
        // {...props}로 클래스를 받는 래퍼(SubmitButton 등)는 제외
        selector: "JSXOpeningElement[name.name='button']:not(:has(JSXAttribute[name.name='className'])):not(:has(JSXSpreadAttribute))",
        message: "버튼은 공통 클래스(.btn/.btn-ghost/.btn-quiet/.btn-danger)를 쓴다. (ui-guidelines 5절)",
      },
    ],
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  uiRules,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
