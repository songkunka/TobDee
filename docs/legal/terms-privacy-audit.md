# ผลตรวจข้อกำหนดการใช้บริการ (`/terms`) และประกาศความเป็นส่วนตัว (`/privacy`) กับระบบจริง

> **หลักการสำคัญ:** เอกสารและหน้าเว็บทุกหน้าสะท้อนเฉพาะข้อเท็จจริงที่ยืนยันได้จากโค้ดและโครงสร้างพื้นฐานที่ใช้งานจริง **ไม่มีการเติมชื่อนิติบุคคล อีเมลติดต่อ หรือกำหนดวันลบสำรองที่ยังไม่ได้ยืนยัน**

---

## 1. สิ่งที่ตรวจพบและปรับปรุงให้ตรงกับระบบจริง

| หัวข้อ | สถานะเดิมใน `/terms`, `/privacy`, `/cookies` | ระบบจริงในโค้ด | การแก้ไขที่ทำแล้ว |
|---|---|---|---|
| **Google & Facebook OAuth** | `/privacy` และ `/cookies` กล่าวถึงเฉพาะ Google | `LoginForm.tsx` เปิดใช้งานทั้ง **Google** และ **Facebook** (Facebook ขอสิทธิ์ `email` พร้อม `rerequest`) ผ่าน Supabase Auth | เพิ่ม Facebook ครบทั้งใน `/privacy` และ `/cookies` |
| **ผู้ดำเนินการและช่องทางเมื่อเข้าไม่ได้** | `PolicyPage.tsx` มีเฉพาะลิงก์ในบัญชี (`/profile`, `/privacy-settings`, `/login`) ไม่มีชื่อผู้ดำเนินการหรือช่องทางกู้คืน/ติดต่อนอกบัญชี | มี `/forgot-password` ที่เข้าได้โดยไม่ต้องล็อกอิน แต่ยังไม่ได้ตั้งค่าชื่อผู้ดำเนินการและอีเมลสนับสนุนใน env | เพิ่ม `getLegalOperatorInfo()` ใน `src/lib/legal.ts` รองรับ `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_CONTACT_URL` (แสดงเมื่อตั้งค่าจริง ไม่แต่งขึ้นเอง) + ลิงก์ `/forgot-password` ใน `PolicyPage.tsx` |
| **วิธีอุทธรณ์คำตอบ** | `/terms` กล่าวสั้น ๆ โดยไม่ระบุหน้าต่างเวลาหรือกลไก | `POST /api/v1/responses/[id]/appeal` ให้ยื่นอุทธรณ์ 1 ครั้งภายใน **72 ชม.** นับจากเวลาแจ้งผล (`rejected_notified_at`) ผ่าน `/history` และตรวจโดยทีมกลางที่ไม่มีส่วนได้เสีย (ผู้เก็บข้อมูลทำได้เพียง flag) | เพิ่มหัวข้อ "การอุทธรณ์ผลพิจารณาคำตอบ" ที่ตรงกับโค้ดจริงใน `/terms` และเชื่อมลิงก์ `/history` |
| **เกณฑ์เก็บ/ลบข้อมูล 3 ชั้น & สำเนาสำรอง** | `/privacy` กล่าวรวม ๆ ไม่แยกชั้นข้อมูลและ Pre-Erasure Gate | ระบบมี Pre-Erasure Gate (`pending_review_rewards`, `under_review_responses`, `open_appeals`, `active_withdrawals`) และแยก 3 ชั้น: `identity_vault` (ลบ), `survey_responses` (anonymize ผ่าน `pseudonym_id`), `ledger` + `audit_logs` (append-only) + สำเนาสำรองของ Supabase/Netlify | อธิบายครบทั้ง 3 ชั้น, Pre-Erasure Gate และระบุตรงไปตรงมาว่ายังไม่มียืนยันกำหนดวันลบถาวรของสำเนาสำรองครบทุกประเภท |
| **ผู้ประมวลผลข้อมูล** | ระบุ Netlify + Supabase + Google | ใช้จริงคือ Netlify, Supabase (Auth/DB/Private Storage `ethics-docs`), และ Google/Facebook เมื่อผู้ใช้เลือก OAuth (ระบบ Payment/ThaID จริงยังปิดอยู่) | อัปเดตให้ตรงกับผู้ประมวลผลที่ใช้จริงเท่านั้น ไม่เคลมว่ามี ThaID หรือ Payment Gateway จริงกำลังประมวลผล |
| **ลิงก์นโยบายการคืนเงินในบริบทที่เกี่ยวข้อง** | มีเฉพาะ footer, `/wallet`, `/privacy-settings` | ขาดลิงก์ใน `/terms`, `/privacy`, `ProjectSetup` (`#budget` & `#summary`), และ `CollectorBillingClient` | เพิ่มลิงก์ `/refund` ใน `PolicyPage` (`relatedLinks` + aside), `ProjectSetup` Step 3 & Step 5, และ `CollectorBillingClient` |

---

## 2. ข้อมูลที่ยังต้องให้เจ้าของระบบและผู้เชี่ยวชาญยืนยันก่อนเปิดเชิงพาณิชย์ (ห้ามเติมเอง)

- [ ] **ชื่อผู้ดำเนินการ / นิติบุคคลที่แท้จริง** → ตั้งค่าใน `NEXT_PUBLIC_OPERATOR_NAME`
- [ ] **อีเมลติดต่อสาธารณะเมื่อเข้าสู่ระบบไม่ได้ (สำหรับคำขอ PDPA / อุทธรณ์ / คืนเงิน)** → ตั้งค่าใน `NEXT_PUBLIC_SUPPORT_EMAIL` และ/หรือ `NEXT_PUBLIC_SUPPORT_CONTACT_URL`
- [ ] **ตารางกำหนดระยะเวลาจัดเก็บและลบถาวร (Retention Schedule)** ของแต่ละประเภทข้อมูล (บัญชีที่หยุดใช้งาน, บันทึกธุรกรรมบัญชีคู่ตามกฎหมายบัญชี/ภาษี, บันทึกความปลอดภัย และรอบสำรองข้อมูล Supabase/Netlify)
- [ ] **การทบทวนทางกฎหมาย PDPA และกฎหมายคุ้มครองผู้บริโภค** โดยผู้เชี่ยวชาญก่อนเปิดรับชำระเงินจริงหรือเปิดใช้งาน ThaID/eKYC จริง
