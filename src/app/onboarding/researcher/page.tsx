'use client';

import Link from 'next/link';
import { OnboardingShell } from '@/components/profile-ui/OnboardingShell';
import { LoadError, Loading } from '@/components/profile-ui/WorkspaceUI';
import { changedFields, useProfileEditor } from '@/components/profile-ui/useProfileEditor';
import { Choice, Multiple, FormActions } from '@/components/profile-ui/ProfileFields';
import { RESEARCH_CATEGORY_OPTIONS, RESEARCHER_TYPE_OPTIONS } from '@/modules/profiles/options';

interface Profile {
  display_name: string;
  researcher_type: string;
  institution_name: string | null;
  institution_verification_status?: string;
  research_categories: string[];
  bio: string | null;
}

const empty: Profile = {
  display_name: '', researcher_type: '', institution_name: null, research_categories: [], bio: null,
};

export default function ResearcherOnboardingPage() {
  const { draft, original, change, failed, saving, loading, error, setError, save } =
    useProfileEditor('researcher', empty);
  const destination = original ? '/researcher/profile' : '/researcher/home';
  const resetsStatus = original?.institution_verification_status &&
    original.institution_verification_status !== 'unverified';

  function submit() {
    if (!draft.display_name.trim()) {
      setError('กรุณาใส่ชื่อที่ต้องการแสดง');
      return;
    }
    const patch = changedFields(original ?? empty, {
      display_name: draft.display_name.trim(),
      researcher_type: draft.researcher_type,
      institution_name: draft.institution_name?.trim() || null,
      research_categories: draft.research_categories,
      bio: draft.bio?.trim() || null,
    });
    if (resetsStatus && Object.keys(patch).length &&
        !window.confirm('การบันทึกจะเปลี่ยนสถานะสังกัดเป็น “ยังไม่ยืนยัน” ต้องการบันทึกหรือไม่?')) return;
    void save(patch, destination);
  }

  return (
    <OnboardingShell rightAction={<Link className="td-link" href="/choose-role?switch=1&from=researcher">สลับบทบาท</Link>}>
      {loading ? <Loading /> : failed ? <LoadError label="โปรไฟล์" /> : (
        <form className="td-form space-y-5" onSubmit={e => { e.preventDefault(); submit(); }}>
          <h1>{original ? 'แก้ไข' : 'ตั้งค่า'}โปรไฟล์ผู้เก็บข้อมูล</h1>
          <fieldset className="td-panel space-y-5" disabled={saving}>
            <label className="td-field">ชื่อที่แสดงหรือชื่อทีม
              <input required maxLength={100} value={draft.display_name}
                onChange={e => change({ display_name: e.target.value })} />
            </label>
            <Choice label="ประเภทผู้เก็บข้อมูล" options={RESEARCHER_TYPE_OPTIONS} required
              value={draft.researcher_type} onChange={researcher_type => change({ researcher_type })} />
            <label className="td-field">สถาบันหรือองค์กร (ไม่บังคับ)
              <input maxLength={150} value={draft.institution_name ?? ''}
                onChange={e => change({ institution_name: e.target.value })} />
            </label>
            {resetsStatus && <p role="alert">การบันทึกข้อมูลจะเปลี่ยนสถานะสังกัดกลับเป็น “ยังไม่ยืนยัน”</p>}
          </fieldset>
          <details className="td-panel">
            <summary className="font-semibold">หัวข้อที่สนใจและคำแนะนำตัว (ไม่บังคับ)</summary>
            <fieldset disabled={saving} className="space-y-4">
              <Multiple label="หมวดที่สนใจ" options={RESEARCH_CATEGORY_OPTIONS}
                values={draft.research_categories} limit={RESEARCH_CATEGORY_OPTIONS.length}
                onChange={research_categories => change({ research_categories })} />
              <label className="td-field">แนะนำตัวหรือเล่าเกี่ยวกับงาน
                <textarea maxLength={500} rows={4} value={draft.bio ?? ''}
                  onChange={e => change({ bio: e.target.value })} />
              </label>
              <p className="td-muted">การกรอกโปรไฟล์ไม่ถือเป็นการรับรองจริยธรรมของโครงการ</p>
            </fieldset>
          </details>
          <FormActions saving={saving} error={error} cancel={destination}
            label={original ? 'บันทึกการแก้ไข' : 'บันทึกและไปหน้าแรก'} />
        </form>
      )}
    </OnboardingShell>
  );
}
