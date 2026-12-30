# คู่มือการตั้งค่าช่องทางรับชำระเงิน (Payment Gateway) และระบบคำขอคืนงบประมาณโครงการ

เอกสารนี้สรุปขั้นตอนการตั้งค่าระบบรับชำระเงินสำหรับผู้สร้างแบบสอบถาม (Stripe Thailand หรือ Omise / Opn Payments) และการนำส่ง SQL Migration สำหรับตารางคำขอคืนงบประมาณโครงการ (`project_refund_requests`) บน Supabase

---

## 1. สถาปัตยกรรมการทำงานของระบบชำระเงิน

- ระบบรองรับผู้ให้บริการชำระเงิน 2 รายในประเทศไทย สลับผ่านตัวแปรสภาพแวดล้อมฝั่งเซิร์ฟเวอร์ `PAYMENT_GATEWAY_MODE`
  - `disabled` (ค่าเริ่มต้น): ปิดการสร้างรายการชำระเงินจริงแบบ fail-closed (`503 ERR_BACKEND_NOT_CONFIGURED`) จนกว่าจะตั้งค่าคีย์จริงครบถ้วน
  - `stripe`: ใช้ Stripe Thailand Checkout Session รองรับ PromptPay และบัตรเครดิต/เดบิต (สกุลเงิน `THB` หน่วยสตางค์)
  - `omise`: ใช้ Omise / Opn Payments Thailand รองรับ PromptPay QR และบัตรเครดิต/เดบิต (สกุลเงิน `THB` หน่วยสตางค์)
- **หลักความปลอดภัยทางบัญชี (Double-Entry Ledger):**
  - ระบบจะบันทึกยอดเข้า `project_wallets` และ `ledger_transactions` ประเภท `PROJECT_TOPUP` **เฉพาะหลังได้รับการยืนยันจาก Webhook ที่ตรวจสอบความถูกต้องแล้วเท่านั้น**
  - Stripe ตรวจสอบลายเซ็น `Stripe-Signature` ด้วย HMAC-SHA256 และช่วงเวลาป้องกัน replay ไม่เกิน 300 วินาที
  - Omise ตรวจสอบ shared secret (เมื่อตั้งค่าไว้) และ **ดึงสถานะรายการจาก `GET https://api.omise.co/charges/{chargeId}` แบบ server-to-server เสมอ** เพื่อยืนยัน `paid === true`, `status === "successful"` และ `currency === "thb"` ก่อนลงบัญชี

---

## 2. การตั้งค่า Stripe Thailand

1. เปิดใช้งานบัญชี Stripe Thailand และเปิดรับชำระเงิน **PromptPay** และ **Card** ในหน้า Stripe Dashboard → Settings → Payment methods
2. คัดลอก Secret Key (`sk_live_...`) จากเมนู Developers → API keys
3. สร้าง Webhook Endpoint ที่เมนู Developers → Webhooks:
   - **Endpoint URL:** `https://<your-production-domain>/api/v1/payment/webhooks/stripe`
   - **Events ที่ต้องเลือก:**
     - `checkout.session.completed`
     - `checkout.session.async_payment_succeeded`
     - `payment_intent.succeeded`
4. คัดลอก Signing secret (`whsec_...`) ของ Webhook Endpoint
5. ตั้งค่า Environment Variables ฝั่งเซิร์ฟเวอร์ (ห้ามใส่คำนำหน้า `NEXT_PUBLIC_`):
   ```env
   PAYMENT_GATEWAY_MODE=stripe
   STRIPE_SECRET_KEY=sk_live_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```

---

## 3. การตั้งค่า Omise / Opn Payments Thailand

1. เปิดใช้งานบัญชี Omise / Opn Payments Thailand และเปิดช่องทาง **PromptPay** (และบัตรเครดิต/เดบิตหากต้องการใช้งาน)
2. คัดลอก Public Key (`pkey_...`) และ Secret Key (`skey_...`) จากเมนู Keys ในแดชบอร์ด Omise
3. ตั้งค่า Webhook Endpoint ที่เมนู Webhooks:
   - **Endpoint URL:** `https://<your-production-domain>/api/v1/payment/webhooks/omise`
   - แนะนำให้สร้างค่าความลับสุ่มความยาวอย่างน้อย 32 ตัวอักษรสำหรับ `OMISE_WEBHOOK_SECRET` และส่งผ่าน header `x-omise-webhook-secret` หรือ query parameter `?secret=<OMISE_WEBHOOK_SECRET>`
   - **Event ที่ระบบประมวลผล:** `charge.complete` (ระบบจะเรียก `GET /charges/{id}` กลับไปตรวจสอบกับ Omise API ทุกครั้งก่อนบันทึกยอด)
