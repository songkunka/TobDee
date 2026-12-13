'use client';

import { useState } from 'react';

interface StickyNoteItem {
  id: string;
  text: string;
  bg: string;
  posClass: string;
}

const NOTES: StickyNoteItem[] = [
  {
    id: 'chat',
    text: 'ต้องใช้แชท 3 แอปคุยกับลูกค้าแต่ละคน',
    bg: '#b9f6ca',
    posClass: 'md:translate-y-2 md:-rotate-3',
  },
  {
    id: 'unpaid',
    text: 'ลูกค้ายังไม่จ่ายเงินเลย...',
    bg: '#d7c4ff',
    posClass: 'md:translate-y-6 md:rotate-2',
  },
  {
    id: 'docs',
    text: 'เอกสารงานควรเก็บไว้ที่ไหนดี?',
    bg: '#ffaa96',
    posClass: 'md:-translate-y-2 md:rotate-1',
  },
  {
    id: 'reviews',
    text: 'ยังไม่มีรีวิวเลย จะสร้างความน่าเชื่อถือยังไงดี...',
    bg: '#ffe58f',
    posClass: 'md:translate-y-4 md:-rotate-2',
  },
  {
    id: 'portfolio',
    text: 'จะทำเว็บพอร์ตโฟลิโอยังไงดี?',
    bg: '#b5f5ec',
    posClass: 'md:translate-y-8 md:rotate-3',
  },
];

export function StickyPainBoard() {
  const [focusedId, setFocusedId] = useState<string | null>(null);

  return (
    <section
      aria-labelledby="pain-heading"
      className="bg-[#0d1117] px-5 py-24 text-white sm:py-32"
    >
      <div className="mx-auto max-w-[1060px] text-center">
        <h2
          id="pain-heading"
          className="text-3xl font-bold tracking-tight text-white sm:text-5xl"
        >
          เป็นฟรีแลนซ์นี่มันโคตรยาก..
        </h2>
        <p className="mt-3 text-sm text-[#9ca3af] sm:text-base">
          ปัญหาอื่น เดี๋ยวเราจัดการให้
        </p>

        <div className="mx-auto mt-14 grid max-w-[820px] grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {NOTES.map((note) => {
            const isFocused = focusedId === note.id;
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => setFocusedId(isFocused ? null : note.id)}
                style={{ backgroundColor: note.bg }}
                className={`min-h-[175px] cursor-pointer rounded-sm p-6 text-left text-base font-medium leading-snug text-[#111315] shadow-[0_18px_40px_rgba(0,0,0,0.45)] transition duration-200 hover:-translate-y-2 hover:rotate-0 ${
                  note.posClass
                } ${isFocused ? 'z-20 scale-105 rotate-0 ring-4 ring-white/40' : ''}`}
              >
                {note.text}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
