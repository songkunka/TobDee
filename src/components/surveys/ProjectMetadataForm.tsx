'use client';

import { useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import {
  RESEARCH_CATEGORY_OPTIONS,
  RESEARCHER_TYPE_OPTIONS,
} from '@/modules/profiles/options';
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

export function ProjectMetadataForm({
  project,
}: {
  project: ProjectMetadataInput;
}) {
  const editable =
    project.status === 'DRAFT' || project.status === 'NEEDS_REVISION';

  const [title, setTitle] = useState(project.title);
  const [objective, setObjective] = useState(project.objective);
  const [description, setDescription] = useState(project.description ?? '');
  const [category, setCategory] = useState(project.category);
  const [researcherType, setResearcherType] = useState(
    project.researcher_type || 'individual',
  );
  const [institutionName, setInstitutionName] = useState(
    project.institution_name ?? '',
  );
  const [advisorName, setAdvisorName] = useState(project.advisor_name ?? '');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editable || saving) return;

    if (title.trim().length < 3) {
      setError('ชื่อโครงการต้องมีอย่างน้อย 3 ตัวอักษร');
      return;
    }
    if (objective.trim().length < 5) {
      setError('วัตถุประสงค์การเก็บข้อมูลต้องมีอย่างน้อย 5 ตัวอักษร');
      return;
    }

    setSaving(true);
    setMessage('');
    setError('');

    const res = await apiRequest(
      `/api/v1/my-surveys/${encodeURIComponent(project.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim(),
          objective: objective.trim(),
          description: description.trim(),
          category,
          researcher_type: researcherType,
          institution_name: institutionName.trim() || null,
          advisor_name: advisorName.trim() || null,
        }),
      },
    );

    setSaving(false);

    if (!res.ok) {
      setError(
        res.error.code === 'ERR_ETHICS_REVIEW_REQUIRED'
          ? 'หมวดหมู่โครงการนี้ยังไม่รองรับการเปิดรับคำตอบในขณะนี้ กรุณาเลือกหมวดหมู่อื่น'
          : res.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
            ? 'เซิร์ฟเวอร์ยังไม่พร้อมบันทึกการเปลี่ยนแปลงในขณะนี้ กรุณาลองใหม่ภายหลัง'
            : 'ไม่สามารถบันทึกข้อมูลโครงการได้ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง',
      );
      return;
    }

    setMessage('บันทึกข้อมูลโครงการ หมวดหมู่ และบทบาทเรียบร้อยแล้ว');
  }

  return (
    <section className="cp-card space-y-4" id="metadata">
      <div className="cp-card-head">
        <div>
          <h2>1. ข้อมูลโครงการ หมวดหมู่ และบทบาทผู้เก็บข้อมูล</h2>
          <p>
            ตั้งค่าหมวดหมู่ บทบาท หน่วยงาน และวัตถุประสงค์ของโครงการให้ครบถ้วนก่อนตรวจสอบความพร้อมเพื่อเผยแพร่
          </p>
        </div>
      </div>

      {!editable && (
        <div className="cp-notice">
          โครงการไม่ได้อยู่ในสถานะฉบับร่าง จึงไม่สามารถแก้ไขข้อมูลพื้นฐานของโครงการนี้ได้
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

      <form onSubmit={handleSave} className="space-y-4">
        <fieldset disabled={!editable || saving} className="cp-form-grid">
          <div className="cp-field cp-field-full">
            <label htmlFor="meta-title">ชื่อโครงการ / แบบสอบถาม *</label>
            <input
              id="meta-title"
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="cp-field cp-field-full">
            <label htmlFor="meta-objective">วัตถุประสงค์ของการเก็บข้อมูล *</label>
            <textarea
              id="meta-objective"
              required
              minLength={5}
              maxLength={2000}
              rows={2}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="อธิบายเป้าหมายและแนวทางการนำข้อมูลไปใช้"
            />
          </div>

          <div className="cp-field cp-field-full">
            <label htmlFor="meta-description">คำอธิบายสำหรับผู้ตอบ</label>
            <textarea
              id="meta-description"
              maxLength={2000}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ข้อความสั้นๆ ที่ผู้ตอบจะเห็นก่อนเริ่มทำแบบสอบถาม"
            />
          </div>

          <div className="cp-field">
            <label htmlFor="meta-category">หมวดหมู่โครงการ *</label>
            <select
              id="meta-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {RESEARCH_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-field">
            <label htmlFor="meta-role">บทบาทในโครงการนี้</label>
            <select
              id="meta-role"
              value={researcherType}
              onChange={(e) => setResearcherType(e.target.value)}
            >
              <option value="individual">ผู้ใช้งานทั่วไป / อิสระ</option>
              {RESEARCHER_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-field">
            <label htmlFor="meta-institution">หน่วยงาน / สถาบัน (ถ้ามี)</label>
            <input
              id="meta-institution"
              type="text"
              maxLength={200}
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              placeholder="เช่น คณะพาณิชยศาสตร์ / บริษัท …"
            />
          </div>

          <div className="cp-field">
            <label htmlFor="meta-advisor">อาจารย์ที่ปรึกษา / ผู้รับผิดชอบ (ถ้ามี)</label>
            <input
              id="meta-advisor"
              type="text"
              maxLength={200}
              value={advisorName}
              onChange={(e) => setAdvisorName(e.target.value)}
              placeholder="สำหรับงานวิจัยหรือวิทยานิพนธ์"
            />
          </div>
        </fieldset>

        {editable && (
          <div className="flex justify-end">
            <button type="submit" className="cp-btn-primary" disabled={saving}>
              {saving ? 'กำลังบันทึก…' : 'บันทึกข้อมูลโครงการ'}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
