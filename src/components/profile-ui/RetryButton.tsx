'use client';

export function RetryButton() {
  return <button className="td-outline" type="button" onClick={() => window.location.reload()}>ลองอีกครั้ง</button>;
}