4. ตั้งค่า Environment Variables ฝั่งเซิร์ฟเวอร์:
   ```env
   PAYMENT_GATEWAY_MODE=omise
   OMISE_PUBLIC_KEY=pkey_...
   OMISE_SECRET_KEY=skey_...
   OMISE_WEBHOOK_SECRET=<random-secret-32-chars-or-more>
   ```

---

## 4. การนำส่ง SQL Migration สำหรับระบบคำขอคืนงบประมาณโครงการ

ไฟล์ Migration แบบเดินหน้าเท่านั้น (forward-only):
- `supabase/migrations/full_platform/20261230000001_refund_requests_and_age20_alignment.sql`

สิ่งที่ Migration นี้ดำเนินการ:
1. สร้างตาราง `public.project_refund_requests` พร้อมดัชนี (indexes) และ partial unique index ป้องกันการสร้างคำขอคืนเงินซ้ำซ้อนในโครงการเดียวกันระหว่างที่มีคำขอเปิดอยู่
2. เปิดใช้ Row Level Security (RLS) ให้เจ้าของโครงการ ผู้ดูแลระบบ (`admin`) และเจ้าหน้าที่การเงิน (`finance_operator`) อ่านได้เฉพาะสิทธิ์ของตน ส่วนการสร้างและอัปเดตสถานะทำผ่าน `service_role` เท่านั้น
3. ปรับค่า `minimum_respondent_age` ในตาราง `public.system_configs` ให้เป็น `20` ปี (เกณฑ์บรรลุนิติภาวะตามกฎหมายไทย)

### วิธีนำส่ง Migration ขึ้น Supabase

```bash
# ตรวจสอบสถานะการเชื่อมต่อโปรเจกต์ Supabase
supabase status

# นำส่ง migration ล่าสุดไปยังฐานข้อมูลเป้าหมาย
supabase db push
```

หรือสามารถนำเนื้อหาจากไฟล์ `20261230000001_refund_requests_and_age20_alignment.sql` ไปรันใน Supabase Dashboard → SQL Editor ได้โดยตรง (สคริปต์รองรับการรันซ้ำอย่างปลอดภัยด้วย `IF NOT EXISTS` และ `ON CONFLICT DO NOTHING`)

---

## 5. ขั้นตอนการพิจารณาคำขอคืนงบประมาณสำหรับเจ้าหน้าที่การเงิน

1. ผู้สร้างแบบสอบถามสามารถส่งคำขอคืนยอดคงเหลือ (`available_satang`) ได้ผ่านหน้าตั้งค่างบประมาณโครงการเมื่อ:
   - มียอดคงเหลือที่ไม่ได้ถูกกันสำรองมากกว่า 0 บาท
   - ไม่มีคำตอบที่อยู่ระหว่างดำเนินการ (`STARTED`, `SUBMITTED`, `PENDING_REVIEW`, `UNDER_REVIEW`, `REJECTED_APPEALABLE`, `APPEAL_OPEN`)
   - ไม่มีคำขอคืนงบประมาณรายการอื่นที่เปิดค้างอยู่
2. คำขอจะปรากฏในคิวการเงินที่ `GET /api/v1/admin/queues` (`refundRequests`) สำหรับบทบาท `admin` และ `finance_operator`
3. เจ้าหน้าที่ไม่สามารถพิจารณาคำขอของตนเองได้ (Conflict-of-Interest Guard)
4. เมื่อโอนคืนเงินเรียบร้อยแล้ว เจ้าหน้าที่บันทึกการยืนยันผ่าน `POST /api/v1/admin/refunds/[id]/decision` พร้อม `action: "complete"` และ `transfer_ref` ระบบจะลงบัญชีคู่ `REFUND` (`DEBIT project_available`, `CREDIT external_clearing`) และส่งการแจ้งเตือนถึงเจ้าของโครงการโดยอัตโนมัติ
