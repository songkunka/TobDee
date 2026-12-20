'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { logoutAction } from '@/features/auth/actions';
import { apiRequest } from '@/lib/api/client';
import { OnboardingShell } from '@/components/profile-ui/OnboardingShell';

const roles = [
  { key: 'respondent', title: 'ตอบแบบสอบถาม', help: 'หาแบบสอบถามและดูประวัติการตอบ' },
  { key: 'researcher', title: 'สร้างแบบสอบถามและเก็บข้อมูล', help: 'ดูโครงการของคุณ ส่วนการสร้างแบบสอบถามยังอยู่ระหว่างพัฒนา' },
] as const;
type Role = typeof roles[number]['key'];

interface Props {
  existingRoles: string[];
  currentRole?: Role;
  isBackOffice?: boolean;
  isSwitchMode?: boolean;
}

export function RoleOnboardingSelector({ existingRoles, currentRole, isBackOffice, isSwitchMode }: Props) {
  const router = useRouter();
  const switching = isSwitchMode && !!currentRole;
  const [selected, setSelected] = useState<Role[]>([currentRole ?? 'respondent']);
  const [first, setFirst] = useState<Role>(currentRole ?? 'respondent');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [added, setAdded] = useState<Role>();
  const destination = selected.length === 1 ? selected[0] : first;

  function choose(key: Role) {
    if (switching) {
      setSelected([key]);
    } else if (selected.includes(key)) {
      setSelected(selected.filter(role => role !== key));
    } else {
      if (!selected.length) setFirst(key);
      setSelected([...selected, key]);
    }
    setError(false);
  }

  async function submit() {
    if (!selected.length || saving) return;
    if (switching && currentRole === destination) {
      router.replace('/' + destination + '/home');
      return;
    }
    setSaving(true);
    setError(false);
    // The existing API makes the first submitted role active and retains other grants.
    const res = await apiRequest('/api/v1/me/roles', {
      method: 'POST',
      body: JSON.stringify({ roles: [destination, ...selected.filter(r => r !== destination)] }),
    });
    if (!res.ok) {
      setSaving(false);
      setError(true);
      return;
    }
    if (existingRoles.includes(destination)) {
      window.location.replace('/' + destination + '/home');
    } else {
      setAdded(destination);
      setSaving(false);
    }
  }

  return (
    <OnboardingShell rightAction={
      <form action={logoutAction}><button className="td-link" type="submit">ออกจากระบบ</button></form>
    }>
      <div className="td-panel space-y-5">
        {added ? (
          <>
            <h1 tabIndex={-1} ref={node => { node?.focus(); }}>ตั้งค่าโปรไฟล์{added === 'respondent' ? 'ผู้ตอบ' : 'ผู้เก็บข้อมูล'}</h1>
            <p className="td-muted">{added === 'respondent'
              ? 'ก่อนตอบต้องระบุปีเกิดและยืนยันอายุ 18 ปีขึ้นไป ข้อมูลอื่นเลือกกรอกภายหลังได้'
              : 'ระบุชื่อที่แสดงและประเภทผู้เก็บข้อมูล เพื่อเริ่มจัดการโปรไฟล์ของคุณ'}</p>
            <div className="flex flex-wrap gap-4">
              <Link className="td-primary" href={'/onboarding/' + added}>ตั้งค่าโปรไฟล์</Link>
              <Link className="td-link" href={'/' + added + '/home'}>ข้ามไปหน้าแรก</Link>
            </div>
          </>
        ) : (
          <>
            <h1>{switching ? 'สลับบทบาท' : 'อยากใช้ตอบดีทำอะไร?'}</h1>
            <p className="td-muted">{switching
              ? 'เลือกบทบาทที่จะใช้ครั้งนี้ บทบาทเดิมและข้อมูลของคุณจะยังอยู่'
              : 'เลือกได้ทั้งสองบทบาทในบัญชีเดียว สลับหรือเพิ่มบทบาทภายหลังได้'}</p>
            <fieldset disabled={saving} className="space-y-3">
              <legend className="sr-only">{switching ? 'เลือกหนึ่งบทบาท' : 'เลือกบทบาทที่ต้องการ'}</legend>
              {roles.map(({ key, title, help }) => (
                <label key={key} className="td-role">
                  <input type={switching ? 'radio' : 'checkbox'} name="role" checked={selected.includes(key)}
                    onChange={() => choose(key)} />
                  <span>
                    <strong>{title}</strong>
                    <span className="td-muted block">{help}</span>
                    <span className="text-sm font-semibold text-[var(--tb-brand-accent)]">
                      {switching && (key === currentRole ? 'กำลังใช้งาน' : existingRoles.includes(key) ? 'มีบทบาทนี้แล้ว' : 'เพิ่มบทบาทใหม่')}
                      {selected.includes(key) && (switching ? ' · เลือกแล้ว' : 'เลือกแล้ว')}
                    </span>
                  </span>
                </label>
              ))}
              {selected.length > 1 && (
                <label className="td-field">เริ่มใช้บทบาทไหนก่อน?
                  <select value={first} onChange={e => setFirst(e.target.value as Role)}>
                    {roles.map(r => <option key={r.key} value={r.key}>{r.title}</option>)}
                  </select>
                </label>
              )}
            </fieldset>
            {error && <p role="alert" className="text-[var(--tb-danger)]">บันทึกบทบาทไม่ได้ กรุณาลองอีกครั้ง</p>}
            <div className="flex flex-wrap items-center gap-4">
              <button className="td-primary" type="button" onClick={submit} disabled={saving || !selected.length}>
                {saving ? 'กำลังบันทึก…' : !switching ? 'ยืนยันบทบาท' : destination === currentRole
                  ? 'ใช้บทบาทเดิมต่อ' : existingRoles.includes(destination) ? 'สลับบทบาท' : 'เพิ่มและใช้บทบาทนี้'}
              </button>
              {switching && destination !== currentRole && !saving &&
                <Link className="td-link" href={'/' + currentRole + '/home'}>ยกเลิก</Link>}
              {isBackOffice && <Link className="td-link" href="/admin">ไปที่หน้าผู้ดูแลระบบ</Link>}
            </div>
          </>
        )}
      </div>
    </OnboardingShell>
  );
}
