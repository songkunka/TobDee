'use client';

import { DeeDee } from '@/components/brand/DeeDee';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import { GENDER_OPTIONS, PROVINCE_OPTIONS } from '@/modules/profiles/options';
import { calculateResponseCostSatang } from '@/modules/config/pricing';
import {
  type Publication,
  satangFromInput,
  documentNames,
} from '@/modules/surveys/publication';
import { projectStatusMeta } from './collector-meta';
import './collector-pages.css';

const issues: Record<string, [string, string]> = {
  MISSING_QUESTIONS: ['เพิ่มคำถามอย่างน้อย 1 ข้อ', 'edit'],
  MISSING_CONSENT: ['เขียนคำชี้แจงและขอความยินยอม', 'edit'],
  MISSING_QUOTA: ['กำหนดจำนวนผู้ตอบ', 'target'],
  MISSING_AI_ETHICS_SCREENING: ['ตรวจความเสี่ยงเบื้องต้น', 'ethics'],
  CATEGORY_BLOCKED_IN_MVP: ['ยังไม่รองรับโครงการประเภทนี้', 'metadata'],
  ETHICS_REVIEW_MISSING_OR_NOT_APPROVED: ['ต้องได้รับอนุมัติจริยธรรมจากผู้ตรวจ', 'ethics'],
  ETHICS_APPROVAL_EXPIRED: ['ผลอนุมัติหมดอายุ ต้องตรวจใหม่', 'ethics'],
  DOCUMENTS: ['ตรวจเอกสารที่ขาดหรือรอยืนยัน', 'ethics'],
  ADMIN_REVIEW_REQUIRED: ['ต้องได้รับอนุมัติจากผู้ดูแล', 'approval'],
  INSUFFICIENT_PROJECT_FUNDING: ['งบประมาณยังไม่พอ', 'budget'],
  UNSUPPORTED: ['ตรวจเงื่อนไขเดิมที่ยังไม่รองรับ', 'target'],
  IN_REVIEW: ['รอผู้ตรวจดำเนินการ', 'approval'],
  LOCKED: ['สถานะนี้ยังเผยแพร่ซ้ำไม่ได้', 'target'],
};

const docStatus: Record<string, string> = {
  MISSING: 'ยังไม่ได้แนบ',
  UPLOADED: 'รอตรวจ',
  VERIFIED: 'ตรวจแล้ว',
  NEEDS_REVISION: 'ต้องแก้ไข',
  EXPIRED: 'หมดอายุ',
  REJECTED: 'ไม่ผ่าน',
};

const publishedMessage = 'เผยแพร่โครงการแล้ว';

const money = (n: number) =>
  (n / 100).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' บาท';

