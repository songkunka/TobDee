'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import { surveyDraftUpdateSchema } from '@/modules/surveys/schemas';
import {
  editorKey as makeKey,
  move,
  newQuestion,
  normalize,
  problem,
  type Draft,
  type EditorData,
  type Section,
} from '@/modules/surveys/builder';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { InfoTip } from '@/components/ui/InfoTip';
import { focusEditor, QuestionCard, type EditableQuestion } from './QuestionCard';
import { GoogleFormImportModal } from './GoogleFormImportModal';
import { SurveyPreview } from './SurveyPreview';
import { useConfirmation } from './ConfirmDialog';
import type { ImportedGoogleForm } from '@/modules/surveys/google-forms-import';
import './builder.css';

type EditableSection = Omit<Section, 'questions'> & { questions: EditableQuestion[] };
type EditableDraft = Omit<Draft, 'sections'> & { sections: EditableSection[] };
type Saved = {
  surveyVersionId: string;
  versionNumber: number;
  updatedAt: string;
  createdNewVersion: boolean;
};

function editable(data: Draft): EditableDraft {
  return {
    ...data,
    sections: data.sections.map((section) => ({
      ...section,
      questions: section.questions.map((q) => ({ ...q, editorKey: makeKey() })),
    })),
  };
}

function duplicateQuestion(q: EditableQuestion): EditableQuestion {
  const oldToNew = new Map<string, string>();
  const nextOptions = q.options.map((opt) => {
    const nextValue = makeKey();
    oldToNew.set(opt.value, nextValue);
    return { ...opt, value: nextValue };
  });

  const nextConfig: Record<string, unknown> = { ...(q.config_json ?? {}) };
  if (Array.isArray(nextConfig.expected_option_values)) {
    nextConfig.expected_option_values = nextConfig.expected_option_values.map((val) =>
      typeof val === 'string' && oldToNew.has(val) ? oldToNew.get(val)! : val,
    );
  }

  return {
    ...q,
    editorKey: makeKey(),
    config_json: nextConfig,
    options: nextOptions,
  };
}

function starterDraft(): Draft {
  return {
    consent_version: '1.0',
    consent_content_snapshot:
      'ข้อมูลจากแบบสอบถามนี้จัดเก็บในรูปแบบนามแฝงเพื่อการวิเคราะห์เท่านั้น คุณสามารถถอนความยินยอมได้ก่อนส่งคำตอบ',
    estimated_minutes: 5,
    sections: [
      {
        title: 'ส่วนที่ 1 · คำถามหลัก',
        description: '',
        sort_order: 0,
        questions: [newQuestion()],
      },
    ],
  };
}

