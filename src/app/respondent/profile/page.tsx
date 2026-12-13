import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { RespondentProfileForm } from '@/components/profile/RespondentProfileForm';
import { StatusBadge } from '@/components/ui/StatusBadge';

export const dynamic = 'force-dynamic';

export default async function RespondentProfilePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: userRow }, { data: rp }, { data: identity }, { data: attributes }] =
    await Promise.all([
      supabase.from('users').select('display_name').eq('id', user.id).maybeSingle(),
      supabase.from('respondent_profiles').select('*').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('identity_verifications')
        .select('provider, environment, status, verified_at, expires_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('profile_attributes')
        .select('attribute_key, source, verification_status, updated_at')
        .eq('user_id', user.id),
    ]);

  const kycConfig = getIdentityProviderStatus();
  const shortUserId = `TD-${user.id.slice(0, 8).toUpperCase()}`;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-extrabold tracking-widest text-[var(--ci-orange-accessible)]">
          RESPONDENT PROFILE
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[var(--ci-ink)] sm:text-3xl">
          โปรไฟล์และการยืนยันตัวตน
        </h1>
        <p className="mt-1 text-sm text-[var(--ci-muted)]">
          ข้อมูลนี้ใช้สำหรับจับคู่กลุ่มตัวอย่างแบบไม่เปิดเผยชื่อจริงให้ผู้วิจัย
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="ci-card p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--ci-ink)]">ข้อมูลผู้ตอบ (Self-reported)</h2>
            <StatusBadge tone="peach">{shortUserId}</StatusBadge>
          </div>

          <RespondentProfileForm
            initialValues={{
              displayName: userRow?.display_name ?? '',
              ageBand: rp?.age_band ?? '',
              gender: rp?.gender ?? 'ไม่ระบุ',
              province: rp?.province ?? '',
              occupation: rp?.occupation ?? '',
              education: rp?.education ?? 'ไม่ระบุ',
              incomeBand: rp?.income_band ?? 'ไม่ระบุ',
              is18PlusDeclared: Boolean(rp?.is_18_plus_declared),
            }}
          />
        </section>

        <div className="space-y-6">
          <section className="ci-card p-6">
            <StatusBadge tone={identity?.status === 'verified' ? 'success' : 'warning'}>
              {identity?.status ?? 'unverified'}
            </StatusBadge>
            <h2 className="mt-3 text-lg font-bold text-[var(--ci-ink)]">สถานะการยืนยันตัวตน (e-KYC)</h2>
            <p className="mt-1 text-sm font-semibold text-[var(--ci-ink)]">{kycConfig.labelTh}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ci-muted)]">
              {kycConfig.descriptionTh}
            </p>

            <div className="ci-notice mt-4 text-xs">
              ระบบเก็บเฉพาะสถานะและเลขอ้างอิงจากผู้ให้บริการที่ได้รับอนุญาต
              และไม่รับหรือเก็บเลขบัตรประชาชนดิบผ่านแบบฟอร์มทั่วไป
            </div>
          </section>

          <section className="ci-card p-6">
            <h2 className="text-base font-bold text-[var(--ci-ink)]">แหล่งที่มาของข้อมูลคุณสมบัติ</h2>
            <p className="mt-1 text-xs text-[var(--ci-muted)]">
              แยกสถานะระหว่างข้อมูลที่ผู้ใช้กรอกเอง (self_reported) กับข้อมูลจากผู้ให้บริการยืนยันตัวตน
            </p>
            {attributes && attributes.length > 0 ? (
              <ul className="mt-3 space-y-2 text-xs">
                {attributes.map((attr) => (
                  <li
                    key={attr.attribute_key}
                    className="flex items-center justify-between rounded-lg border border-[var(--ci-line)] px-3 py-2"
                  >
                    <span className="font-semibold text-[var(--ci-ink)]">
                      {attr.attribute_key}
                    </span>
                    <span className="text-[var(--ci-muted)]">
                      {attr.source} · {attr.verification_status}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-[var(--ci-muted)]">
                ยังไม่มีบันทึกคุณสมบัติ — บันทึกโปรไฟล์ด้านซ้ายเพื่อเริ่มต้น
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
