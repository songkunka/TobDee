'use client';

import { DeeDee } from '@/components/brand/DeeDee';
import { useState } from 'react';
import { AnswerField } from '@/components/surveys/AnswerField';
import { useConfirmation } from '@/components/surveys/ConfirmDialog';
import { apiRequest } from '@/lib/api/client';
import { answerLabel, invalidAnswer, type Attempt, type Answers } from '@/modules/surveys/response-flow';

const messages = {
  submitted: 'ส่งคำตอบเรียบร้อยแล้ว ขอบคุณที่ร่วมตอบแบบสอบถาม',
  withdrawn: 'ถอนความยินยอมแล้ว ลบร่างและปิดสิทธิ์ตอบชุดนี้แล้ว',
  expired: 'ร่างหมดอายุแล้ว ไม่สามารถเริ่มชุดนี้ซ้ำ',
  stale: 'ข้อมูลเปลี่ยนไป กรุณาโหลดหน้าใหม่ก่อนดำเนินการต่อ',
  full: 'โควตาผู้ตอบเต็มแล้ว',
  closed: 'อยู่นอกช่วงเวลารับคำตอบ',
  identity: 'กรุณายืนยันตัวตนด้วยบัตรประชาชน (e-KYC) ก่อนเริ่มตอบแบบสอบถาม',
  age: 'วันเกิดไม่ตรงตามเกณฑ์อายุ 18 ปีขึ้นไป จึงไม่สามารถดำเนินการต่อได้',
  blocked: 'ไม่สามารถเริ่มหรือเข้าถึงร่างนี้ได้ อาจเคยเข้าร่วมแล้ว',
  ineligible: 'โปรไฟล์ยังไม่ตรงกับกลุ่มเป้าหมายของโครงการนี้',
  unsupported: 'เงื่อนไขหรือรูปแบบคำถามนี้ยังไม่รองรับ',
  error: 'ไม่สามารถดำเนินการได้ในขณะนี้ กรุณาลองใหม่ภายหลัง',
};