export function ProjectSetup({ projectId }: { projectId: string }) {
  const base = '/api/v1/my-surveys/' + projectId + '/';
  const [data, setData] = useState<Publication>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    apiRequest<Publication>(base + 'publish').then((result) => {
      if (!current) return;
      if (result.ok) setData(result.data);
      else setError('โหลดข้อมูลไม่ได้ ตรวจสิทธิ์เจ้าของและการเชื่อมต่อ แล้วลองอีกครั้ง');
      setBusy(false);
    });
    return () => {
      current = false;
    };
  }, [base, reload]);

  function refresh() {
    setBusy(true);
    setError('');
    setReload((n) => n + 1);
  }

  async function run(task: () => Promise<boolean>, success: string) {
    if (busy || !data?.sandbox || data.locked) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      if (await task()) {
        setMessage(success);
        refresh();
        return;
      }
    } catch {
      /* Do not expose storage or server internals */
    }
    setError('ทำรายการไม่สำเร็จ กรุณาตรวจสถานะล่าสุดแล้วลองใหม่อีกครั้ง');
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="cp-anchor-nav" aria-label="ตั้งค่าโครงการ">
          <a href="#metadata">1. ข้อมูลโครงการ</a>
          <a href="#target">2. กลุ่มเป้าหมายและงบประมาณ</a>
          <a href="#ethics">3. จริยธรรมและการตรวจ</a>
          <a href="#summary">4. ตรวจความพร้อมและเผยแพร่</a>
        </nav>
        <button
          type="button"
          className="cp-btn-secondary"
          disabled={busy}
          onClick={refresh}
        >
          ตรวจสถานะล่าสุด
        </button>
      </div>

      {(busy || (!data && !error) || message) && (
        <div
          role="status"
          className={message ? 'cp-notice cp-notice-success' : 'cp-notice'}
        >
          {busy || (!data && !error) ? 'กำลังตรวจสอบสถานะล่าสุด…' : message}
          {!busy && !error && message === publishedMessage && data?.versionPublished && (
            <DeeDee pose="news" placement="inline" />
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="cp-notice cp-notice-error">
          {error}
        </div>
      )}

      {data && (
        <Settings
          key={
            data.updatedAt +
            ':' +
            data.projectStatus +
            ':' +
            data.available +
            ':' +
            data.screened +
            ':' +
            JSON.stringify(data.documents)
          }
          d={data}
          base={base}
          editor={'/my-surveys/' + projectId + '/edit'}
          busy={busy}
          run={run}
        />
      )}
    </div>
  );
}

