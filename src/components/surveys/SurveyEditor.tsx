'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import { surveyDraftUpdateSchema } from '@/modules/surveys/schemas';
import { editorKey as makeKey, move, newQuestion, normalize, problem, type Draft, type EditorData, type Section } from '@/modules/surveys/builder';
import { focusEditor, QuestionCard, type EditableQuestion } from './QuestionCard';
import { SurveyPreview } from './SurveyPreview';
import { useConfirmation } from './ConfirmDialog';
import './builder.css';

type EditableSection = Omit<Section, 'questions'> & { questions: EditableQuestion[] };
type EditableDraft = Omit<Draft, 'sections'> & { sections: EditableSection[] };
type Saved = { surveyVersionId: string; versionNumber: number; updatedAt: string; createdNewVersion: boolean };

function editable(data: Draft): EditableDraft {
  return { ...data, sections: data.sections.map(section => ({
    ...section, questions: section.questions.map(q => ({ ...q, editorKey: makeKey() })),
  })) };
}

export function SurveyEditor({ projectId, accountId }: { projectId: string; accountId: string }) {
  const url = '/api/v1/my-surveys/' + encodeURIComponent(projectId) + '/survey';
  const [load, setLoad] = useState(0);
  const [source, setSource] = useState<EditorData>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<EditorData>(url, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (result.ok) setSource(result.data);
      else setError(result.error.code === 'ERR_NOT_FOUND' ? 'ไม่พบแบบสอบถามหรือคุณไม่มีสิทธิ์แก้ไขโครงการนี้' :
        result.error.code === 'ERR_UNAUTHENTICATED' ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' : 'โหลดแบบสอบถามไม่ได้');
    });
    return () => controller.abort();
  }, [url, load]);
  return (
    <div className="sb space-y-4">
      <Link className="td-link" href={'/my-surveys/' + projectId}>← กลับไปที่โครงการ</Link>
      {error ? <div className="td-panel">
        <p role="alert">{error}</p>
        <button className="td-link" onClick={() => { setError(''); setLoad(n => n + 1); }}>ลองอีกครั้ง</button>
      </div> : source ? <Editor source={source} url={url} backupKey={'tobdee:form:' + accountId + ':' + projectId} />
        : <p role="status">กำลังโหลดแบบสอบถาม…</p>}
    </div>
  );
}

