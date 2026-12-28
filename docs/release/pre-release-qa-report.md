# รายงานตรวจสอบก่อนปล่อย (Pre-Release QA Report: Accessibility, Performance/SEO & E2E)

วันที่ตรวจสอบ: 28 ธันวาคม 2569 (2026-12-28)

---

## 1. สิ่งที่แก้ไข

### Accessibility, Contrast, Focus & Mobile Touch Targets
- **Dark-Mode Contrast & Focus Ring:** เปลี่ยนสีข้อความลิงก์และ `:focus-visible` จาก `var(--td-emerald-hover)` เป็น `var(--td-emerald-ink)` ใน `src/app/globals.css`, `src/components/selling-replica/styles/tobdee-landing.css`, `src/components/layout/PolicyPage.tsx`, `src/components/auth/LoginForm.tsx`, `src/components/auth/ForgotPasswordForm.tsx`, `src/components/auth/AuthScreen.tsx` (คอนทราสต์วัดจริงเพิ่มจาก `2.20–2.82:1` เป็น **`9.49:1`**, focus ring **`9.49–14.62:1`**)
- **Sidebar Contrast & Skip-Link:** แก้สีหัวข้อ `.td-sidebar` บนพื้น `--td-navy` และเพิ่ม skip-to-content link ใน `src/components/layout/WorkspaceShell.tsx` พร้อมปรับ focus style ใน `PolicyPage.tsx`
- **Modal / Popover Focus Management:** เพิ่ม keyboard `Tab`/`Shift+Tab` focus trap และคืน focus เมื่อปิดใน `GoogleFormImportModal.tsx`, คืน focus ไปที่ `ntf-bell-btn` เมื่อกด `Escape` ใน `NotificationCenter.tsx`, และผูก `aria-invalid`/`aria-describedby` ใน `ForgotPasswordForm.tsx`
- **Mobile Touch Targets:** ขยาย hit area ของ `.td-infotip-btn` (`35×35px`) ใน `src/components/ui/info-tip.css` และขยายปุ่ม toggle รหัสผ่าน/ลิงก์ยินยอมเป็น `44px` (`min-h-11`)

### Performance, CLS & SEO / Indexing Policy
- เพิ่ม `src/app/robots.ts` (ปิด crawl เส้นทางภายใน/auth/API ทั้งหมด) และ `src/app/sitemap.ts` (`/`, `/terms`, `/privacy`, `/refund`, `/cookies`)
- เพิ่ม `robots: { index: false, follow: false }` ใน `src/app/(auth)/layout.tsx`, `src/app/(app)/layout.tsx`, `src/app/admin/layout.tsx`, `src/app/onboarding/layout.tsx` และเพิ่ม title ให้ `/forgot-password`, `/reset-password`
- เพิ่ม `metadataBase`, `openGraph`, `twitter` ใน `src/app/layout.tsx` และเพิ่ม `description` เฉพาะหน้า + `alternates.canonical` ในหน้าสาธารณะทั้ง 5 หน้า
- เพิ่ม `priority = true` ใน `src/components/brand/BrandLogo.tsx` เพื่อไม่ให้โลโก้ LCP บน `/login` และ `/register` ติด `loading="lazy"`

### End-to-End, Boundary Guards & Test Suites
- เพิ่มการตรวจ UUID ใน `src/app/api/v1/my-surveys/[id]/route.ts` (คืน `400` แทน `500`) และเพิ่ม root error boundary `src/app/error.tsx`
- อัปเดต `playwright.config.ts`, `tests/e2e/navigation.spec.ts`, `tests/e2e/phase0-1.spec.ts`, `tests/browser/survey-editor.mjs` และเพิ่ม `tests/e2e/boundary-gates.spec.ts` (ตรวจ 404, `/robots.txt`, `/sitemap.xml`, `503` ปิดถอน/ยืนยันตัวตน, `401`, CSRF `403` โดยไม่จ่ายเงินจริงหรือใช้ข้อมูลส่วนตัวจริง)

---

## 2. ผลการทดสอบหลังแก้ไขและ Build ใหม่

