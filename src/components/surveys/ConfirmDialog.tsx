'use client';

import { useEffect, useId, useRef, useState } from 'react';
import './confirm-dialog.css';

type Confirmation = {
  title: string;
  description: string;
  action: string;
  onConfirm: () => void;
};

export function useConfirmation() {
  const [request, ask] = useState<Confirmation | null>(null);
  const dialog = request && <ConfirmDialog {...request} dismiss={() => ask(null)} />;
  return { ask, dialog };
}

function ConfirmDialog({ title, description, action, onConfirm, dismiss }: Confirmation & { dismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    const element = ref.current!;
    // Let showModal focus the safe action before any destructive button.
    cancelRef.current!.autofocus = true;
    element.showModal();
    return () => element.close();
  }, []);

  function cancel() {
    ref.current?.close();
    dismiss();
  }

  return (
    <dialog ref={ref} className="td-confirm" aria-labelledby={id} aria-describedby={id + '-detail'}
      onCancel={dismiss}>
      <h2 id={id}>{title}</h2>
      <p id={id + '-detail'}>{description}</p>
      <div className="td-confirm-actions">
        <button type="button" className="td-confirm-danger" onClick={() => {
          cancel();
          onConfirm();
        }}>{action}</button>
        <button ref={cancelRef} type="button" onClick={cancel}>ยกเลิก</button>
      </div>
      <button type="button" className="td-confirm-close" aria-label="ปิด" onClick={cancel}>×</button>
    </dialog>
  );
}