function Settings({
  d,
  base,
  editor,
  busy,
  run,
}: {
  d: Publication;
  base: string;
  editor: string;
  busy: boolean;
  run: (task: () => Promise<boolean>, success: string) => void;
}) {
  const [province, setProvince] = useState(d.criteria.province ?? '');
  const [gender, setGender] = useState(d.criteria.gender ?? '');
  const [target, setTarget] = useState(String(d.target || ''));
  const [reward, setReward] = useState((d.reward / 100).toFixed(2));
  const [confirm, setConfirm] = useState(false);

  const count = Number(target);
  const satang = satangFromInput(reward);
  const cost =
    satang !== null && /^\d+$/.test(target) && count >= 1 && count <= 100000
      ? calculateResponseCostSatang(satang, d.bps)
      : null;

  const dirty =
    count !== d.target ||
    satang !== d.reward ||
    province !== (d.criteria.province ?? '') ||
    gender !== (d.criteria.gender ?? '');
  const disabled = busy || d.locked || !d.sandbox || !d.supported;
  const blocked = disabled || dirty;
  const shortfall = Math.max(0, d.required - d.available);
  const amount = Math.min(shortfall, 100000000);
  const published = d.versionPublished;
  const snapshot = {
    versionId: d.versionId,
    updatedAt: d.updatedAt,
    required: d.required,
  };
  const st = projectStatusMeta(d.projectStatus);

  const post = async (
    path: string,
    body: unknown,
    headers?: Record<string, string>,
  ) =>
    (
      await apiRequest(base + path, {
        method: 'POST',
        body: JSON.stringify(body),
        headers,
      })
    ).ok;

  function save() {
    run(
      async () =>
        (
          await apiRequest(base + 'targeting', {
            method: 'PUT',
            body: JSON.stringify({
              versionId: d.versionId,
              updatedAt: d.updatedAt,
              rewardSatang: satang,
              criteria_json: {
                gender: gender || undefined,
                province: province || undefined,
              },
              quotas: [{ label: d.quotaLabel, target_count: count, criteria_json: {} }],
            }),
          })
        ).ok,
      'บันทึกกลุ่มเป้าหมายและงบประมาณแล้ว',
    );
  }

  async function upload(file: File, type: string) {
    const extension = (
      { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' } as Record<
        string,
        string
      >
    )[file.type];
    if (!extension || !file.size || file.size > 10485760) return false;
    const result = await apiRequest<{
      uploadUrl: string;
      path: string;
      isMock: boolean;
    }>(base + 'ethics-docs/upload-url', {
      method: 'POST',
      body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size, extension }),
    });
    if (!result.ok || result.data.isMock) return false;
    const url = new URL(result.data.uploadUrl);
    const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (
      !endpoint ||
      url.origin !== new URL(endpoint).origin ||
      !url.pathname.startsWith('/storage/v1/object/upload/sign/ethics-docs/')
    )
      return false;
    const form = new FormData();
    form.append('cacheControl', '3600');
    form.append('', file);
    if (
      !(
        await fetch(url, {
          method: 'PUT',
          body: form,
          credentials: 'omit',
          redirect: 'error',
        })
      ).ok
    )
      return false;
    return post('ethics-docs', {
      doc_type: type,
      approved_version_id: d.versionId,
      storage_path: result.data.path,
      mime_type: file.type,
      size_bytes: file.size,
    });
  }

  const readyForCheck =
    !blocked &&
    d.target > 0 &&
    d.questionCount > 0 &&
    !d.blockers.includes('MISSING_CONSENT');

  return (
    <>
      {!d.sandbox && (
        <div className="cp-notice">
          โหมดอ่านอย่างเดียว สามารถคำนวณงบประมาณเบื้องต้นได้
        </div>
      )}

      {/* Step 2: Targeting, Quota & Budget */}
      <section className="cp-card space-y-4" id="target">
        <div className="cp-card-head">
          <div>
            <h2>2. กลุ่มเป้าหมาย โควตา และงบประมาณ</h2>
            <p>
              ผู้ตอบหนึ่งคนตอบได้ครั้งเดียว และต้องผ่านเงื่อนไขอายุ 18 ปีขึ้นไปพร้อมการยืนยันตัวตน
            </p>
          </div>
        </div>

        {!d.supported ? (
          <p className="cp-hint">มีหลายโควตาหรือเงื่อนไขพิเศษ ระบบจะเก็บค่าเดิมไว้</p>
        ) : (
          <fieldset
            className="cp-form-grid"
            disabled={busy || d.locked || d.settingsFrozen}
          >
            <div className="cp-field">
              <label htmlFor="ps-province">จังหวัดปัจจุบัน</label>
              <select
                id="ps-province"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
              >
                <option value="">ทุกจังหวัด</option>
                {PROVINCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="cp-field">
              <label htmlFor="ps-gender">เพศ</label>
              <select
                id="ps-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="">ทุกเพศ</option>
                {GENDER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="cp-field">
              <label htmlFor="ps-target">จำนวนผู้ตอบ (1–100,000 คน)</label>
              <input
                id="ps-target"
                inputMode="numeric"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>

            <div className="cp-field">
              <label htmlFor="ps-reward">รางวัลต่อคน (0–5,000 บาท)</label>
              <input
                id="ps-reward"
                inputMode="decimal"
                value={reward}
                onChange={(e) => setReward(e.target.value)}
              />
            </div>
          </fieldset>
        )}

        {d.settingsFrozen && !d.locked && (
          <div className="cp-notice">
            ตั้งค่ารุ่นนี้คงที่หลังเริ่มตรวจ หากต้องการเปลี่ยน ให้{' '}
            <a className="td-link" href={editor}>
              แก้และบันทึกร่างรุ่นใหม่
            </a>{' '}
            แล้วตั้งโควตาและตรวจใหม่
          </div>
        )}

        <div id="budget" className="cp-calc-box" aria-live="polite">
          <strong style={{ fontSize: 15 }}>
            ประมาณการงบประมาณ {dirty && '· ยังไม่ได้บันทึก'}
          </strong>
          {cost ? (
            <>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--td-muted)' }}>
                รางวัล {money(cost.respondentRewardSatang)} + ค่าบริการ {d.bps / 100}% (
                {money(cost.platformFeeSatang)}) ต่อคน
              </p>
              <div className="cp-calc-total">
                {count.toLocaleString()} คน × {money(cost.totalPerResponseSatang)} ={' '}
                {money(cost.totalPerResponseSatang * count)}
              </div>
            </>
          ) : (
            <p className="cp-hint" style={{ margin: 0 }}>
              กรอกจำนวนเต็มตามช่วงที่กำหนด และรางวัลทศนิยมไม่เกิน 2 ตำแหน่ง
            </p>
          )}
          <p className="cp-hint" style={{ margin: 0 }}>
            ยอดพร้อมใช้ {money(d.available)} · กันไว้แล้ว {money(d.reserved)}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {!d.locked && !d.settingsFrozen && (
            <button
              type="button"
              className="cp-btn-primary"
              disabled={disabled || !dirty || !cost}
              onClick={save}
            >
              บันทึกการตั้งค่า
            </button>
          )}

          {!dirty && !d.locked && shortfall > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="cp-hint">ยังขาด {money(shortfall)}</span>
              <button
                type="button"
                className="cp-btn-secondary"
                disabled={blocked}
                onClick={() =>
                  run(
                    () =>
                      post(
                        'topup',
                        { amount_satang: amount },
                        {
                          'Idempotency-Key': [
                            d.versionId,
                            d.available,
                            d.required,
                          ].join('-'),
                        },
                      ),
                    'เติมงบประมาณแล้ว',
                  )
                }
              >
                เติมงบประมาณ {money(amount)}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Step 3: Ethics & Review */}
      <section className="cp-card space-y-4" id="ethics">
        <div className="cp-card-head">
          <div>
            <h2>3. จริยธรรมและการตรวจสอบ</h2>
            <p>
              บันทึกคำถาม ความยินยอม และโควตาก่อนเริ่มคัดกรองหรือแนบเอกสารประกอบ
            </p>
          </div>
          <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
        </div>

        <p className="cp-hint" style={{ margin: 0 }}>
          การคัดกรองเบื้องต้นช่วยแนะนำความเหมาะสม ส่วนการอนุมัติโครงการขึ้นอยู่กับผู้ตรวจพิจารณา
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {d.screened ? (
            <span className="cp-pill cp-pill-success">คัดกรองเรียบร้อยแล้ว</span>
          ) : (
            <button
              type="button"
              className="cp-btn-secondary"
              disabled={!readyForCheck}
              onClick={() =>
                run(
                  () =>
                    post('ai-review', {
                      versionId: d.versionId,
                      reviewType: 'ethics',
                    }),
                  'คัดกรองเรียบร้อยแล้ว',
                )
              }
            >
              ตรวจความเสี่ยงเบื้องต้น
            </button>
          )}

          {d.canSubmit && (
            <button
              type="button"
              className="cp-btn-primary"
              disabled={blocked}
              onClick={() =>
                run(
                  () => post('publish', { ...snapshot, action: 'review' }),
                  'ส่งให้ผู้ตรวจพิจารณาแล้ว',
                )
              }
            >
              ส่งให้ผู้ตรวจพิจารณา
            </button>
          )}
        </div>

        <p style={{ margin: 0, fontSize: 13.5 }}>
          {d.ethicsRequired
            ? 'หมวดหมู่นี้ต้องผ่านการพิจารณาจริยธรรม (EC/IRB) สำหรับรุ่นนี้'
            : 'หมวดหมู่นี้ไม่บังคับการอนุมัติ EC/IRB'}
        </p>

        {d.documents.length > 0 && (
          <div className="space-y-3">
            <p className="cp-hint" style={{ margin: 0 }}>
              {d.storageReady
                ? 'รองรับไฟล์ PDF, PNG หรือ JPEG ขนาดไม่เกิน 10 MB'
                : 'ไม่สามารถอัปโหลดไฟล์ได้ในขณะนี้'}
            </p>
            {d.documents.map((doc) => (
              <div className="cp-answer-item space-y-2" key={doc.type}>
                <strong>
                  {documentNames[doc.type] ?? doc.type} ·{' '}
                  {docStatus[doc.status] ?? doc.status}
                </strong>
                {d.storageReady && !['VERIFIED', 'UPLOADED'].includes(doc.status) && (
                  <label className="cp-field">
                    <span>แนบเอกสาร {documentNames[doc.type] ?? doc.type}</span>
                    <input
                      className="w-full min-w-0"
                      type="file"
                      disabled={!readyForCheck}
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file)
                          run(() => upload(file, doc.type), 'แนบเอกสารแล้ว รอผู้ตรวจ');
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            ))}
          </div>
        )}

        <div id="approval" className="cp-hint">
          {d.projectStatus === 'ADMIN_REVIEW' && <p>รอผู้ดูแลตรวจโครงการ</p>}
          {d.projectStatus === 'DOCUMENT_REVIEW' && <p>รอผู้ตรวจเอกสารพิจารณา</p>}
        </div>
      </section>

      {/* Step 4: Readiness Check & Publish */}
      <section className="cp-card space-y-4" id="summary">
        <div className="cp-card-head">
          <div>
            <h2>4. {published ? 'โครงการเผยแพร่แล้ว' : 'ตรวจความพร้อมก่อนเผยแพร่'}</h2>
            <p>
              รุ่น {d.versionNumber} · {d.questionCount} ข้อ · ประมาณ {d.minutes} นาที · ตอบครบแล้ว{' '}
              {d.completed} จาก {d.target} คน
            </p>
          </div>
        </div>

        <dl className="cp-dl">
          <div>
            <dt>คุณสมบัติกลุ่มเป้าหมาย</dt>
            <dd>
              {d.supported
                ? `${PROVINCE_OPTIONS.find((o) => o.value === d.criteria.province)?.label ?? 'ทุกจังหวัด'} · ${GENDER_OPTIONS.find((o) => o.value === d.criteria.gender)?.label ?? 'ทุกเพศ'}`
                : 'เงื่อนไขเฉพาะโครงการ'}
            </dd>
          </div>
          <div>
            <dt>งบประมาณรวมที่ต้องกันไว้</dt>
            <dd>
              {money(d.required)} ({d.target} คน · รางวัล {money(d.reward)} + ค่าบริการ{' '}
              {money(d.fee)})
            </dd>
          </div>
        </dl>

        {dirty && <p className="cp-hint">ค่าที่แก้ไขด้านบนยังไม่ถูกบันทึกในสรุปนี้</p>}

        {!published && (
          <>
            {d.blockers.length ? (
              <div>
                <h3 style={{ fontSize: 14.5, margin: 0 }}>รายการที่ต้องดำเนินการก่อนเผยแพร่</h3>
                <ul className="cp-blockers">
                  {d.blockers.map((code) => {
                    const [text, link] = issues[code] ?? [code, 'approval'];
                    return (
                      <li key={code}>
                        <a href={link === 'edit' ? editor : '#' + link}>
                          <span>{text}</span>
                          <span>→</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <div className="cp-notice cp-notice-success">
                ผ่านเงื่อนไขที่ตรวจสอบทั้งหมด พร้อมเผยแพร่โครงการแล้ว
              </div>
            )}

            <p className="cp-hint" style={{ margin: 0 }}>
              เมื่อเผยแพร่ ระบบจะกันงบประมาณตามโควตาและล็อกแบบสอบถามรุ่นนี้
            </p>

            <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                disabled={blocked || !!d.blockers.length}
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
              />
              <span>ตรวจเงื่อนไขและงบประมาณแล้ว</span>
            </label>

            <div>
              <button
                type="button"
                className="cp-btn-primary"
                disabled={blocked || !!d.blockers.length || !confirm}
                onClick={() =>
                  run(
                    () => post('publish', { ...snapshot, action: 'publish' }),
                    publishedMessage,
                  )
                }
              >
                เผยแพร่โครงการ
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