export function ResponseForm({ survey, version, consentVersion, consent, initialAttempt, onIdentityRequired }: {
  initialAttempt?: Attempt;
  onIdentityRequired?: () => void;
  survey: string; version: string; consentVersion: string; consent: string;
}) {
  const [attempt, setAttempt] = useState<Attempt | undefined>(
    initialAttempt?.state === 'ready' && initialAttempt.version !== version ? { state: 'stale' } : initialAttempt,
  );
  const { ask, dialog } = useConfirmation();
  const [accepted, setAccepted] = useState(false);
  const [answers, setAnswers] = useState<Answers>(initialAttempt?.state === 'draft' ? initialAttempt.answers : {});
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [notice, setNotice] = useState('');

  async function send(action: 'read' | 'start' | 'save' | 'submit' | 'withdraw') {
    if (busy) return;
    setBusy(true);
    setNotice('');
    const body = action === 'start' ? { action, version, consentVersion, accepted }
      : attempt?.state === 'draft' && action !== 'read'
        ? { action, version: attempt.snapshot.version, revision: attempt.revision,
            ...(action !== 'withdraw' && { answers }) }
        : { action: 'read' };
    const result = await apiRequest<Attempt>('/api/v1/surveys/' + survey + '/start', {
      method: 'POST', body: JSON.stringify(body),
    });
    setBusy(false);
    if (!result.ok || result.meta?.isMock !== true) {
      setNotice(!result.ok && result.error.code === 'ERR_VALIDATION_FAILED' ? 'รูปแบบหรือขนาดคำตอบไม่ถูกต้อง กรุณาตรวจคำตอบ' : 'ยังยืนยันผลไม่ได้ ตรวจการเชื่อมต่อแล้วลองอีกครั้ง ระบบจะตรวจรายการเดิมก่อน');
      return;
    }
    const data = result.data;
    if (data.state === 'identity' && onIdentityRequired) {
      onIdentityRequired();
      return;
    }
    if (data.state === 'stale' && attempt?.state === 'draft') {
      setNotice('ร่างเปลี่ยนในอีกหน้าหนึ่ง ข้อมูลหน้านี้ยังไม่ได้บันทึก โหลดใหม่เพื่อดูร่างล่าสุด');
      return;
    }
    setAttempt(data.state === 'ready' && data.version !== version ? { state: 'stale' } : data);
    setAnswers(data.state === 'draft' ? data.answers : {});
    setReview(false);
    if (action === 'save' && data.state === 'draft') setNotice('บันทึกร่างแล้ว กลับมาที่รายการนี้ก่อนหมดเวลาเพื่อทำต่อ');
  }

  return (
    <fieldset disabled={busy} className="td-form mt-5 min-w-0 space-y-4 border-t pt-4">
      <legend className="font-semibold">แบบตอบแบบสอบถาม</legend>
      {!attempt && <button className="td-outline" onClick={() => send('read')}>ตรวจสอบสิทธิ์ / กลับมาทำต่อ</button>}
      {attempt?.state === 'ready' && (
        <>
          <p>เริ่มแล้วจะจองโควตา ร่างหมดอายุหรือถอนความยินยอมแล้วเริ่มใหม่ไม่ได้ เมื่อส่ง ผู้เก็บข้อมูลจะเห็นคำตอบพร้อมรหัสนามแฝง อย่าใส่ข้อมูลส่วนตัว</p>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} />
            ฉันอ่านและยินยอมตามเงื่อนไขฉบับ {consentVersion} ด้านบน
          </label>
          <button className="td-primary" disabled={!accepted || !consent.trim()} onClick={() => send('start')}>เริ่มตอบแบบสอบถาม</button>
        </>
      )}
      {attempt?.state === 'draft' && (
        <>
          <h3>{review ? 'ตรวจคำตอบก่อนส่ง' : 'ฉบับร่าง'}</h3>
          <p>ร่างหมดอายุ {new Date(attempt.expires).toLocaleString('th-TH')} ตามเวลาอุปกรณ์ กดบันทึกร่างก่อนออก</p>
          <details><summary>ความยินยอมของร่างนี้ ฉบับ {attempt.snapshot.consentVersion}</summary>
            <p className="whitespace-pre-wrap">{attempt.snapshot.consent}</p>
          </details>
          {attempt.snapshot.questions.map((q, index) => (
            <fieldset key={q.id} className="min-w-0 border-t pt-3">
              <legend>{index + 1}. {q.text} · {q.is_required ? 'จำเป็น' : 'ข้ามได้'}</legend>
              <p className="td-muted">{q.description}</p>
              {review ? <p className="whitespace-pre-wrap">{answerLabel(q, answers[q.id])}</p> :
                <AnswerField q={q} value={answers[q.id]} change={value => {
                  setNotice('');
                  setAnswers(prev => ({ ...prev, [q.id]: value }));
                }} />}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-3">
            {review ? <>
              <button className="td-outline" onClick={() => setReview(false)}>แก้ไข</button>
              <button className="td-primary" onClick={() => send('submit')}>ยืนยันส่งคำตอบ</button>
            </> : <>
              <button className="td-outline" onClick={() => send('save')}>บันทึกร่าง</button>
              <button className="td-primary" onClick={() => {
                const index = attempt.snapshot.questions.findIndex(q => invalidAnswer(q, answers[q.id]));
                if (index >= 0) return setNotice('กรุณาตรวจคำตอบข้อ ' + (index + 1));
                setNotice('');
                setReview(true);
              }}>ตรวจคำตอบ</button>
              <button className="td-link" onClick={() => ask({
                title: 'ถอนความยินยอมและลบร่าง?',
                description: 'ระบบจะลบร่างคำตอบนี้อย่างถาวร คุณจะเริ่มตอบแบบสอบถามชุดนี้อีกไม่ได้',
                action: 'ถอนและลบร่าง',
                onConfirm: () => void send('withdraw'),
              })}>ถอนความยินยอม</button>
              {dialog}
            </>}
          </div>
        </>
      )}
      <p role="status">
        {!busy && !notice && attempt?.state === 'submitted' && <DeeDee pose="success" placement="submitted" />}
        {busy ? 'กำลังดำเนินการ…' : notice ||
        (attempt && attempt.state !== 'draft' && attempt.state !== 'ready' ? messages[attempt.state] : '')}</p>
    </fieldset>
  );
}
