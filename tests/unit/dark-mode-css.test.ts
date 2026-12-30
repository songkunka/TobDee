import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const UPGRADED_CSS_FILES = [
  "src/app/onboarding/onboarding.css",
  "src/components/surveys/collector-pages.css",
  "src/components/privacy/privacy.css",
  "src/components/surveys/builder.css",
  "src/components/surveys/my-surveys.css",
  "src/components/selling-replica/styles/tobdee-landing.css",
  "src/components/history/history.css",
  "src/components/profile-ui/workspace.css",
  "src/app/(app)/profile/profile.css",
  "src/app/(app)/surveys/survey-list.css",
  "src/components/surveys/confirm-dialog.css",
  "src/components/profile-ui/respondent.css",
  "src/components/wallet/wallet.css",
  "src/components/admin/admin.css",
  "src/components/surveys/project-analytics.css",
] as const;

const ALL_THEME_CSS_FILES = [
  ...UPGRADED_CSS_FILES,
  "src/components/brand/dark-theme.css",
] as const;

const MODIFIED_UI_COMPONENTS = [
  "src/components/surveys/CollectorBillingClient.tsx",
  "src/components/admin/AdminConsoleClient.tsx",
  "src/components/surveys/ProjectAnalyticsClient.tsx",
] as const;

const HARDCODED_WHITE_BG_REGEX =
  /background(?:-color)?\s*:\s*(?:white|#fff(?![0-9a-f])|#ffffff(?![0-9a-f]))/gi;

const FORBIDDEN_UI_PHRASES = [
  "Sandbox",
  "Mock",
  "Mockup",
  "ทดลอง",
  "ช่วงทดลอง",
  "โหมดทดลอง",
  "ฉบับทดลอง",
  "ยอดทดลอง",
  "จำลอง",
  "สมมติ",
  "ไม่มีการจ่ายเงินจริง",
  "ยังไม่เปิดให้บริการ",
  "UNCONFIGURED",
] as const;

const DISALLOWED_AGE_SHORTHAND_REGEX = new RegExp("20\\+");

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/**
 * Removes `@media print { ... }` blocks so A4 white-paper print styles
 * are not conflated with screen light/dark mode surface rules.
 */
function stripPrintMediaBlocks(css: string): string {
  const cleaned = stripCssComments(css);
  const printMarker = /@media\s+print\b/gi;
  let result = "";
  let cursor = 0;

  while (cursor < cleaned.length) {
    printMarker.lastIndex = cursor;
    const match = printMarker.exec(cleaned);
    if (!match) {
      result += cleaned.slice(cursor);
      break;
    }

    result += cleaned.slice(cursor, match.index);
    const braceStart = cleaned.indexOf("{", match.index);
    if (braceStart === -1) {
      result += cleaned.slice(match.index);
      break;
    }

    let depth = 0;
    let i = braceStart;
    for (; i < cleaned.length; i += 1) {
      if (cleaned[i] === "{") depth += 1;
      else if (cleaned[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          i += 1;
          break;
        }
      }
    }
    cursor = i;
  }

  return result;
}

function checkBraceBalance(css: string): {
  open: number;
  close: number;
  minDepth: number;
  balanced: boolean;
} {
  const cleaned = stripCssComments(css);
  let depth = 0;
  let minDepth = 0;
  let open = 0;
  let close = 0;

  for (const ch of cleaned) {
    if (ch === "{") {
      open += 1;
      depth += 1;
    } else if (ch === "}") {
      close += 1;
      depth -= 1;
      if (depth < minDepth) {
        minDepth = depth;
      }
    }
  }

  return {
    open,
    close,
    minDepth,
    balanced: open === close && minDepth === 0,
  };
}

describe("Dark Mode CSS Hygiene & Production UI Copy Guards", () => {
  it("contains zero hardcoded white/fff/ffffff screen background declarations across all 15 upgraded stylesheets", () => {
    const violations: Array<{ file: string; matches: string[] }> = [];

    for (const relPath of UPGRADED_CSS_FILES) {
      const content = stripPrintMediaBlocks(
        readFileSync(resolve(process.cwd(), relPath), "utf8"),
      );
      const matches = content.match(HARDCODED_WHITE_BG_REGEX);
      if (matches && matches.length > 0) {
        violations.push({ file: relPath, matches });
      }
    }

    expect(violations).toEqual([]);
  });

  it("has strictly balanced curly braces in every upgraded stylesheet and dark-theme.css", () => {
    const unbalanced: Array<{
      file: string;
      open: number;
      close: number;
      minDepth: number;
    }> = [];

    for (const relPath of ALL_THEME_CSS_FILES) {
      const content = readFileSync(resolve(process.cwd(), relPath), "utf8");
      const stats = checkBraceBalance(content);
      if (!stats.balanced) {
        unbalanced.push({
          file: relPath,
          open: stats.open,
          close: stats.close,
          minDepth: stats.minDepth,
        });
      }
    }

    expect(unbalanced).toEqual([]);
  });

  it("contains zero forbidden prototype/sandbox copy and zero disallowed age shorthand in modified UI components", () => {
    const copyViolations: Array<{ file: string; phrase: string }> = [];
    const ageViolations: string[] = [];

    for (const relPath of MODIFIED_UI_COMPONENTS) {
      const content = readFileSync(resolve(process.cwd(), relPath), "utf8");

      for (const phrase of FORBIDDEN_UI_PHRASES) {
        const pattern = /^[A-Za-z]+$/.test(phrase)
          ? new RegExp(`\\b${phrase}\\b`, "i")
          : new RegExp(phrase, "i");
        if (pattern.test(content)) {
          copyViolations.push({ file: relPath, phrase });
        }
      }

      if (DISALLOWED_AGE_SHORTHAND_REGEX.test(content)) {
        ageViolations.push(relPath);
      }
    }

    expect(copyViolations).toEqual([]);
    expect(ageViolations).toEqual([]);
  });
});