/* -------------------------------------------------------------------------- */
/*  1. Edit Mode (/my-surveys/[id]/edit)                                      */
/* -------------------------------------------------------------------------- */
export function SurveyEditor({
  projectId,
  accountId,
  initialDescription = '',
  projectStatus = 'DRAFT',
}: {
  projectId: string;
  accountId: string;
  initialDescription?: string;
  projectStatus?: string;
}) {
  const url = '/api/v1/my-surveys/' + encodeURIComponent(projectId) + '/survey';
  const [load, setLoad] = useState(0);
  const [source, setSource] = useState<EditorData>();
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<EditorData>(url, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok) setSource(result.data);
      else
        setError(
          result.error.code === 'ERR_NOT_FOUND'
            ? 'ไม่พบแบบสอบถามหรือคุณไม่มีสิทธิ์แก้ไขโครงการนี้'
            : result.error.code === 'ERR_UNAUTHENTICATED'
              ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'
              : 'โหลดแบบสอบถามไม่ได้',
        );
    });
    return () => controller.abort();
  }, [url, load]);

  return (
    <div className="sb space-y-4">
      {error ? (
        <div className="td-panel space-y-3">
          <Link className="sb-back-link" href={'/my-surveys/' + projectId}>
            ← กลับไปที่แบบสอบถาม
          </Link>
          <p role="alert">{error}</p>
          <button
            className="sb-btn-outline"
            onClick={() => {
              setError('');
              setLoad((n) => n + 1);
            }}
          >
            ลองอีกครั้ง
          </button>
        </div>
      ) : source ? (
        <FormBuilderCore
          mode="edit"
          projectId={projectId}
          initialTitle={source.title}
          initialDescription={initialDescription}
          projectStatus={projectStatus}
          source={source}
          url={url}
          backupKey={'tobdee:form:' + accountId + ':' + projectId}
        />
      ) : (
        <div className="td-panel">
          <p role="status">กำลังโหลดแบบสอบถาม…</p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  2. Create Mode (/my-surveys/create) — Direct Google Forms Experience      */
/* -------------------------------------------------------------------------- */
export function CreateSurveyBuilder({ accountId }: { accountId: string }) {
  const initialSource: EditorData = {
    title: '',
    version: null,
    draft: starterDraft(),
  };

  return (
    <div className="sb space-y-4">
      <FormBuilderCore
        mode="create"
        initialTitle=""
        initialDescription=""
        projectStatus="DRAFT"
        source={initialSource}
        url=""
        backupKey={'tobdee:form:create:' + accountId}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  3. Shared Google Forms-Style Builder Core                                 */
/* -------------------------------------------------------------------------- */
function FormBuilderCore({
  mode,
  projectId,
  initialTitle,
  initialDescription,
  projectStatus,
  source,
  url,
  backupKey,
}: {
  mode: 'create' | 'edit';
  projectId?: string;
  initialTitle: string;
  initialDescription: string;
  projectStatus: string;
  source: EditorData;
  url: string;
  backupKey: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [metaDirty, setMetaDirty] = useState(false);

  const [version, setVersion] = useState(source.version);
  const [draft, setDraft] = useState<EditableDraft>(() => editable(source.draft));
  const [activeTarget, setActiveTarget] = useState<{ section: number; questionKey?: string }>({
    section: 0,
  });

  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [recovery, setRecovery] = useState<{
    draft: Draft;
    title?: string;
    description?: string;
  }>();
  const [localCopy, setLocalCopy] = useState(false);
  const saveLock = useRef(false);
  const skipLeaveGuard = useRef(false);
  const { ask, dialog } = useConfirmation();

  const totalQuestions = draft.sections.reduce((sum, s) => sum + s.questions.length, 0);
  const locked = Boolean(version && (version.is_locked || version.status !== 'DRAFT'));
  const canEditProjectMeta =
    mode === 'create' || projectStatus === 'DRAFT' || projectStatus === 'NEEDS_REVISION';
  const hasUnsaved = dirty || metaDirty;

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(backupKey);
      if (!raw) return;
      const copy = JSON.parse(raw);
      const parsed = surveyDraftUpdateSchema.safeParse(copy.draft);
      if (
        parsed.success &&
        copy.id === (source.version?.id ?? null) &&
        copy.updated === (source.version?.updated_at ?? null)
      ) {
        setRecovery({
          draft: parsed.data,
          title: typeof copy.title === 'string' ? copy.title : undefined,
          description: typeof copy.description === 'string' ? copy.description : undefined,
        });
      } else if (mode === 'edit') {
        setStatus('สำเนาในแท็บไม่ตรงกับฉบับล่าสุด จึงใช้ข้อมูลจากเซิร์ฟเวอร์');
      }
    } catch {
      /* Browser storage is optional. */
    }
  }, [backupKey, source, mode]);

  useEffect(() => {
    if (!hasUnsaved || localCopy) return;
    function warn(event: BeforeUnloadEvent) {
      if (skipLeaveGuard.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    function navigate(event: MouseEvent) {
      if (skipLeaveGuard.current) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link || link.target === '_blank' || link.hash || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      ask({
        title: 'ทิ้งการแก้ไขและออกจากหน้านี้?',
        description:
          'การแก้ไขที่ยังไม่ได้บันทึกในแบบสอบถาม “' +
          (title.trim() || 'แบบสอบถามไม่มีชื่อ') +
          '” จะหายไป',
        action: 'ทิ้งและออก',
        onConfirm: () => {
          if (!link.isConnected) return;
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
  }, [hasUnsaved, localCopy, ask, title]);

  function change(patch: Partial<EditableDraft>) {
    setDraft((old) => ({ ...old, ...patch }));
    setDirty(true);
    setError('');
    setStatus('');
    setLocalCopy(false);
  }

  function updateSection(index: number, patch: Partial<EditableSection>) {
    change({
      sections: draft.sections.map((section, i) =>
        i === index ? { ...section, ...patch } : section,
      ),
    });
  }

  function addQuestionAt(sectionIndex: number, afterQuestionKey?: string) {
    const targetSec = draft.sections[sectionIndex];
    if (!targetSec || targetSec.questions.length >= 100) return;
    const editorKey = makeKey();
    const fresh: EditableQuestion = { ...newQuestion(), editorKey };
    const nextQuestions = [...targetSec.questions];
    const insertIdx = afterQuestionKey
      ? nextQuestions.findIndex((q) => q.editorKey === afterQuestionKey)
      : -1;
    if (insertIdx >= 0) nextQuestions.splice(insertIdx + 1, 0, fresh);
    else nextQuestions.push(fresh);
    updateSection(sectionIndex, { questions: nextQuestions });
    setActiveTarget({ section: sectionIndex, questionKey: editorKey });
    focusEditor(editorKey);
  }

  function addSection() {
    if (draft.sections.length >= 20) return;
    const nextIdx = draft.sections.length;
    change({
      sections: [
        ...draft.sections,
        {
          title: 'ส่วนที่ ' + (nextIdx + 1),
          description: '',
          sort_order: nextIdx,
          questions: [],
        },
      ],
    });
    setActiveTarget({ section: nextIdx });
  }

  function removeSection(index: number) {
    if (draft.sections.length <= 1) return;
    const sec = draft.sections[index];
    const doRemove = () => {
      const next = draft.sections.filter((_, i) => i !== index);
      change({ sections: next });
      setActiveTarget({ section: Math.max(0, index - 1) });
    };
    if (!sec.questions.length && !sec.description.trim()) {
      doRemove();
      return;
    }
    ask({
      title: 'ลบ' + (sec.title.trim() || 'ส่วนที่ ' + (index + 1)) + '?',
      description: `คำถามทั้งหมด ${sec.questions.length} ข้อในส่วนนี้จะถูกลบออกจากร่าง`,
      action: 'ลบส่วนนี้',
      onConfirm: doRemove,
    });
  }

  function backup() {
    if (problem(draft)) return;
    try {
      sessionStorage.setItem(
        backupKey,
        JSON.stringify({
          title,
          description,
          draft: normalize(draft),
          id: version?.id ?? null,
          updated: version?.updated_at ?? null,
        }),
      );
      setLocalCopy(true);
      setRecovery(undefined);
      setError('');
    } catch {
      setError('เก็บสำเนาไม่ได้ โปรดเปิดหน้านี้ไว้แล้วลองบันทึกอีกครั้ง');
    }
  }

  function discardCopy() {
    try {
      sessionStorage.removeItem(backupKey);
    } catch {
      return;
    }
    setRecovery(undefined);
    setLocalCopy(false);
  }

  async function persist(goToSettings = false) {
    if (saveLock.current) return;

    const cleanTitle = title.trim();
    if (mode === 'create' && cleanTitle.length < 3) {
      setError('กรุณาตั้งชื่อแบบสอบถามอย่างน้อย 3 ตัวอักษร');
      focusEditor('gf-form-title');
      return;
    }
    if (mode === 'edit' && metaDirty && cleanTitle.length < 3) {
      setError('ชื่อแบบสอบถามต้องมีอย่างน้อย 3 ตัวอักษร');
      focusEditor('gf-form-title');
      return;
    }

    const issue = problem(draft);
    if (issue) {
      setError(issue);
      return;
    }

    const cleanDraft = surveyDraftUpdateSchema.parse(normalize(draft));
    saveLock.current = true;
    setSaving(true);
    setError('');
    setStatus('');

    if (mode === 'create') {
      const derivedObjective =
        description.trim().length >= 5
          ? description.trim()
          : `เก็บข้อมูลแบบสอบถามเรื่อง ${cleanTitle}`;

      const createRes = await apiRequest<{ project: { id: string } }>('/api/v1/my-surveys', {
        method: 'POST',
        body: JSON.stringify({
          title: cleanTitle,
          description: description.trim(),
          objective: derivedObjective,
          category: 'general_low_risk',
          researcher_type: 'individual',
        }),
      });

      if (!createRes.ok) {
        saveLock.current = false;
        setSaving(false);
        setError(
          createRes.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
            ? 'เซิร์ฟเวอร์ยังไม่พร้อมบันทึกโครงการใหม่ในขณะนี้ สามารถเก็บสำเนาในแท็บนี้ไว้ก่อนได้'
            : createRes.error.code === 'ERR_UNAUTHENTICATED'
              ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'
              : 'สร้างโครงการไม่สำเร็จ ข้อมูลคำถามยังอยู่ในหน้านี้ กรุณาลองอีกครั้ง',
        );
        return;
      }

      const newId = createRes.data.project.id;
      const saveUrl = '/api/v1/my-surveys/' + encodeURIComponent(newId) + '/survey';
      const saveRes = await apiRequest<Saved>(saveUrl, {
        method: 'PUT',
        body: JSON.stringify({ ...cleanDraft, base: null }),
      });

      saveLock.current = false;
      setSaving(false);

      if (!saveRes.ok) {
        try {
          sessionStorage.setItem(
            'tobdee:form:' + backupKey.split(':').pop() + ':' + newId,
            JSON.stringify({ draft: cleanDraft, id: null, updated: null }),
          );
        } catch {
          /* Best effort */
        }
        skipLeaveGuard.current = true;
        router.push(`/my-surveys/${newId}/edit`);
        return;
      }

      try {
        sessionStorage.removeItem(backupKey);
      } catch {
        /* Cleared */
      }
      skipLeaveGuard.current = true;
      setDirty(false);
      setMetaDirty(false);
      router.push(goToSettings ? `/my-surveys/${newId}/settings` : `/my-surveys/${newId}/edit`);
      return;
    }

    // Edit Mode
    if (metaDirty && canEditProjectMeta && projectId) {
      const patchRes = await apiRequest(`/api/v1/my-surveys/${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: cleanTitle,
          description: description.trim(),
        }),
      });
      if (!patchRes.ok) {
        saveLock.current = false;
        setSaving(false);
        setError(
          patchRes.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
            ? 'เซิร์ฟเวอร์ยังไม่พร้อมบันทึกการเปลี่ยนแปลง เก็บสำเนาในแท็บนี้เพื่อแก้ต่อหลังโหลดหน้าใหม่ได้'
            : 'บันทึกชื่อแบบสอบถามไม่สำเร็จ กรุณาลองอีกครั้ง',
        );
        return;
      }
      setMetaDirty(false);
    }

    if (dirty || !version) {
      const result = await apiRequest<Saved>(url, {
        method: 'PUT',
        body: JSON.stringify({
          ...cleanDraft,
          base: version && { id: version.id, updated_at: version.updated_at },
        }),
      });
      saveLock.current = false;
      setSaving(false);
      if (!result.ok) {
        const { code, details } = result.error;
        setError(
          details?.reason === 'draft_conflict'
            ? 'มีการบันทึกฉบับใหม่จากที่อื่น ร่างนี้ยังไม่ถูกเขียนทับ โปรดเปรียบเทียบกับฉบับล่าสุดในแท็บใหม่'
            : code === 'ERR_BACKEND_NOT_CONFIGURED'
              ? 'เซิร์ฟเวอร์ยังไม่พร้อมบันทึกร่าง เก็บสำเนาในแท็บนี้เพื่อแก้ต่อหลังโหลดหน้าใหม่ได้'
              : code === 'ERR_UNAUTHENTICATED' || code === 'ERR_NOT_FOUND'
                ? 'เซสชันหมดอายุหรือไม่มีสิทธิ์บันทึก โปรดตรวจบัญชีของคุณ'
                : 'บันทึกไม่สำเร็จ ข้อมูลยังอยู่ในหน้านี้ กรุณาลองอีกครั้ง',
        );
        return;
      }
      const saved = result.data;
      setVersion({
        id: saved.surveyVersionId,
        version_number: saved.versionNumber,
        updated_at: saved.updatedAt,
        is_locked: false,
        status: 'DRAFT',
      });
      setDraft(editable(cleanDraft));
      setPreview(false);
      setDirty(false);
      setRecovery(undefined);
      setLocalCopy(false);
      try {
        sessionStorage.removeItem(backupKey);
      } catch {
        /* Saved on server. */
      }
      setStatus(
        saved.createdNewVersion && version
          ? 'บันทึกเป็นร่างใหม่แล้ว โปรดตรวจกลุ่มเป้าหมายและตั้งโควตาใหม่ก่อนเผยแพร่'
          : 'บันทึกร่างแล้ว',
      );
    } else {
      saveLock.current = false;
      setSaving(false);
      setStatus('บันทึกร่างแล้ว');
    }

    if (goToSettings && projectId) {
      skipLeaveGuard.current = true;
      router.push(`/my-surveys/${projectId}/settings`);
    }
  }

  function applyGoogleFormImport(imported: ImportedGoogleForm) {
    if (canEditProjectMeta) {
      setTitle(imported.title);
      setDescription(imported.description);
      setMetaDirty(true);
    }
    const nextDraft = editable(imported.draft);
    setDraft(nextDraft);
    setActiveTarget({
      section: 0,
      questionKey: nextDraft.sections[0]?.questions[0]?.editorKey,
    });
    setDirty(true);
    setPreview(false);
    setError('');
    setStatus(
      `นำเข้าจาก Google Forms เรียบร้อย (${imported.report.totalQuestions} ข้อ · ${imported.report.totalSections} ส่วน) — ตรวจแก้ไขและกดบันทึกได้เลย`,
    );
  }

  const hasTypedContent =
    Boolean(title.trim()) ||
    draft.sections.some((s) => s.questions.some((q) => Boolean(q.text.trim())));

  return (
    <>
      {dialog}
      <GoogleFormImportModal
        open={importOpen}
        hasExistingContent={hasTypedContent}
        onClose={() => setImportOpen(false)}
        onApply={applyGoogleFormImport}
      />

      {/* Top Sticky Action Bar */}
      <div className="sb-tools">
        <div className="sb-tools-row">
          <div className="sb-tools-left">
            <Link
              className="sb-back-link"
              href={mode === 'edit' && projectId ? `/my-surveys/${projectId}` : '/my-surveys'}
            >
              ← {mode === 'edit' ? 'กลับไปที่แบบสอบถาม' : 'แบบสอบถามของฉัน'}
            </Link>
          </div>

          <div className="sb-tools-right">
            {!locked && (
              <button
                type="button"
                className="sb-btn-outline"
                disabled={saving || !!recovery}
                onClick={() => setImportOpen(true)}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <path d="M12 18v-6" />
                  <path d="m9 15 3 3 3-3" />
                </svg>
                <span>นำเข้าจาก Google Forms</span>
              </button>
            )}

            <button
              type="button"
              className="sb-btn-outline"
              aria-pressed={preview}
              disabled={saving || !!recovery}
              onClick={() => {
                setPreview(!preview);
                focusEditor('sb-content');
              }}
            >
              <Icon name="eye" size={16} />
              <span>{preview ? 'กลับไปแก้ไข' : 'พรีวิวมุมผู้ตอบ'}</span>
            </button>

            <button
              type="button"
              className={mode === 'create' ? 'sb-btn-soft' : 'sb-btn-primary'}
              disabled={saving || (mode === 'edit' && !hasUnsaved) || !!recovery}
              onClick={() => persist(false)}
            >
              {saving ? 'กำลังบันทึก…' : 'บันทึกร่าง'}
            </button>

            {mode === 'create' ? (
              <button
                type="button"
                className="sb-btn-primary"
                disabled={saving || !!recovery}
                onClick={() => persist(true)}
              >
                <span>บันทึกและตั้งค่าเพื่อเผยแพร่</span>
                <Icon name="arrow" size={15} />
              </button>
            ) : (
              projectId && (
                <button
                  type="button"
                  className="sb-btn-soft"
                  disabled={saving || !!recovery}
                  onClick={() => {
                    if (hasUnsaved) persist(true);
                    else router.push(`/my-surveys/${projectId}/settings`);
                  }}
                >
                  <Icon name="settings" size={15} />
                  <span>ตั้งค่าและเผยแพร่</span>
                </button>
              )
            )}
          </div>
        </div>

        <div className="sb-status-line" role="status">
          <span className="sb-status-text" data-dirty={hasUnsaved ? 'true' : 'false'}>
            {saving
              ? 'กำลังบันทึกร่าง…'
              : localCopy
                ? 'เก็บสำเนาไว้ในแท็บนี้เท่านั้น ยังไม่ได้บันทึกบนเซิร์ฟเวอร์'
                : status ||
                  (hasUnsaved
                    ? 'มีการแก้ไขที่ยังไม่บันทึก'
                    : mode === 'create'
                      ? 'เขียนคำถามได้เลย แล้วค่อยตั้งค่าหมวดหมู่และกลุ่มเป้าหมายในขั้นถัดไป'
                      : 'บันทึกร่างได้โดยไม่เผยแพร่')}
          </span>
          {localCopy && (
            <button type="button" className="td-link" onClick={discardCopy}>
              ลบสำเนาในแท็บ
            </button>
          )}
        </div>

        {error && (
          <div className="sb-error" role="alert">
            <span>{error}</span>
            {!problem(draft) && !localCopy && (
              <button type="button" className="td-link" onClick={backup}>
                เก็บสำเนาในแท็บนี้
              </button>
            )}
          </div>
        )}
      </div>

      {/* Recovery Notice */}
      {recovery && (
        <div className="sb-recovery">
          <strong>พบสำเนาในแท็บนี้ที่ยังไม่ได้บันทึกบนเซิร์ฟเวอร์</strong>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="sb-btn-primary"
              onClick={() => {
                if (recovery.title !== undefined) setTitle(recovery.title);
                if (recovery.description !== undefined) setDescription(recovery.description);
                change(editable(recovery.draft));
                setLocalCopy(true);
                setRecovery(undefined);
              }}
            >
              เปิดสำเนาในแท็บ
            </button>
            <button type="button" className="sb-btn-outline" onClick={discardCopy}>
              ลบสำเนาและใช้ฉบับบนเซิร์ฟเวอร์
            </button>
          </div>
        </div>
      )}

      {/* Main Content or Respondent Preview */}
      <div id="sb-content" tabIndex={-1}>
        {preview ? (
          <SurveyPreview
            title={title.trim() || 'แบบสอบถามไม่มีชื่อ'}
            description={description.trim()}
            draft={draft}
          />
        ) : (
          <div className="gf-canvas">
            <fieldset
              className="gf-stream min-w-0"
              aria-label="แก้ไขคำถาม"
              disabled={saving || !!recovery}
            >
              {/* Google Forms Signature Title & Description Card */}
              <header className="gf-header-card">
                <label className="min-w-0">
                  <span className="sr-only">ชื่อแบบสอบถาม</span>
                  <input
                    id="gf-form-title"
                    type="text"
                    className="gf-title-input"
                    maxLength={200}
                    disabled={!canEditProjectMeta}
                    placeholder="แบบสอบถามไม่มีชื่อ"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setMetaDirty(true);
                      setError('');
                    }}
                  />
                </label>

                <label className="min-w-0">
                  <span className="sr-only">คำอธิบายแบบสอบถาม</span>
                  <textarea
                    className="gf-desc-input"
                    rows={2}
                    maxLength={2000}
                    disabled={!canEditProjectMeta}
                    placeholder="คำอธิบายแบบสอบถามสำหรับผู้ตอบ (ไม่บังคับ)"
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      setMetaDirty(true);
                      setError('');
                    }}
                  />
                </label>

                <div className="gf-header-meta">
                  <div className="gf-header-stats">
                    <span>{totalQuestions} ข้อ</span>
                    <span>· {draft.sections.length} ส่วน</span>
                    <span>· ~{draft.estimated_minutes || '–'} นาที</span>
                    {version && <span>· ฉบับที่ {version.version_number}</span>}
                  </div>
                  {locked && (
                    <span style={{ color: 'var(--td-emerald)', fontWeight: 600 }}>
                      ฉบับนี้ถูกล็อกแล้ว บันทึกเพื่อสร้างร่างรุ่นใหม่
                    </span>
                  )}
                </div>
              </header>

              {/* Timing & Consent Collapsible */}
              <details className="gf-settings-accordion">
                <summary>
                  <div>เวลาและความยินยอม · {draft.estimated_minutes || '–'} นาที</div>
                  <span>ตั้งค่าข้อความขอความยินยอม</span>
                </summary>
                <div className="gf-settings-body">
                  <div className="sb-line">
                    <label className="td-field">
                      เวลาที่ใช้ (นาที)
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={draft.estimated_minutes || ''}
                        onChange={(e) =>
                          change({ estimated_minutes: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="td-field">
                      ฉบับความยินยอม
                      <input
                        maxLength={30}
                        value={draft.consent_version}
                        onChange={(e) => change({ consent_version: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="td-field">
                    <span className="inline-flex items-center gap-1.5">
                      ข้อความขอความยินยอมก่อนเริ่มตอบ
                      <InfoTip
                        label="ข้อความขอความยินยอมก่อนเริ่มตอบ"
                        title="เอกสารชี้แจงและขอความยินยอม"
                        text="ผู้ตอบทุกคนต้องอ่านและกดยอมรับข้อความนี้ก่อนเริ่มทำแบบสอบถามตามมาตรฐาน PDPA ควรระบุวัตถุประสงค์ ระยะเวลาเก็บข้อมูล และยืนยันการเก็บข้อมูลแบบนามแฝงให้ชัดเจน"
                        align="start"
                      />
                    </span>
                    <span className="td-muted">
                      ระบุวัตถุประสงค์ ระยะเวลาเก็บข้อมูล และวิธีถอนตัว หลีกเลี่ยงคำถามที่ขอข้อมูลระบุตัวตนโดยตรง
                    </span>
                    <textarea
                      rows={4}
                      maxLength={10000}
                      value={draft.consent_content_snapshot}
                      onChange={(e) =>
                        change({ consent_content_snapshot: e.target.value })
                      }
                    />
                  </label>
                </div>
              </details>

              {/* Sections & Questions */}
              {draft.sections.map((section, i) => {
                const questions = section.questions;
                const replace = (next: EditableQuestion[]) =>
                  updateSection(i, { questions: next });
                const showSectionHeader = draft.sections.length > 1 || i > 0;

                return (
                  <section key={i} className="gf-section-wrap">
                    {showSectionHeader ? (
                      <div className="gf-section-banner">
                        <div className="gf-section-bar">
                          <span>
                            ส่วนที่ {i + 1} จาก {draft.sections.length} · {questions.length} ข้อ
                          </span>
                          <button type="button" onClick={() => removeSection(i)}>
                            ลบส่วนนี้
                          </button>
                        </div>
                        <div className="gf-section-fields">
                          <label className="min-w-0">
                            <span className="sr-only">ชื่อส่วนที่ {i + 1}</span>
                            <input
                              className="gf-section-title-input"
                              maxLength={200}
                              placeholder={'ส่วนที่ ' + (i + 1)}
                              value={section.title}
                              onChange={(e) => updateSection(i, { title: e.target.value })}
                            />
                          </label>
                          <label className="min-w-0">
                            <span className="sr-only">คำอธิบายส่วนที่ {i + 1}</span>
                            <input
                              className="gf-section-desc-input"
                              maxLength={1000}
                              placeholder="คำอธิบายส่วนนี้ (ไม่บังคับ)"
                              value={section.description}
                              onChange={(e) =>
                                updateSection(i, { description: e.target.value })
                              }
                            />
                          </label>
                        </div>
                      </div>
                    ) : (
                      <details className="gf-settings-accordion">
                        <summary>
                          <div>
                            {section.title || 'ส่วนที่ 1'} · {questions.length} ข้อ
                          </div>
                          <span>แก้ชื่อส่วน</span>
                        </summary>
                        <div className="gf-settings-body">
                          <label className="td-field">
                            ชื่อส่วน
                            <input
                              maxLength={200}
                              value={section.title}
                              onChange={(e) => updateSection(i, { title: e.target.value })}
                            />
                          </label>
                          <label className="td-field">
                            คำอธิบาย
                            <textarea
                              maxLength={1000}
                              value={section.description}
                              onChange={(e) =>
                                updateSection(i, { description: e.target.value })
                              }
                            />
                          </label>
                        </div>
                      </details>
                    )}

                    {questions.length === 0 && (
                      <div className="td-panel text-center">
                        <p className="td-muted">
                          ยังไม่มีคำถามในส่วนนี้ กดปุ่ม “＋ เพิ่มคำถาม” ด้านล่างเพื่อเริ่มเขียนคำถามข้อแรก
                        </p>
                      </div>
                    )}

                    {questions.map((q, j) => (
                      <QuestionCard
                        key={q.editorKey}
                        q={q}
                        index={j}
                        count={questions.length}
                        active={activeTarget.questionKey === q.editorKey}
                        onActivate={() =>
                          setActiveTarget({ section: i, questionKey: q.editorKey })
                        }
                        ask={ask}
                        change={(patch) =>
                          replace(
                            questions.map((item) =>
                              item === q ? { ...q, ...patch } : item,
                            ),
                          )
                        }
                        shift={(delta) => {
                          replace(move(questions, j, delta));
                          focusEditor(q.editorKey);
                        }}
                        duplicate={() => {
                          const cloned = duplicateQuestion(q);
                          const next = [...questions];
                          next.splice(j + 1, 0, cloned);
                          replace(next);
                          setActiveTarget({ section: i, questionKey: cloned.editorKey });
                          focusEditor(cloned.editorKey);
                        }}
                        remove={() => {
                          replace(questions.filter((item) => item !== q));
                          focusEditor(
                            questions[j + 1]?.editorKey ??
                              questions[j - 1]?.editorKey ??
                              'add-' + i,
                          );
                        }}
                      />
                    ))}

                    <div className="sb-add-row">
                      <button
                        type="button"
                        id={'add-' + i}
                        className="sb-add"
                        disabled={questions.length >= 100}
                        onClick={() => addQuestionAt(i)}
                      >
                        ＋ เพิ่มคำถาม
                      </button>
                      {i === draft.sections.length - 1 && (
                        <button
                          type="button"
                          className="sb-add-sec"
                          disabled={draft.sections.length >= 20}
                          onClick={addSection}
                        >
                          <Icon name="section" size={16} />
                          <span>เพิ่มส่วนใหม่</span>
                        </button>
                      )}
                    </div>
                  </section>
                );
              })}
            </fieldset>

            {/* Google Forms Floating Right Side Toolbar (Desktop) */}
            <aside className="gf-rail" aria-label="เครื่องมือเพิ่มเนื้อหาแบบสอบถาม">
              <button
                type="button"
                title="เพิ่มคำถามใหม่"
                aria-label="เพิ่มคำถามใหม่จากแถบเครื่องมือ"
                disabled={saving || !!recovery}
                onClick={() =>
                  addQuestionAt(
                    Math.min(activeTarget.section, draft.sections.length - 1),
                    activeTarget.questionKey,
                  )
                }
              >
                <Icon name="plus" size={20} />
              </button>
              <button
                type="button"
                title="เพิ่มส่วนใหม่"
                aria-label="เพิ่มส่วนใหม่จากแถบเครื่องมือ"
                disabled={saving || !!recovery || draft.sections.length >= 20}
                onClick={addSection}
              >
                <Icon name="section" size={19} />
              </button>
              <button
                type="button"
                title="พรีวิวมุมผู้ตอบ"
                aria-label="พรีวิวจากแถบเครื่องมือ"
                disabled={saving || !!recovery}
                onClick={() => {
                  setPreview(true);
                  focusEditor('sb-content');
                }}
              >
                <Icon name="eye" size={19} />
              </button>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
