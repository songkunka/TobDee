import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const RESPONSIVE_CSS_FILES = [
  'src/components/profile-ui/workspace.css',
  'src/components/profile-ui/respondent.css',
  'src/components/surveys/collector-pages.css',
  'src/components/surveys/my-surveys.css',
  'src/components/surveys/builder.css',
  'src/components/surveys/project-analytics.css',
  'src/components/surveys/survey-runner.css',
  'src/app/(app)/profile/profile.css',
  'src/app/(app)/kyc/kyc.css',
  'src/components/admin/admin.css',
] as const;

const EXTRA_SHELL_AND_THEME_CSS_FILES = [
  'src/app/globals.css',
  'src/components/brand/dark-theme.css',
  'src/app/(app)/dashboard/dashboard.css',
  'src/app/(app)/surveys/survey-list.css',
  'src/components/history/history.css',
  'src/components/wallet/wallet.css',
  'src/components/privacy/privacy.css',
  'src/app/onboarding/onboarding.css',
  'src/components/selling-replica/styles/tobdee-landing.css',
] as const;

const MODIFIED_UI_FILES = [
  'src/app/(app)/profile/page.tsx',
  'src/app/(app)/profile/InlineNameEditor.tsx',
  'src/app/(app)/kyc/page.tsx',
  'src/app/(app)/kyc/IdentityVerificationCard.tsx',
  'src/app/(app)/surveys/SurveyList.tsx',
  'src/app/(app)/surveys/ResponseForm.tsx',
  'src/app/onboarding/page.tsx',
  'src/app/onboarding/WelcomeWizard.tsx',
  'src/components/auth/AuthScreen.tsx',
  'src/components/auth/LoginForm.tsx',
  'src/components/auth/RegisterForm.tsx',
  'src/components/auth/ForgotPasswordForm.tsx',
  'src/components/auth/ResetPasswordForm.tsx',
  'src/components/history/HistoryClient.tsx',
  'src/components/wallet/WalletClient.tsx',
  'src/components/privacy/PrivacySettingsClient.tsx',
  'src/components/profile-ui/ProfileShell.tsx',
  'src/components/layout/WorkspaceShell.tsx',
  'src/components/surveys/CollectorAnalyticsClient.tsx',
  'src/components/surveys/CollectorBillingClient.tsx',
  'src/components/surveys/CreatorOnboardingGate.tsx',
  'src/components/surveys/FullScreenSurveyClient.tsx',
  'src/components/surveys/GoogleFormImportModal.tsx',
  'src/components/surveys/ManageSurveyProjectClient.tsx',
  'src/components/surveys/ProjectAnalyticsClient.tsx',
  'src/components/surveys/ProjectMetadataForm.tsx',
  'src/components/surveys/ProjectResponsesClient.tsx',
  'src/components/surveys/ProjectSetup.tsx',
  'src/app/(app)/my-surveys/[id]/responses/loading.tsx',
  'src/app/(app)/my-surveys/[id]/settings/loading.tsx',
] as const;

