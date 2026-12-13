import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SellingCopy } from '../data/i18n';

interface PainSectionProps {
  copy: SellingCopy;
}

interface StickyNote {
  id: string;
  text: string;
  bg: string;
  rotate: number;
  leftPct: number;
  topPct: number;
  width: number;
  height: number;
  z: number;
  extra?: boolean;
}

export const PainSection: React.FC<PainSectionProps> = ({ copy }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const [extraCount, setExtraCount] = useState(0);
  const [offsets, setOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
  const [zOrders, setZOrders] = useState<Record<string, number>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const dragStateRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
  } | null>(null);

  const baseNotes: StickyNote[] = useMemo(
    () => [
      {
        id: 'base-0',
        text: copy.pain.notes[0],
        bg: '#b3efbd',
        rotate: -4,
        leftPct: 23.468,
        topPct: 34.9805,
        width: 240,
        height: 240,
        z: 1,
      },
      {
        id: 'base-1',
        text: copy.pain.notes[2],
        bg: '#ffafa3',
        rotate: -2,
        leftPct: 55.767,
        topPct: 31.6102,
        width: 240,
        height: 240,
        z: 2,
      },
      {
        id: 'base-2',
        text: copy.pain.notes[1],
        bg: '#d3bdff',
        rotate: 4,
        leftPct: 39.2,
        topPct: 38.2,
        width: 240,
        height: 240,
        z: 3,
      },
      {
        id: 'base-3',
        text: copy.pain.notes[3],
        bg: '#b3f4ef',
        rotate: -4,
        leftPct: 47.4,
        topPct: 56.8,
        width: 240,
        height: 240,
        z: 4,
      },
      {
        id: 'base-4',
        text: copy.pain.notes[4],
        bg: '#ffe299',
        rotate: 4,
        leftPct: 30.2,
        topPct: 59.0,
        width: 240,
        height: 240,
        z: 5,
      },
    ],
    [copy.pain.notes]
  );

  const extraNotes: StickyNote[] = useMemo(
    () => [
      {
        id: 'extra-0',
        text: copy.pain.notes[5],
        bg: '#e6e6e6',
        rotate: -6,
        leftPct: 12,
        topPct: 22,
        width: 220,
        height: 220,
        z: 6,
        extra: true,
      },
      {
        id: 'extra-1',
        text: copy.pain.notes[6],
        bg: '#ffd3a8',
        rotate: 5,
        leftPct: 72,
        topPct: 24,
        width: 220,
        height: 220,
        z: 7,
        extra: true,
      },
      {
        id: 'extra-2',
        text: copy.pain.notes[7],
        bg: '#b3f4ef',
        rotate: 3,
        leftPct: 14,
        topPct: 64,
        width: 220,
        height: 220,
        z: 8,
        extra: true,
      },
      {
        id: 'extra-3',
        text: copy.pain.notes[8],
        bg: '#ffafa3',
        rotate: -5,
        leftPct: 70,
        topPct: 60,
        width: 220,
        height: 220,
        z: 9,
        extra: true,
      },
      {
        id: 'extra-4',
        text: copy.pain.notes[9],
        bg: '#ffe299',
        rotate: -3,
        leftPct: 40,
        topPct: 16,
        width: 220,
        height: 220,
        z: 10,
        extra: true,
      },
      {
        id: 'extra-5',
        text: copy.pain.notes[10],
        bg: '#d3bdff',
        rotate: 6,
        leftPct: 58,
        topPct: 68,
        width: 220,
        height: 220,
        z: 11,
        extra: true,
      },
    ],
    [copy.pain.notes]
  );

  // Reveal extra notes progressively as user scrolls through pain section
  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      const sec = sectionRef.current;
      if (!sec) return;
      const rect = sec.getBoundingClientRect();
      const total = Math.max(1, rect.height - window.innerHeight);
      const passed = Math.max(0, -rect.top);
      const frac = Math.min(1, passed / total);
      // Reveal extra notes between 28% and 68% scroll of pain section
      const count =
        frac < 0.28
          ? 0
          : Math.min(extraNotes.length, Math.ceil(((frac - 0.28) / 0.38) * extraNotes.length));
      setExtraCount(count);
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [extraNotes.length]);

  const handlePointerDown = (note: StickyNote, e: React.PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia('(max-width: 860px)').matches) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const cur = offsets[note.id] ?? { dx: 0, dy: 0 };
    dragStateRef.current = {
      id: note.id,
      startX: e.clientX,
      startY: e.clientY,
      origDx: cur.dx,
      origDy: cur.dy,
    };
    setDraggingId(note.id);
    setZOrders((prev) => {
      const maxZ = Math.max(12, ...Object.values(prev));
      return { ...prev, [note.id]: maxZ + 1 };
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st) return;
    const dx = st.origDx + (e.clientX - st.startX);
    const dy = st.origDy + (e.clientY - st.startY);
    setOffsets((prev) => ({ ...prev, [st.id]: { dx, dy } }));
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
    setDraggingId(null);
  };

  const visibleNotes = [...baseNotes, ...extraNotes.slice(0, extraCount)];

  return (
    <section
      ref={sectionRef}
      className="pain is-pain-dark"
      aria-labelledby="pain-heading"
      data-start-selling-scene="active"
    >
      <div className="pain-sticky">
        <div ref={canvasRef} className="pain-canvas">
          {visibleNotes.map((note) => {
            const off = offsets[note.id] ?? { dx: 0, dy: 0 };
            const isDragging = draggingId === note.id;
            return (
              <div
                key={note.id}
                role="button"
                tabIndex={0}
                aria-label={note.text}
                className={`pain-note ${note.extra ? 'extra' : ''} ${isDragging ? 'dragging' : ''}`}
                onPointerDown={(e) => handlePointerDown(note, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={
                  {
                    '--note-bg': note.bg,
                    '--note-rotate': `${note.rotate}deg`,
                    left: `${note.leftPct}%`,
                    top: `${note.topPct}%`,
                    width: `${note.width}px`,
                    height: `${note.height}px`,
                    zIndex: zOrders[note.id] ?? note.z,
                    translate: `${off.dx}px ${off.dy}px`,
                  } as React.CSSProperties
                }
              >
                <p>{note.text}</p>
              </div>
            );
          })}
        </div>

        <div className="pain-inner">
          <div className="pain-copy">
            <h2 id="pain-heading">{copy.pain.heading}</h2>
            <p>{copy.pain.body}</p>
          </div>
          <div className="pain-notes" aria-hidden="true">
            <div className="pain-notes-stage" />
          </div>
        </div>
      </div>

      <div className="pain-hold" aria-hidden="true" />
    </section>
  );
};