| รายการตรวจสอบ | ผลลัพธ์ | รายละเอียด |
|---|---|---|
| `npm.cmd run typecheck` | PASS | 0 errors |
| `npm.cmd test` (Vitest) | PASS | 35/35 ไฟล์ (244/244 tests) |
| `npm.cmd run lint` | PASS | 0 errors |
| `npm.cmd run build:safe` | PASS | 45/45 routes (รวม `/robots.txt`, `/sitemap.xml`) |
| Playwright E2E (Desktop + Mobile) | PASS | 28/28 tests (`policies`, `navigation`, `phase0-1`, `boundary-gates`) |
| Standalone Browser Suites | PASS | `budget-step.mjs`, `wallet.mjs`, `survey-editor.mjs` (1280/375/320px) |
| Chrome 159 + Edge 159 Live Checks | PASS | Dark-mode contrast `9.49:1`, focus ring `9.49–14.62:1`, `noindex` ครบ, 0 console/page errors, 0 horizontal overflow ที่ 320px & 375px |
| Multi-Run Perf / CLS (Desktop Fast vs Mobile Slow 4G + 4× CPU) | วัดซ้ำ 7 หน้า | Mobile Cold LCP สูงสุดที่ `/` = `1,544ms` (`< 2,500ms`), CLS สูงสุดที่ `/terms` = `0.0247` (`< 0.1`, Warm = `0.0000`) |

---

## 3. ข้อจำกัดของการทดสอบ

1. **เบราว์เซอร์และอุปกรณ์จริง:** ทดสอบจริงได้บน Chrome 159 และ Edge 159 (Chromium) เท่านั้น ยังไม่ได้ทดสอบบน Firefox / WebKit (Safari) หรือมือถือ iOS / Android ฮาร์ดแวร์จริง
2. **Screen Reader จริง:** ตรวจผ่าน DOM/ARIA/Focus/Keyboard อัตโนมัติ ยังไม่ได้ทดสอบการอ่านเสียงจริงด้วย NVDA / VoiceOver / TalkBack
3. **สภาพแวดล้อมวัดความเร็ว:** วัดบน `next start` ในเครื่อง (`127.0.0.1`) จึงไม่รวม DNS/TLS/CDN ปลายทาง, Latency ฐานข้อมูลจริงของหน้าล็อกอิน, และค่า INP จากผู้ใช้จริง (CrUX)
4. **พื้นที่หลังล็อกอิน:** ทดสอบโดยไม่ใช้บัญชีจริง ข้อมูลส่วนตัวจริง หรือการจ่ายเงินจริง

---

## 4. Pre-Release Blockers ที่ต้องตัดสินใจก่อนใช้งานจริง

1. **Live Payment Gateway (`src/app/api/v1/my-surveys/[id]/topup/route.ts`):** ปัจจุบันปิดรับชำระเงินจริง ต้องเลือกผู้ให้บริการและเชื่อม webhook/reconciliation
2. **สิทธิ์ยืนยันตัวตน ThaID RP หรือผู้ให้บริการ eKYC (`src/modules/identity/readiness.ts`):** ปิดอยู่ (`503`) ต้องขออนุญาต RP จากกรมการปกครอง (DOPA) หรือทำสัญญา eKYC เอกชนแยกต่างหาก + ตั้งค่า credentials & `IDENTITY_HASH_PEPPER`
3. **โหมดการถอนเงินจริง (`src/modules/wallet/withdrawals.ts`):** ปิดอยู่ (`disabled` / `503`) ต้องตัดสินใจเลือก `manual` / `batch` / `instant`, ผูก KYC เทียบชื่อบัญชี, กำหนดขั้นต่ำ ค่าธรรมเนียม ภาษี และ SLA
4. **การรับรองทางกฎหมาย & ข้อมูลผู้ดำเนินการ:** ตั้งค่า `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL` และให้ผู้เชี่ยวชาญด้านกฎหมาย/ภาษี/PDPA ตรวจ `/terms`, `/privacy`, `/cookies`, `/refund` ก่อนเปิดรับเงินจริง