function Editor({ source, url, backupKey }: { source: EditorData; url: string; backupKey: string }) {
  const [version, setVersion] = useState(source.version);
  const [draft, setDraft] = useState(() => editable(source.draft));
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [recovery, setRecovery] = useState<Draft>();
  const [localCopy, setLocalCopy] = useState(false);
  const saveLock = useRef(false);
  const { ask, dialog } = useConfirmation();
  const count = draft.sections.reduce((sum, s) => sum + s.questions.length, 0);
  const locked = version && (version.is_locked || version.status !== 'DRAFT');

  useEffect(() => {
    // Read only after a fresh owner-authorized GET, and never overlay a newer server revision.
    try {
      const raw = sessionStorage.getItem(backupKey);
      if (!raw) return;
      const copy = JSON.parse(raw);
      const parsed = surveyDraftUpdateSchema.safeParse(copy.draft);
      if (parsed.success && copy.id === (source.version?.id ?? null) &&
          copy.updated === (source.version?.updated_at ?? null)) setRecovery(parsed.data);
      else setStatus('สำเนาในแท็บไม่ตรงกับฉบับล่าสุด จึงใช้ข้อมูลจากเซิร์ฟเวอร์');
    } catch { /* The server editor also works without browser storage. */ }
  }, [backupKey, source]);

  useEffect(() => {
    if (!dirty || localCopy) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true; }
    function navigate(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link || link.target === '_blank' || link.hash || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      ask({
        title: 'ทิ้งการแก้ไขและออกจากหน้านี้?',
        description: 'การแก้ไขที่ยังไม่ได้บันทึกในแบบสอบถาม “' + source.title + '” จะหายไป',
        action: 'ทิ้งและออก',
        onConfirm: () => {
          if (!link.isConnected) return;
          // Replay the original link through Next.js without prompting twice.
          document.removeEventListener('click', navigate, true);
          window.removeEventListener('beforeunload', warn);
          link.click();
          document.addEventListener('click', navigate, true);
          window.addEventListener('beforeunload', warn);
        },
      });
    }
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', navigate, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', navigate, true);
    };
  }, [dirty, localCopy, ask, source.title]);

  function change(patch: Partial<EditableDraft>) {
    setDraft(old => ({ ...old, ...patch }));
    setDirty(true);
    setError('');
    setStatus('');
    setLocalCopy(false);
  }

  function updateSection(index: number, patch: Partial<EditableSection>) {
    change({ sections: draft.sections.map((section, i) => i === index ? { ...section, ...patch } : section) });
  }

  function backup() {
    if (problem(draft)) return;
    try {
      sessionStorage.setItem(backupKey, JSON.stringify({
        draft: normalize(draft), id: version?.id ?? null, updated: version?.updated_at ?? null,
      }));
      setLocalCopy(true);
      setRecovery(undefined);
      setError('');
    } catch { setError('เก็บสำเนาไม่ได้ โปรดเปิดหน้านี้ไว้แล้วลองบันทึกอีกครั้ง'); }
  }

  async function save() {
    if (saveLock.current) return;
    const issue = problem(draft);
    if (issue) { setError(issue); return; }
    const clean = surveyDraftUpdateSchema.parse(normalize(draft));
    saveLock.current = true;
    setSaving(true);
    setError('');
    setStatus('');
    const result = await apiRequest<Saved>(url, {
      method: 'PUT', body: JSON.stringify({ ...clean, base: version && { id: version.id, updated_at: version.updated_at } }),
    });
    saveLock.current = false;
    setSaving(false);
    if (!result.ok) {
      const { code, details } = result.error;
      setError(details?.reason === 'draft_conflict' ? 'มีการบันทึกฉบับใหม่จากที่อื่น ร่างนี้ยังไม่ถูกเขียนทับ โปรดเปรียบเทียบกับฉบับล่าสุดในแท็บใหม่' :
        code === 'ERR_BACKEND_NOT_CONFIGURED' ? 'เซิร์ฟเวอร์ยังไม่พร้อมบันทึกร่าง เก็บสำเนาในแท็บนี้เพื่อแก้ต่อหลังโหลดหน้าใหม่ได้' :
        code === 'ERR_UNAUTHENTICATED' || code === 'ERR_NOT_FOUND' ? 'เซสชันหมดอายุหรือไม่มีสิทธิ์บันทึก โปรดตรวจบัญชีของคุณ' :
        'บันทึกไม่สำเร็จ ข้อมูลยังอยู่ในหน้านี้ กรุณาลองอีกครั้ง');
      return;
    }
    const saved = result.data;
    setVersion({ id: saved.surveyVersionId, version_number: saved.versionNumber,
      updated_at: saved.updatedAt, is_locked: false, status: 'DRAFT' });
    setDraft(editable(clean));
    setPreview(false);
    setDirty(false);
    setRecovery(undefined);
    setLocalCopy(false);
    try { sessionStorage.removeItem(backupKey); } catch { /* Saved on server. */ }
    setStatus(saved.createdNewVersion && version
      ? 'บันทึกเป็นร่างใหม่แล้ว โปรดตรวจกลุ่มเป้าหมายและตั้งโควตาใหม่ก่อนเผยแพร่'
      : 'บันทึกร่างแล้ว');
  }

  function discardCopy() {
    try { sessionStorage.removeItem(backupKey); } catch { return; }
    setRecovery(undefined);
    setLocalCopy(false);
  }

  return (
    <>
      {dialog}
      <header className="sb-title td-panel">
        <p className="td-muted">แบบสอบถาม · {count} ข้อ {version && ' · ฉบับที่ ' + version.version_number}</p>
        <h1>{source.title}</h1>
        {locked && <p>ฉบับนี้ถูกล็อกแล้ว บันทึกเพื่อสร้างร่างใหม่โดยไม่แก้คำถามหรือคำตอบเดิม</p>}
      </header>
      {recovery && <div className="td-feature">
        <strong>พบสำเนาในแท็บนี้ที่ยังไม่ได้บันทึกบนเซิร์ฟเวอร์</strong>
        <div className="flex flex-wrap gap-3">
          <button className="td-link" onClick={() => {
            change(editable(recovery)); setLocalCopy(true); setRecovery(undefined);
          }}>เปิดสำเนาในแท็บ</button>
          <button className="td-link" onClick={discardCopy}>ลบสำเนาและใช้ฉบับบนเซิร์ฟเวอร์</button>
        </div>
      </div>}
      <div className="sb-tools">
        <div className="td-row">
          <button className="td-outline" aria-pressed={preview} disabled={saving || !!recovery}
            onClick={() => { setPreview(!preview); focusEditor('sb-content'); }}>
            {preview ? 'กลับไปแก้ไข' : 'พรีวิวมุมผู้ตอบ'}
          </button>
          <button className="td-primary" disabled={saving || !dirty || !!recovery} onClick={save}>
            {saving ? 'กำลังบันทึก…' : 'บันทึกร่าง'}
          </button>
        </div>
        <p className="td-muted" role="status">{saving ? 'กำลังบันทึกร่าง…' : localCopy ?
          'เก็บไว้ในแท็บนี้เท่านั้น ปิดแท็บแล้วสำเนาจะหาย ยังไม่ได้บันทึกบนเซิร์ฟเวอร์' :
          status || (dirty ? 'มีการแก้ไขที่ยังไม่บันทึก' : 'บันทึกร่างได้โดยไม่เผยแพร่')}</p>
        {error && <div className="sb-error" role="alert">{error}
          {!problem(draft) && !localCopy && <button className="td-link ml-2" onClick={backup}>เก็บสำเนาในแท็บนี้</button>}
        </div>}
        {localCopy && <button className="td-link" onClick={discardCopy}>ลบสำเนาในแท็บ</button>}
      </div>
      <div id="sb-content" tabIndex={-1}>
        {preview ? <SurveyPreview draft={draft} /> : (
          <fieldset className="td-form min-w-0 space-y-5" aria-label="แก้ไขคำถาม" disabled={saving || !!recovery}>
            <details className="td-panel">
              <summary>เวลาและความยินยอม · {draft.estimated_minutes || '–'} นาที</summary>
              <div className="space-y-4">
                <div className="sb-line">
                  <label className="td-field">เวลาที่ใช้ (นาที)
                    <input type="number" min={1} max={180} value={draft.estimated_minutes || ''}
                      onChange={e => change({ estimated_minutes: Number(e.target.value) })} />
                  </label>
                  <label className="td-field">ฉบับความยินยอม
                    <input maxLength={30} value={draft.consent_version}
                      onChange={e => change({ consent_version: e.target.value })} />
                  </label>
                </div>
                <label className="td-field">ข้อความขอความยินยอมก่อนเริ่มตอบ
                  <span className="td-muted">ระบุผู้เก็บข้อมูล ช่องทางติดต่อ วัตถุประสงค์ ผู้รับ ระยะเวลาเก็บ และวิธีถอนตัว หลีกเลี่ยงคำถามที่ระบุตัวตนหรือขอข้อมูลอ่อนไหว ใช้ข้อมูลจำลองเท่านั้น</span>
                  <textarea rows={4} maxLength={10000} value={draft.consent_content_snapshot}
                    onChange={e => change({ consent_content_snapshot: e.target.value })} />
                </label>
              </div>
            </details>
            {draft.sections.map((section, i) => {
              const questions = section.questions;
              const replace = (next: EditableQuestion[]) => updateSection(i, { questions: next });
              return (
                <section key={i} className="space-y-4">
                  <div className="td-row">
                    <h2>{section.title || 'ส่วนที่ ' + (i + 1)}</h2>
                    <span className="td-muted">{questions.length} ข้อ</span>
                  </div>
                  <details className="sb-section">
                    <summary>แก้ชื่อและคำอธิบายส่วนนี้</summary>
                    <label className="td-field">ชื่อส่วน
                      <input maxLength={200} value={section.title} onChange={e => updateSection(i, { title: e.target.value })} />
                    </label>
                    <label className="td-field">คำอธิบาย
                      <textarea maxLength={1000} value={section.description} onChange={e => updateSection(i, { description: e.target.value })} />
                    </label>
                  </details>
                  {!questions.length && <p className="td-muted">ยังไม่มีคำถาม เริ่มจากเพิ่มคำถามแล้วเลือกประเภทคำตอบ</p>}
                  {questions.map((q, j) => (
                    <QuestionCard key={q.editorKey} q={q} index={j} count={questions.length} ask={ask}
                      change={patch => replace(questions.map(item => item === q ? { ...q, ...patch } : item))}
                      shift={delta => {
                        replace(move(questions, j, delta));
                        focusEditor(q.editorKey);
                      }}
                      remove={() => {
                        replace(questions.filter(item => item !== q));
                        focusEditor(questions[j + 1]?.editorKey ?? questions[j - 1]?.editorKey ?? 'add-' + i);
                      }} />
                  ))}
                  <button id={'add-' + i} className="sb-add" disabled={questions.length >= 100}
                    onClick={() => {
                      const editorKey = makeKey();
                      replace([...questions, { ...newQuestion(), editorKey }]);
                      focusEditor(editorKey);
                    }}>＋ เพิ่มคำถาม</button>
                </section>
              );
            })}
          </fieldset>
        )}
      </div>
    </>
  );
}
