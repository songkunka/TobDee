'use client';

import { useState } from 'react';

interface StickyNote {
  id: string;
  question: string;
  answer: string;
  rotation: string;
}

const NOTES: StickyNote[] = [
  {
    id: 'match',
    question: '“หาผู้ตอบที่ตรงกลุ่มเป้าหมายจริงได้ยากมาก...”',
    answer: 'TobDee จัดเก็บโปรไฟล์เชิงประชากรศาสตร์แบบมีโครงสร้าง เพื่อจับคู่กลุ่มตัวอย่างได้แม่นยำ',
    rotation: '-rotate-2',
  },
  {
    id: 'bias',
    question: '“ไม่แน่ใจว่าคำถามที่เขียนขึ้นชี้นำคำตอบหรือเปล่า?”',
    answer: 'วางโครงสร้าง AI Research Guardian ช่วยตรวจสอบคำถามชี้นำก่อนเปิดเก็บข้อมูล',
    rotation: 'rotate-1',
  },
  {
    id: 'privacy',
    question: '“กังวลเรื่อง PDPA และเอกสารรับรองจริยธรรม (EC/IRB)”',
    answer: 'แยกยอมรับ Terms/Privacy ชัดเจน พร้อม Private Storage และ Publish Gate ใน Phase 3',
    rotation: '-rotate-1',
  },
  {
    id: 'trust',
    question: '“ตอบแบบสอบถามแล้วจะมั่นใจได้ยังไงว่าโปร่งใส?”',
    answer: 'ไม่จำลองตัวเลขหรือสถานะปลอม แสดงเงื่อนไขและสถานะจริงจากฐานข้อมูลทุกขั้นตอน',
    rotation: 'rotate-2',
  },
];

export function StickyPainPoints() {
  const [selectedId, setSelectedId] = useState<string>('match');
  const activeNote = NOTES.find((n) => n.id === selectedId) ?? NOTES[0];

  return (
    <div className="mt-10">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {NOTES.map((note) => {
          const isActive = note.id === selectedId;
          return (
            <button
              key={note.id}
              type="button"
              onClick={() => setSelectedId(note.id)}
              className={`group rounded-2xl border p-5 text-left transition duration-150 ${note.rotation} ${
                isActive
                  ? 'scale-[1.02] border-[#111827] bg-white shadow-md ring-2 ring-[#f37321]/30'
                  : 'border-[#e5e7eb] bg-white/80 hover:rotate-0 hover:border-[#9ca3af] hover:bg-white'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isActive ? 'bg-[#f37321]' : 'bg-[#d1d5db] group-hover:bg-[#9ca3af]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-medium text-[#9ca3af]">คลิกเพื่อดูคำตอบ</span>
              </div>
              <p className="text-sm font-semibold leading-relaxed text-[#111827]">
                {note.question}
              </p>
            </button>
          );
        })}
      </div>

      <div className="mx-auto mt-6 max-w-[680px] rounded-2xl border border-[#e5e7eb] bg-white px-6 py-4 text-center shadow-sm">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#bd4509]">
          HOW TOBDEE SOLVES IT
        </span>
        <p className="mt-1 text-sm font-medium text-[#111827] sm:text-base">
          {activeNote.answer}
        </p>
      </div>
    </div>
  );
}
