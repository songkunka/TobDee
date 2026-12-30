import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateAgeRecordStatus } from '@/modules/profiles/completion';

describe('Prompt 3/9 — Surveys Empty States, Profile Birth-Year Rule & Route Skeletons', () => {
  it('treats legacy birth_year + age 20 and older confirmation as satisfied without forcing full birth_date', () => {
    const now = new Date('2026-12-27T00:00:00.000Z');

    const fullDob = evaluateAgeRecordStatus({
      birthDate: '2000-05-15',
      birthYear: 2000,
      ageConfirmed18Plus: true,
      now,
    });
    expect(fullDob.satisfied).toBe(true);
    expect(fullDob.source).toBe('birth_date');
    expect(fullDob.age).toBe(26);

    const boundary20 = evaluateAgeRecordStatus({
      birthDate: '2006-12-27',
      birthYear: 2006,
      ageConfirmed18Plus: true,
      now,
    });
    expect(boundary20.satisfied).toBe(true);
    expect(boundary20.age).toBe(20);

    const boundary19Dob = evaluateAgeRecordStatus({
      birthDate: '2006-12-28',
      birthYear: 2006,
      ageConfirmed18Plus: true,
      now,
    });
    expect(boundary19Dob.satisfied).toBe(false);
    expect(boundary19Dob.source).toBe('none');
    expect(boundary19Dob.age).toBe(19);

    const legacyYear = evaluateAgeRecordStatus({
      birthDate: null,
      birthYear: 2006,
      ageConfirmed18Plus: true,
      now,
    });
    expect(legacyYear.satisfied).toBe(true);
    expect(legacyYear.source).toBe('birth_year');
    expect(legacyYear.birthYear).toBe(2006);

    const legacyAge19 = evaluateAgeRecordStatus({
      birthDate: null,
      birthYear: 2007,
      ageConfirmed18Plus: true,
      now,
    });
    expect(legacyAge19.satisfied).toBe(false);
    expect(legacyAge19.source).toBe('none');

    const underage = evaluateAgeRecordStatus({
      birthDate: null,
      birthYear: 2015,
      ageConfirmed18Plus: true,
      now,
    });
    expect(underage.satisfied).toBe(false);
    expect(underage.source).toBe('none');

    const missing = evaluateAgeRecordStatus({
      birthDate: null,
      birthYear: null,
      ageConfirmed18Plus: false,
      now,
    });
    expect(missing.satisfied).toBe(false);
    expect(missing.source).toBe('none');
  });

  it('separates no-data and no-results empty states on /surveys with filter reset and profile CTA', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(app)/surveys/SurveyList.tsx'),
      'utf8',
    );
    expect(src).toContain('variant="no-results"');
    expect(src).toContain('variant="no-data"');
    expect(src).toContain('ล้างตัวกรอง');
    expect(src).toContain('อายุ เพศ พื้นที่ การศึกษา อาชีพ รายได้ และความสนใจ');
    expect(src).toContain('/profile?from=/surveys');
    expect(src).toContain('/onboarding?from=/surveys');
  });

  it('aligns onboarding and profile birth-year status without contradictory required warnings', () => {
    const onboardingSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/onboarding/page.tsx'),
      'utf8',
    );
    const profileSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(app)/profile/page.tsx'),
      'utf8',
    );

    expect(onboardingSrc).toContain('บันทึกปีเกิดแล้ว');
    expect(onboardingSrc).toContain('ob-date-status-ok');
    expect(profileSrc).toContain('evaluateAgeRecordStatus');
    expect(profileSrc).toContain('completion.percent === 100 && ageRecord.satisfied');
  });

  it('provides layout-matched route skeletons with SlowLoadNotice for /surveys and /history', () => {
    const surveysLoading = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(app)/surveys/loading.tsx'),
      'utf8',
    );
    const historyLoading = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(app)/history/loading.tsx'),
      'utf8',
    );

    expect(surveysLoading).toContain('className="survey-browser"');
    expect(surveysLoading).toContain('className="survey-filters"');
    expect(surveysLoading).toContain('className="survey-list"');
    expect(surveysLoading).toContain('SlowLoadNotice');
    expect(surveysLoading).toContain('useRouterRefresh');

    expect(historyLoading).toContain('className="history-view"');
    expect(historyLoading).toContain('className="history-tools"');
    expect(historyLoading).toContain('className="history-day"');
    expect(historyLoading).toContain('SlowLoadNotice');
    expect(historyLoading).toContain('useRouterRefresh');
  });
});
