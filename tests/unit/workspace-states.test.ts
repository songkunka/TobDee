import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, expect, test, vi } from 'vitest';
import { Empty, Loading, LoadError } from '@/components/profile-ui/WorkspaceUI';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.stubGlobal('React', React);
afterAll(() => vi.unstubAllGlobals());

test('workspace distinguishes loading, empty results and retryable failures', () => {
  const loading = renderToStaticMarkup(createElement(Loading));
  expect(loading).toContain('role="status"');
  expect(loading).toContain('กำลังโหลด');
  const emptyState = {
    icon: 'surveys' as const, title: 'ยังไม่มีแบบสอบถาม', children: 'กลับมาตรวจสอบภายหลัง',
  };
  const empty = renderToStaticMarkup(createElement(Empty, emptyState));
  expect(empty).toContain('role="status"');
  expect(empty).toContain('ยังไม่มีแบบสอบถาม');
  const error = renderToStaticMarkup(createElement(LoadError, { label: 'แบบสอบถาม' }));
  expect(error).toContain('role="alert"');
  expect(error).toContain('โหลดแบบสอบถามไม่สำเร็จ');
  expect(error).toContain('ลองอีกครั้ง');
});