const HARDCODED_WHITE_BG_REGEX =
  /background(?:-color)?\s*:\s*(?:white|#fff(?![0-9a-f])|#ffffff(?![0-9a-f]))/gi;

const FORBIDDEN_UI_PHRASES = [
  'Sandbox',
  'Mock',
  'Mockup',
  'ทดลอง',
  'ช่วงทดลอง',
  'โหมดทดลอง',
  'ฉบับทดลอง',
  'ยอดทดลอง',
  'จำลอง',
  'สมมติ',
  'ไม่มีการจ่ายเงินจริง',
  'ยังไม่เปิดให้บริการ',
  'UNCONFIGURED',
] as const;

// Constructed dynamically so the forbidden age shorthand never appears literally in test code.
const DISALLOWED_AGE_SHORTHAND_REGEX = new RegExp(`20\\+`);

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * Strips `@media print { ... }` blocks so A4 paper print overrides
 * are evaluated separately from screen light/dark surfaces.
 */
function stripPrintMediaBlocks(css: string): string {
  const cleaned = stripCssComments(css);
  const printMarker = /@media\s+print\b/gi;
  let result = '';
  let cursor = 0;

  while (cursor < cleaned.length) {
    printMarker.lastIndex = cursor;
    const match = printMarker.exec(cleaned);
    if (!match) {
      result += cleaned.slice(cursor);
      break;
    }

    result += cleaned.slice(cursor, match.index);
    const braceStart = cleaned.indexOf('{', match.index);
    if (braceStart === -1) {
      result += cleaned.slice(match.index);
      break;
    }

    let depth = 0;
    let i = braceStart;
    for (; i < cleaned.length; i += 1) {
      if (cleaned[i] === '{') depth += 1;
      else if (cleaned[i] === '}') {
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
    if (ch === '{') {
      open += 1;
      depth += 1;
    } else if (ch === '}') {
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

describe('Unslop Skill Installation & Attribution', () => {
  it('installs .agents/skills/unslop with Damir Sokolovsky and CC BY 4.0 attribution intact', () => {
    const skillPath = resolve(process.cwd(), '.agents/skills/unslop/SKILL.md');
    const licensePath = resolve(process.cwd(), '.agents/skills/unslop/LICENSE');
    const signsPath = resolve(process.cwd(), '.agents/skills/unslop/references/signs.md');
    const tokensPath = resolve(process.cwd(), '.agents/skills/unslop/references/tokens.md');

    expect(existsSync(skillPath)).toBe(true);
    expect(existsSync(licensePath)).toBe(true);
    expect(existsSync(signsPath)).toBe(true);
    expect(existsSync(tokensPath)).toBe(true);

    const skillContent = readFileSync(skillPath, 'utf8');
    const licenseContent = readFileSync(licensePath, 'utf8');

    expect(skillContent).toContain('Damir Sokolovsky');
    expect(skillContent).toMatch(/CC[\s-]BY[\s-]4\.0/i);
    expect(licenseContent).toContain('Attribution 4.0 International');
  });
});

describe('Profile Unslop, Live KYC Integration & Mobile Inline Name Layout', () => {
  it('removes AI slop parentheticals, redundant hero/card pills, and hardcoded kycDone on /profile', () => {
    const profileSrc = readRepoFile('src/app/(app)/profile/page.tsx');

    // Removed AI slop strings and redundant pills
    expect(profileSrc).not.toContain('เพียงพอสำหรับจับคู่แบบสอบถาม');
    expect(profileSrc).not.toContain('ไม่ต้องกรอกวันเดือนเพิ่ม');
    expect(profileSrc).not.toContain('pf-hero-chips');
    expect(profileSrc).not.toContain('ข้อมูลจับคู่ ${completion.percent}%');
    expect(profileSrc).not.toContain('pf-card-badge');

    // Live KYC identity summary replaces hardcoded false
    expect(profileSrc).not.toMatch(/const\s+kycDone\s*=\s*false\s*;/);
    expect(profileSrc).toContain('getUserIdentitySummary');
    expect(profileSrc).toContain('isVerifiedByLiveProvider');

    // Clean, plain Thai copy without redundant parenthetical explainers
    expect(profileSrc).toContain('ผ่านเกณฑ์อายุ 20 ปีขึ้นไป');
  });

  it('keeps InlineNameEditor display name and edit pencil aligned on one row with 44px tap target', () => {
    const editorSrc = readRepoFile('src/app/(app)/profile/InlineNameEditor.tsx');
    const profileCss = readRepoFile('src/app/(app)/profile/profile.css');

    expect(editorSrc).toContain('className="pf-name-row"');
    expect(editorSrc).toContain('className="pf-pencil-btn"');
    expect(profileCss).toMatch(/\.pf-name-row\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(profileCss).toMatch(/\.pf-name-row\s*\{[^}]*align-items:\s*center/);
    expect(profileCss).toMatch(/\.pf-pencil-btn\s*\{[^}]*width:\s*44px/);
    expect(profileCss).toMatch(/\.pf-pencil-btn\s*\{[^}]*height:\s*44px/);
    expect(profileCss).toMatch(/\.pf-pencil-btn\s*\{[^}]*flex-shrink:\s*0/);
  });
});

describe('All-Device Shell, Collector & Responsive CSS Guardrails', () => {
  it('maintains strictly balanced curly braces across all 10 core responsive and shell/theme CSS files', () => {
    const allFiles = [...RESPONSIVE_CSS_FILES, ...EXTRA_SHELL_AND_THEME_CSS_FILES];
    const unbalanced: Array<{
      file: string;
      open: number;
      close: number;
      minDepth: number;
    }> = [];

    for (const relPath of allFiles) {
      const stats = checkBraceBalance(readRepoFile(relPath));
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

  it('contains zero hardcoded screen-mode white/fff/ffffff backgrounds across all responsive stylesheets', () => {
    const allFiles = [...RESPONSIVE_CSS_FILES, ...EXTRA_SHELL_AND_THEME_CSS_FILES];
    const violations: Array<{ file: string; matches: string[] }> = [];

    for (const relPath of allFiles) {
      const screenCss = stripPrintMediaBlocks(readRepoFile(relPath));
      const matches = screenCss.match(HARDCODED_WHITE_BG_REGEX);
      if (matches && matches.length > 0) {
        violations.push({ file: relPath, matches });
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces mobile containment guards and responsive breakpoints across all 10 core responsive stylesheets', () => {
    const missingContainment: string[] = [];
    const missingResponsiveBreakpoints: string[] = [];

    for (const relPath of RESPONSIVE_CSS_FILES) {
      const css = stripCssComments(readRepoFile(relPath));
      const hasContainment =
        /overflow-x\s*:\s*clip/i.test(css) ||
        /min-width\s*:\s*0/i.test(css) ||
        /minmax\(\s*0\s*,/i.test(css);
      const hasResponsiveRule = /@media\s*\([^)]*max-width/i.test(css);

      if (!hasContainment) missingContainment.push(relPath);
      if (!hasResponsiveRule) missingResponsiveBreakpoints.push(relPath);
    }

    expect(missingContainment).toEqual([]);
    expect(missingResponsiveBreakpoints).toEqual([]);

    // Global & shell overflow-x: clip containment (preserves sticky positioning)
    const globalsCss = readRepoFile('src/app/globals.css');
    const workspaceCss = readRepoFile('src/components/profile-ui/workspace.css');
    expect(globalsCss).toMatch(/overflow-x\s*:\s*clip/);
    expect(workspaceCss).toMatch(/overflow-x\s*:\s*clip/);
  });

  it('uses concise mobile Collector bottom nav labels and dark-mode semantic surface in WorkspaceShell', () => {
    const profileShell = readRepoFile('src/components/profile-ui/ProfileShell.tsx');
    const workspaceShell = readRepoFile('src/components/layout/WorkspaceShell.tsx');

    expect(profileShell).toContain("short: 'โครงการ'");
    expect(profileShell).toContain("short: 'สร้าง'");
    expect(profileShell).toContain("short: 'สถิติ'");
    expect(profileShell).toContain("short: 'งบ'");

    expect(workspaceShell).not.toMatch(/\bbg-white\b/);
    expect(workspaceShell).toContain('var(--td-surface)');
  });
});

describe('Production Copy & Thai Age Phrasing Guardrails Across Modified Pages', () => {
  it('contains zero forbidden AGENTS.md prototype/sandbox phrases and zero disallowed age shorthand', () => {
    const copyViolations: Array<{ file: string; phrase: string }> = [];
    const ageViolations: string[] = [];

    for (const relPath of MODIFIED_UI_FILES) {
      const content = readRepoFile(relPath);
      // Exclude internal backend boolean property access (e.g. `data?.sandbox`, `d.sandbox`)
      // while catching any user-facing string, badge, or label copy.
      const uiContent = content.replace(/\??\.\s*sandbox\b/g, '.internalFlag');

      for (const phrase of FORBIDDEN_UI_PHRASES) {
        const pattern = /^[A-Za-z]+$/.test(phrase)
          ? new RegExp(`\\b${phrase}\\b`, 'i')
          : new RegExp(phrase, 'i');
        if (pattern.test(uiContent)) {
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
