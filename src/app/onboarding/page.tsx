'use client';

import { sharedPath, areaOf } from '@/lib/workspace';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { onboardingTarget } from '@/lib/routing';
import Link from 'next/link';
import { OnboardingShell } from '@/components/profile-ui/OnboardingShell';
import { LoadError, Loading } from '@/components/profile-ui/WorkspaceUI';
import { changedFields, useProfileEditor } from '@/components/profile-ui/useProfileEditor';
import { Choice, Province, Multiple, FormActions } from '@/components/profile-ui/ProfileFields';
import { evaluateSelfDeclaredAgeEligibility } from '@/modules/profiles/completion';
import {
  EDUCATION_OPTIONS, GENDER_OPTIONS, INCOME_RANGE_OPTIONS, INTEREST_OPTIONS,
  OCCUPATION_OPTIONS, REGION_OPTIONS,
} from '@/modules/profiles/options';

interface Profile {
  display_alias: string | null;
  birth_year: number | null;
  age_confirmed_18_plus: boolean;
  gender: string | null;
  region: string | null;
  province: string | null;
  education_level: string | null;
  occupations: string[];
  income_range: string | null;
  interests: string[];
  onboarding_completed_at: string | null;
}

const empty: Profile = {
  display_alias: null, birth_year: null, age_confirmed_18_plus: false, gender: null,
  region: null, province: null, education_level: null, occupations: [], income_range: null,
  interests: [], onboarding_completed_at: null,
};

export default function RespondentOnboardingPage() {
  return <Suspense fallback={<Loading />}><OnboardingForm /></Suspense>;
}

