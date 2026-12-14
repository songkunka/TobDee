import React, { useRef, useState } from 'react';
import { TOBDEE_PAIN } from '../data/tobdeeLanding';

export const PainSection: React.FC = () => {
  const [offsets, setOffsets] = useState<
    Record<string, { dx: number; dy: number }>
  >({});
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const dragStateRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
  } | null>(null);

  const hasMoved = Object.values(offsets).some(
    (o) => Math.abs(o.dx) > 4 || Math.abs(o.dy) > 4,
  );

  const handlePointerDown = (e: React.PointerEvent, id: string) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const cur = offsets[id] ?? { dx: 0, dy: 0 };
    dragStateRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      origDx: cur.dx,
      origDy: cur.dy,
    };
    setDraggingId(id);
  };

  const handlePointerMove = (e: React.PointerEvent, id: string) => {
    const d = dragStateRef.current;
    if (!d || d.id !== id) return;
    setOffsets((prev) => ({
      ...prev,
      [id]: {
        dx: d.origDx + (e.clientX - d.startX),
        dy: d.origDy + (e.clientY - d.startY),
      },
    }));
  };

  const handlePointerUp = (id: string) => {
    if (dragStateRef.current?.id === id) {
      dragStateRef.current = null;
      setDraggingId(null);
    }
  };

  return (
    <section
      className="tb-dark-section tb-reveal bg-[#1D2B26] px-5 py-20 text-white sm:px-10 sm:py-24"
      aria-labelledby="pain-heading"
    >
      <div className="mx-auto max-w-5xl space-y-12">
        <header className="mx-auto max-w-2xl space-y-3 text-center">
          <h2
            id="pain-heading"
            className="text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            {TOBDEE_PAIN.heading}
          </h2>
          <p className="text-sm leading-relaxed text-[#D4E3DC] sm:text-base">
            {TOBDEE_PAIN.body}
          </p>
          {hasMoved && (
            <button
              type="button"
              onClick={() => setOffsets({})}
              className="mt-2 rounded-full border border-white/25 px-3.5 py-1 text-xs font-medium text-[#A5E3D6] transition hover:bg-white/10"
            >
              รีเซ็ตตำแหน่งกระดาษโน้ต
            </button>
          )}
        </header>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TOBDEE_PAIN.notes.map((note) => {
            const off = offsets[note.id] ?? { dx: 0, dy: 0 };
            const isDragging = draggingId === note.id;
            return (
              <div
                key={note.id}
                role="button"
                tabIndex={0}
                onPointerDown={(e) => handlePointerDown(e, note.id)}
                onPointerMove={(e) => handlePointerMove(e, note.id)}
                onPointerUp={() => handlePointerUp(note.id)}
                onPointerCancel={() => handlePointerUp(note.id)}
                className={`tb-sticky-note ${isDragging ? 'is-dragging' : ''}`}
                style={{
                  background: note.bg,
                  transform: `translate(${off.dx}px, ${off.dy}px) rotate(${note.rotate}deg)`,
                }}
              >
                <span className="inline-flex w-fit rounded-full bg-[#1D2B26]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#1D2B26]">
                  {note.tag}
                </span>
                <p className="mt-4 text-base font-bold leading-snug text-[#1D2B26]">
                  {note.text}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
