'use client';

import { useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import {
  RESEARCH_CATEGORY_OPTIONS,
  RESEARCHER_TYPE_OPTIONS,
} from '@/modules/profiles/options';
import { InfoTip } from '@/components/ui/InfoTip';
import { AutoGrowTextarea } from '@/components/ui/AutoGrowTextarea';
import './collector-pages.css';

export interface ProjectMetadataInput {
  id: string;
  title: string;
  description: string | null;
  objective: string;
  category: string;
  researcher_type: string;
  institution_name: string | null;
  advisor_name: string | null;
  status: string;
}

export interface ProjectMetadataDraft {
  title: string;
  objective: string;
  description: string;
  category: string;
  researcherType: string;
  institutionName: string;
  advisorName: string;
}

export function createMetadataDraft(
  project: ProjectMetadataInput,
): ProjectMetadataDraft {
  return {
    title: project.title,
    objective: project.objective,
    description: project.description ?? '',
    category: project.category,
    researcherType: project.researcher_type || 'individual',
    institutionName: project.institution_name ?? '',
    advisorName: project.advisor_name ?? '',
  };
}

export function isMetadataDirty(
  draft: ProjectMetadataDraft,
  saved: ProjectMetadataInput,
): boolean {
  return (
    draft.title.trim() !== saved.title.trim() ||
    draft.objective.trim() !== saved.objective.trim() ||
    draft.description.trim() !== (saved.description ?? '').trim() ||
    draft.category !== saved.category ||
    draft.researcherType !== (saved.researcher_type || 'individual') ||
    draft.institutionName.trim() !== (saved.institution_name ?? '').trim() ||
    draft.advisorName.trim() !== (saved.advisor_name ?? '').trim()
  );
}

export function ProjectMetadataForm({
  project,
  draft: controlledDraft,
  onChangeDraft,
  onSaved,
  onNext,
  nextLabel = 'ถัดไป: กลุ่มเป้าหมาย',
}: {
  project: ProjectMetadataInput;
  draft?: ProjectMetadataDraft;
  onChangeDraft?: (next: ProjectMetadataDraft) => void;
  onSaved?: (saved: ProjectMetadataInput) => void;
  onNext?: () => void;
  nextLabel?: string;
}) {
  const editable =
    project.status === 'DRAFT' || project.status === 'NEEDS_REVISION';

  const [internalDraft, setInternalDraft] = useState<ProjectMetadataDraft>(() =>
    createMetadataDraft(project),
  );
  const draft = controlledDraft ?? internalDraft;
  const setDraft = (patch: Partial<ProjectMetadataDraft>) => {
    const next = { ...draft, ...patch };
    if (onChangeDraft) onChangeDraft(next);
    else setInternalDraft(next);
  };

  const hasOptionalDetails = Boolean(
    draft.institutionName.trim() ||
      draft.advisorName.trim() ||
      (draft.description.trim() &&
        draft.description.trim() !== draft.objective.trim()),
  );
  const [showOptional, setShowOptional] = useState(hasOptionalDetails);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const dirty = isMetadataDirty(draft, project);

  async function saveMetadata(): Promise<boolean> {
    if (!editable || saving) return false;

    if (draft.title.trim().length < 3) {
      setError('ชื่อโครงการต้องมีอย่างน้อย 3 ตัวอักษร');
      return false;
    }
    if (draft.objective.trim().length < 5) {
      setError('วัตถุประสงค์การเก็บข้อมูลต้องมีอย่างน้อย 5 ตัวอักษร');
      return false;
    }

    setSaving(true);
    setMessage('');
    setError('');

    const payload = {
      title: draft.title.trim(),
      objective: draft.objective.trim(),
      description: draft.description.trim(),
      category: draft.category,
      researcher_type: draft.researcherType,
      institution_name: draft.institutionName.trim() || null,
      advisor_name: draft.advisorName.trim() || null,
    };

    const res = await apiRequest(
      `/api/v1/my-surveys/${encodeURIComponent(project.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );

    setSaving(false);

    if (!res.ok) {
      setError(
        res.error.code === 'ERR_ETHICS_REVIEW_REQUIRED'
          ? 'หมวดหมู่โครงการนี้ต้องผ่านเกณฑ์เพิ่มเติม กรุณาเลือกหมวดหมู่อื่นหรือติดต่อผู้ดูแล'
          : res.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
            ? 'เซิร์ฟเวอร์ยังไม่พร้อมบันทึกการเปลี่ยนแปลงในขณะนี้ กรุณาลองใหม่ภายหลัง'
            : 'ไม่สามารถบันทึกข้อมูลโครงการได้ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง',
      );
      return false;
    }

    const updatedProject: ProjectMetadataInput = {
      ...project,
      title: payload.title,
      objective: payload.objective,
      description: payload.description || null,
      category: payload.category,
      researcher_type: payload.researcher_type,
      institution_name: payload.institution_name,
      advisor_name: payload.advisor_name,
    };
    onSaved?.(updatedProject);
    setMessage('บันทึกข้อมูลโครงการเรียบร้อยแล้ว');
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dirty && onNext) {
      onNext();
      return;
    }
    const ok = await saveMetadata();
    if (ok && onNext) {
      onNext();
    }
  }

  return (
    <section className="cp-card cp-wiz-panel" id="metadata">
      <div className="cp-card-head cp-wiz-head">
        <div className="cp-wiz-title-group">
          <h2>ข้อมูลโครงการ</h2>
          <InfoTip
            label="ข้อมูลโครงการใช้ทำอะไร"
            title="ข้อมูลพื้นฐานของโครงการ"
            text="ชื่อโครงการ หมวดหมู่ และบทบาทผู้เก็บข้อมูลจะถูกนำไปใช้กำหนดเกณฑ์การตรวจสอบและแสดงต่อผู้ตอบก่อนเริ่มทำแบบสอบถาม"
            align="start"
          />
        </div>
        {dirty && editable && (
          <span className="cp-pill cp-pill-warning">ยังไม่บันทึก</span>
        )}
      </div>

      {!editable && (
        <div className="cp-notice">
          โครงการไม่ได้อยู่ในสถานะฉบับร่าง จึงไม่สามารถแก้ไขข้อมูลพื้นฐานได้
        </div>
      )}

      {message && (
        <div role="status" className="cp-notice cp-notice-success">
          {message}
        </div>
      )}

      {error && (
        <div role="alert" className="cp-notice cp-notice-error">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="cp-wiz-form">
        <fieldset disabled={!editable || saving} className="cp-form-grid">
          <div className="cp-field cp-field-full">
            <label htmlFor="meta-title">ชื่อโครงการ / แบบสอบถาม *</label>
            <input
              id="meta-title"
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={draft.title}
              onChange={(e) => setDraft({ title: e.target.value })}
            />
          </div>

          <div className="cp-field">
            <label htmlFor="meta-category" className="cp-label-with-tip">
              <span>หมวดหมู่โครงการ *</span>
              <InfoTip
                label="คำอธิบายหมวดหมู่โครงการ"
                title="หมวดหมู่และเกณฑ์จริยธรรม"
                text="หมวดหมู่โครงการกำหนดว่าต้องแนบเอกสารจริยธรรม (EC/IRB) เพิ่มเติมก่อนเผยแพร่หรือไม่"
                align="start"
              />
            </label>
            <select
              id="meta-category"
              value={draft.category}
              onChange={(e) => setDraft({ category: e.target.value })}
            >
              {RESEARCH_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-field">
            <label htmlFor="meta-role">บทบาทผู้เก็บข้อมูล</label>
            <select
              id="meta-role"
              value={draft.researcherType}
              onChange={(e) => setDraft({ researcherType: e.target.value })}
            >
              <option value="individual">ผู้ใช้งานทั่วไป / อิสระ</option>
              {RESEARCHER_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-field cp-field-full">
            <label htmlFor="meta-objective" className="cp-label-with-tip">
              <span>วัตถุประสงค์การเก็บข้อมูล *</span>
              <InfoTip
                label="คำอธิบายวัตถุประสงค์"
                title="วัตถุประสงค์การเก็บข้อมูล"
                text="อธิบายสั้น ๆ ว่าเก็บข้อมูลไปใช้ทำอะไร เพื่อประกอบการตรวจสอบโครงการและให้ผู้ตอบเข้าใจบริบท"
                align="start"
              />
            </label>
            <AutoGrowTextarea
              id="meta-objective"
              required
              minLength={5}
              maxLength={2000}
              rows={2}
              value={draft.objective}
              onChange={(e) => setDraft({ objective: e.target.value })}
              placeholder="เช่น ศึกษาพฤติกรรมการใช้เครื่องมือ AI เพื่อการเรียนรู้ของนักศึกษา"
            />
          </div>

          <div className="cp-field-full">
            <button
              type="button"
              className="cp-wiz-optional-toggle"
              aria-expanded={showOptional}
              onClick={() => setShowOptional((prev) => !prev)}
            >
              <span>ข้อมูลเพิ่มเติม (หน่วยงาน, อาจารย์ที่ปรึกษา, คำอธิบายผู้ตอบ)</span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                data-open={showOptional ? 'true' : 'false'}
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
          </div>

          {showOptional && (
            <>
              <div className="cp-field">
                <label htmlFor="meta-institution">หน่วยงาน / สถาบัน</label>
                <input
                  id="meta-institution"
                  type="text"
                  maxLength={200}
                  value={draft.institutionName}
                  onChange={(e) => setDraft({ institutionName: e.target.value })}
                  placeholder="เช่น คณะพาณิชยศาสตร์ / บริษัท …"
                />
              </div>

              <div className="cp-field">
                <label htmlFor="meta-advisor">อาจารย์ที่ปรึกษา / ผู้รับผิดชอบ</label>
                <input
                  id="meta-advisor"
                  type="text"
                  maxLength={200}
                  value={draft.advisorName}
                  onChange={(e) => setDraft({ advisorName: e.target.value })}
                  placeholder="สำหรับงานวิจัยหรือวิทยานิพนธ์"
                />
              </div>

              <div className="cp-field cp-field-full">
                <label htmlFor="meta-description" className="cp-label-with-tip">
                  <span>คำอธิบายสำหรับผู้ตอบ</span>
                  <InfoTip
                    label="คำอธิบายสำหรับผู้ตอบ"
                    title="ข้อความหน้าปกสำหรับผู้ตอบ"
                    text="ข้อความแนะนำสั้น ๆ ที่แสดงให้ผู้ตอบเห็นก่อนเริ่มทำแบบสอบถาม หากเว้นว่างไว้ ระบบจะใช้ข้อมูลวัตถุประสงค์แทน"
                    align="start"
                  />
                </label>
                <AutoGrowTextarea
                  id="meta-description"
                  maxLength={2000}
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ description: e.target.value })}
                  placeholder="ข้อความสั้น ๆ ที่ผู้ตอบจะเห็นก่อนเริ่มทำแบบสอบถาม"
                />
              </div>
            </>
          )}
        </fieldset>

        <div className="cp-wiz-footer">
          <div className="cp-wiz-footer-left">
            {editable && dirty && (
              <button
                type="button"
                className="cp-btn-secondary"
                disabled={saving}
                onClick={() => void saveMetadata()}
              >
                {saving ? 'กำลังบันทึก…' : 'บันทึก'}
              </button>
            )}
          </div>
          <div className="cp-wiz-footer-right">
            {onNext ? (
              <button
                type="submit"
                className="cp-btn-primary"
                disabled={saving}
              >
                <span>
                  {saving
                    ? 'กำลังบันทึก…'
                    : editable && dirty
                      ? `บันทึกและ${nextLabel}`
                      : nextLabel}
                </span>
                <span aria-hidden="true">→</span>
              </button>
            ) : (
              editable && (
                <button
                  type="submit"
                  className="cp-btn-primary"
                  disabled={saving || !dirty}
                >
                  {saving ? 'กำลังบันทึก…' : 'บันทึกข้อมูลโครงการ'}
                </button>
              )
            )}
          </div>
        </div>
      </form>
    </section>
  );
}