function OnboardingForm() {
  const params = useSearchParams();
  const from = params.get('from');
  const profile = sharedPath('/profile', from);
  const next = onboardingTarget(params.get('next'));
  const { draft, original, yearSuggestion, ageLocked, change, failed, saving, loading, error, setError, save } =
    useProfileEditor(empty);
  const completed = !!original?.onboarding_completed_at;
  const destination = next ?? (completed || areaOf(from) ? profile : '/dashboard');

  function submit() {
    const age = evaluateSelfDeclaredAgeEligibility(draft.birth_year, draft.age_confirmed_18_plus);
    if (!age.eligible && !ageLocked) {
      setError('กรุณาตรวจปีเกิด ค.ศ. และยืนยันว่ามีอายุอย่างน้อย ' + age.minimumAge + ' ปี');
      return;
    }
    if (original?.display_alias?.trim() && !draft.display_alias?.trim()) {
      setError('กรุณาระบุนามแฝงใหม่ หรือใช้นามแฝงเดิม');
      return;
    }
    const patch = changedFields(original ?? empty, {
      ...(draft.display_alias?.trim() && { display_alias: draft.display_alias.trim() }),
      gender: draft.gender, region: draft.region, province: draft.province,
      education_level: draft.education_level, income_range: draft.income_range,
      occupations: draft.occupations, interests: draft.interests,
    });
    // The server validates these fields as a pair.
    if (!ageLocked && (!completed || draft.birth_year !== original?.birth_year ||
        draft.age_confirmed_18_plus !== original?.age_confirmed_18_plus)) {
      patch.birth_year = draft.birth_year;
      patch.age_confirmed_18_plus = draft.age_confirmed_18_plus;
    }
    void save({ ...patch, ...(!completed && age.eligible && { onboarding_completed: true }) }, destination);
  }

  return (
    <OnboardingShell rightAction={<Link className="td-link" href={destination}>ย้อนกลับ</Link>}>
      {loading ? <Loading /> : failed ? <LoadError label="โปรไฟล์" /> : (
        <form className="td-form space-y-5" onSubmit={e => { e.preventDefault(); submit(); }}>
          <h1>{completed ? 'แก้ไข' : 'ตั้งค่า'}โปรไฟล์ผู้ตอบ</h1>
          <fieldset disabled={saving || ageLocked} className="td-panel space-y-4">
            <h2>อายุ · จำเป็นก่อนตอบ</h2>
            <p className="td-muted">ใช้ปีเกิดและคำยืนยันของคุณเพื่อตรวจเกณฑ์ 18 ปีขึ้นไป ไม่ต้องกรอกวันเกิด เลขบัตร หรือส่งรูปบัตร</p>
            {yearSuggestion && !ageLocked && !original?.birth_year && !draft.birth_year && (
              <button type="button" className="td-outline" onClick={() => change({ birth_year: yearSuggestion })}>
                ยินยอมให้เติมเฉพาะปีเกิดที่ผู้ให้บริการยืนยัน เพื่อตรวจแก้ก่อนบันทึก
              </button>
            )}
            <label className="td-field">ปีเกิด (ค.ศ.)
              <input type="number" inputMode="numeric" min={1900} max={new Date().getUTCFullYear()}
                value={draft.birth_year ?? ''} required
                onChange={e => change({ birth_year: e.target.value ? Number(e.target.value) : null })} />
            </label>
            <label className="flex items-center gap-3 min-h-11">
              <input type="checkbox" required checked={!!draft.age_confirmed_18_plus}
                onChange={e => change({ age_confirmed_18_plus: e.target.checked })} />
              ฉันยืนยันว่ามีอายุ 18 ปีขึ้นไป
            </label>
            <p className="td-muted">{ageLocked ? 'ข้อมูลอายุถูกล็อกตามสถานะยืนยันตัวตนของบัญชี' : 'คุณเป็นผู้ยืนยันอายุเอง ยังไม่เปิด e-KYC จริง'}</p>
          </fieldset>
          <fieldset className="space-y-4" disabled={saving}>
            <legend>ข้อมูลเลือกตอบ · ข้ามได้ทั้งหมด</legend>
            <p className="td-muted">ข้อมูลเหล่านี้อาจช่วยจับคู่กับแบบสอบถามในอนาคต แก้ไขได้ในโปรไฟล์ เว้นว่างไว้คือยังไม่ตอบ เลือก “ไม่ประสงค์ระบุ” เพื่อบันทึกว่าขอไม่ตอบ แตะตัวเลือกซ้ำเพื่อยกเลิก</p>
            <details className="td-panel" open={completed || !!original?.display_alias}>
              <summary className="font-semibold">ชื่อแสดง เพศ และพื้นที่</summary>
              <div className="space-y-5">
                <label className="td-field">ชื่อแสดงในโปรไฟล์ (ใช้นามแฝงได้)
                  <span className="td-muted">หากยังไม่ตั้ง จะใช้ชื่อบัญชี ไม่ต้องกรอกชื่อจริง</span>
                  <input maxLength={60} value={draft.display_alias ?? ''}
                    onChange={e => change({ display_alias: e.target.value })} />
                </label>
                <p className="td-muted">เพศใช้สำหรับแบบสอบถามที่กำหนดกลุ่มผู้ตอบตามเพศ คุณเลือกเองได้</p>
                <Choice label="เพศ" options={GENDER_OPTIONS} value={draft.gender} onChange={v => change({ gender: v || null })} />
                <Province value={draft.province} onChange={v => change({ province: v || null })} />
                <Choice label="ภูมิภาค (เลือกได้หากไม่สะดวกบอกจังหวัด)" options={REGION_OPTIONS} value={draft.region} onChange={v => change({ region: v || null })} />
              </div>
            </details>
            <details className="td-panel">
              <summary className="font-semibold">การศึกษาและรายได้</summary>
              <div className="space-y-6">
                <p className="td-muted">ใช้แยกกลุ่มตามการศึกษาและกำลังซื้อ เลือกเพียงช่วงรายได้ ไม่ต้องระบุยอดจริง</p>
                <Choice label="ระดับการศึกษาสูงสุด" options={EDUCATION_OPTIONS} value={draft.education_level} onChange={v => change({ education_level: v || null })} />
                <Choice label="ช่วงรายได้ต่อเดือน" options={INCOME_RANGE_OPTIONS} value={draft.income_range} onChange={v => change({ income_range: v || null })} />
              </div>
            </details>
            <details className="td-panel">
              <summary className="font-semibold">อาชีพและความสนใจ</summary>
              <div className="space-y-6">
                <p className="td-muted">เลือกได้หลายข้อเพื่อบอกลักษณะงานและหัวข้อที่สนใจ หากเลือก “ไม่ประสงค์ระบุ” จะแทนที่คำตอบในข้อนั้น</p>
                <Multiple label="อาชีพหรือสถานะ (สูงสุด 5 ข้อ)" options={OCCUPATION_OPTIONS} values={draft.occupations}
                  limit={5} onChange={occupations => change({ occupations })} />
                <Multiple label="ความสนใจ" options={INTEREST_OPTIONS} values={draft.interests}
                  limit={20} onChange={interests => change({ interests })} />
              </div>
            </details>
          </fieldset>
          <FormActions saving={saving} error={error} cancel={destination}
            label={next === '/my-surveys/create' ? 'บันทึกและไปสร้างโครงการ' : next === '/surveys' ? 'บันทึกและดูแบบสอบถาม' : areaOf(from) ? 'บันทึกและกลับโปรไฟล์' : completed ? 'บันทึกการแก้ไข' : 'บันทึกและไปหน้าแรก'} />
        </form>
      )}
    </OnboardingShell>
  );
}
