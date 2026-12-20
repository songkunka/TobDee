'use client';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="td-panel td-row">
      <p>เปิดหน้านี้ไม่ได้ในขณะนี้</p>
      <button className="td-outline" type="button" onClick={reset}>ลองอีกครั้ง</button>
    </div>
  );
}
