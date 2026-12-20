# TobDee 7.3 • ผลตรวจและแผนฐานข้อมูล

สถานะ **ร่างสำหรับตรวจทานในเครื่อง** ยังไม่ผ่านการรันกับ PostgreSQL ห้ามนำไปลงระบบจริง ไม่ได้รัน SQL ที่ Supabase ไม่ได้อ่านแถวข้อมูลผู้ใช้หรือเปลี่ยนบริการ ไฟล์ชุดนี้อยู่นอกโฟลเดอร์ migrations ที่ใช้ deploy

## หลักฐานและขอบเขต

| สิ่งที่ตรวจ | TobDee เดิม (ap-northeast-1) | tobdee-staging (eu-west-2) |
|---|---|---|
| Dashboard / Migrations | ไม่พบประวัติ | ไม่พบประวัติ |
| public | 33 ตาราง 322 คอลัมน์ | Schema Visualizer ไม่พบตาราง |
| Functions | เห็น 7 ใน public รวมฟังก์ชัน trigger 2 ตัว | หน้า Functions ยังไม่มีฟังก์ชันของแอป |
| Storage | ไม่พบ file bucket | ไม่พบ file bucket |

การไม่มีประวัติไม่ได้แปลว่าไม่เคยลง SQL ห้ามสั่ง replay ทั้งชุดหรือทำเครื่องหมายว่า applied จากชื่อไฟล์อย่างเดียว ตรวจชื่อโปรเจกต์และภูมิภาคทุกครั้งก่อนทำงานต่อ Staging ต่างภูมิภาค ให้ใช้ข้อมูลสมมติเท่านั้น ห้ามคัดลอกผู้ใช้ เอกสาร ข้อมูลยืนยันตัวตน หรือ secrets จากระบบเดิม

- [diff.md](diff.md) เทียบกับ [observed-public.txt](observed-public.txt) และ [observed-rpc.json](observed-rpc.json) จาก GET เอกสาร OpenAPI ของฐานเดิม เก็บเฉพาะโครงสร้าง ไม่มีแถวข้อมูล URL หรือคีย์ ตรงกับฐานเป้าหมายส่วน public ทั้งชื่อ ชนิดที่ API ระบุ สถานะ required และคำใบ้ PK 33 / FK ภายใน public 34 จุด จำนวน CHECK ในตารางรายงานมาจากไฟล์ต้นทาง
- Database Indexes ฐานเดิมพบชื่อ pkey ครบ 33 ตาราง และชื่อดัชนี unique อีก 13 รายการตามรายการด้านล่าง พบ idx_ledger_entries_account_id, idx_survey_responses_expired_reservations, uq_single_survey_response และ uq_survey_response_attempt ด้วย ยังสรุปกติกาการตอบซ้ำจากชื่อไม่ได้
- พบ trg_audit_logs_immutable และ trg_ledger_entries_immutable และฟังก์ชันคู่กัน REST เห็น RPC เดิม 5 ตัว ชื่อพารามิเตอร์ตรง ยังไม่ยืนยัน body, return type, overload, SECURITY DEFINER, search_path หรือสถานะเปิดใช้งาน trigger
- Dashboard ฐานเดิมแสดง RLS เปิดทั้ง 33 ตาราง เห็นชื่อ policy 50 รายการ รวม users_self_assign_safe_roles และ respondent_inserts_own_answers จึงต้องตรวจสิทธิ์กำหนดบทบาทและเขียนคำตอบโดยตรง รวมถึง owner_or_admin_* ก่อนเปิดเขียน แผนใหม่เว้นสอง policy นี้และเพิ่ม restrictive 4 รายการ รวม 52 ใน public และ 2 ใน vault การเปลี่ยนนี้ต้องทดสอบกับ onboarding ทั้งสองบทบาท
- ยังไม่ได้ยืนยัน identity_vault และ schema ภายในอื่นทั้งสองโครงการ รวมถึง defaults, precision, FK ไป auth.users, CHECK, เงื่อนไข partial index, grants และ USING/WITH CHECK จริง [catalog-review.sql](catalog-review.sql) เตรียมไว้ตรวจเพิ่มเมื่อได้สิทธิ์รัน SQL ในอนาคตเท่านั้น เก็บผลเป็นการภายใน ตรวจค่า default และเนื้อหาฟังก์ชันแยกก่อนอนุมัติ
- ไม่พบ ethics-docs ทั้งสองแห่ง แยกงาน Storage ออกจาก DDL ต่อไปให้เตรียม private bucket ใน Staging เท่านั้น ตรวจขนาด 10 MB, PDF/PNG/JPEG, path ผูกกับเจ้าของและโครงการ, สิทธิ์ข้ามบัญชีและ signed URL หมดอายุ ห้ามเปิด public หรือเขียน storage metadata โดยตรง

<details><summary>ชื่อดัชนี unique ที่เห็นนอกเหนือจาก pkey และดัชนี explicit</summary>

~~~
ai_review_decisions_ai_review_id_finding_id_decided_by_key
appeals_response_id_key
ledger_accounts_account_type_owner_type_owner_id_currency_key
ledger_transactions_idempotency_key_key
payment_transactions_idempotency_key_key
respondent_profiles_pseudonym_id_key
respondent_profiles_user_id_key
response_answers_response_id_question_id_key
survey_versions_survey_id_version_number_key
surveys_project_id_key
target_criteria_survey_version_id_key
user_roles_user_id_role_key
withdrawal_requests_idempotency_key_key
~~~
</details>

## ความต่างที่มีผลกับแอป

1. Phase 1 มี 6 ตาราง ซ้อนกับฐานเป้าหมาย 5 ตาราง ใช้ app_role ที่มี reviewer/finance_operator ต่างจาก text และ ethics_reviewer ใน foundation รวมถึง FK public.users กับ auth.users จึงไม่รวมสองสายด้วย CREATE IF NOT EXISTS ถ้าพบฐาน Phase 1 ล้วนให้หยุดและจัดทำ mapping รายฐานก่อน ห้ามแปลงบทบาทอัตโนมัติ
2. profile_attributes มีเฉพาะสายเก่า ยังมี upsert ใน src/features/profile/actions.ts สำหรับ RespondentProfileForm ให้ตรวจเส้นทางก่อนนำกลับมาใช้ ไม่เพิ่มตารางซ้ำกับข้อมูลโปรไฟล์ปัจจุบัน ไม่ลบข้อมูล legacy
3. ใช้ full_platform ขั้น 01–05 ร่วมกับ phase1_compat และส่วนเพิ่มคอลัมน์ของ unified_account ข้าม researcher_profiles ที่ถูกเลิกใช้และคำสั่ง DROP CASCADE รวมถึง seed ตัวอย่าง ไม่รันไฟล์ unified เดิมทับฐานใด
4. ยังไม่พบ sandbox_response (5), save_survey_draft (6), lock_sandbox_draft, configure_sandbox_survey, publish_sandbox_survey (7) ใน public ของฐานเดิม ห้ามเปิด flow เขียนเพียงเพราะตารางตรงกัน ต้องตรวจ sandbox_attempts, clean_trial, สิทธิ์ของ service_role และการปิดเส้นทางสำรองโควตาเก่าควบคู่กัน
5. CHECK ในไฟล์ยอมรับ self_declared/provider_kyc แต่มีเส้นทางแอปส่ง kyc เมื่อ verified และ identity_verifications.environment ใช้ local/sandbox/production ให้ตกลง mapping กับ development/staging/production ก่อนเปิด provider ห้ามยกสถานะ mock เป็น verified
6. guard_profile_age เฉพาะใน new.sql ป้องกันการแก้สถานะอายุที่ยืนยันแล้วจากผู้ใช้ทั่วไป ทดสอบแก้ฟิลด์อื่นของโปรไฟล์เดิมและกรณี upsert ด้วย ตรวจการเขียนผ่าน server และสิทธิ์จริงของ anon/authenticated แยกกัน

## เลือกแผนเดียว ไม่รันต่อกัน

| สถานการณ์ | ไฟล์ | ผลที่เสนอ |
|---|---|---|
| Staging ว่างตามภาพที่ตรวจ | [new.sql](new.sql) | สร้าง 33 ตาราง public และ 3 ใน identity_vault รวมชั้นทดลอง 5–7 ในธุรกรรมเดียว |
| ฐานเดิมตาม baseline | [existing.sql](existing.sql) | ไม่มีการย้ายข้อมูลที่จำเป็นจากหลักฐานนี้ เสนอเฉพาะดัชนีทางเลือก identity_verifications(user_id) และ audit_logs(actor_id,created_at desc) ตรวจแผน query และเวลาล็อกก่อน อาจข้ามทั้งไฟล์ได้ user_roles มี unique ที่ขึ้นต้นด้วย user_id อยู่แล้ว |
| ฐานทดสอบแยกที่จำลอง schema เดิมและใช้ข้อมูลสมมติ | [clone.sql](clone.sql) | เพิ่มชั้นทดลองบน baseline โดยคง policy เดิม ไม่รวมการปรับสิทธิ์โปรไฟล์ของ new.sql ตรวจ grants/policy เดิมก่อนและหลัง ห้ามใช้บน TobDee เดิม ไม่ใช่เครื่องมือคัดลอกฐาน |

ทุกแผนตรวจค่า tobdee.approved_plan ใน session และจบด้วย ROLLBACK ค่าเริ่มต้นจะหยุดตั้งแต่ guard ค่าใน session ยืนยันตัวโปรเจกต์ไม่ได้ ต้องตรวจปลายทางโดยอิสระก่อนเสมอ แผนเป็นแบบใช้ครั้งเดียว หากพบ object ชนกันให้หยุดตรวจ diff ใหม่ ไม่ bypass guard หรือเปลี่ยนเป็น COMMIT ในรอบนี้ ภายในฟังก์ชันมีคำสั่งเปลี่ยนข้อมูลเมื่อถูกเรียก รวมถึง execute_pdpa_erasure ห้ามเรียกระหว่างตรวจ

## ตรวจและย้อนกลับ

- ตรวจไฟล์จาก root ด้วย `node supabase/plans/7.3/prepare.mjs --check` แบบ offline ตัด --check ออกเฉพาะเมื่อต้องการสร้างไฟล์ที่ generator จัดการใหม่ การตรวจข้อความไม่ยืนยัน syntax หรือผลของ transaction
- หลังได้รับอนุญาต ให้ซ้อมในฐานแยกที่มี Supabase auth และ roles เทียบ catalog และ ACL ก่อนและหลัง ใช้ข้อมูลสมมติ ทดสอบ signup/login, สลับบทบาท, เข้าถึงข้ามเจ้าของ, ร่าง/เผยแพร่, อายุและ consent, retry พร้อมกันข้ามเวอร์ชัน, โควตา, การถอนและหมดอายุ, audit และ ledger ห้ามใช้บริการเงินจริง ทดสอบ rollback แล้วเทียบ schema และสิทธิ์ซ้ำ
- ก่อนเปลี่ยนฐานที่มีข้อมูล ต้องมี backup ที่ทดสอบกู้คืนแยกได้และบันทึก ACL/policy/trigger เดิม ปิดการเขียนระหว่างเปลี่ยน หากล้มเหลวใน transaction ให้ rollback และตรวจว่าไม่มีส่วนค้าง
- หลังมีการลงจริงในอนาคต หากผิดปกติให้ปิดการเขียนและย้อนรุ่นแอป [pause.sql](pause.sql) ใช้ระงับ EXECUTE ของ service_role สำหรับ 5 ฟังก์ชันทดลองใน Staging เท่านั้น ตรวจสิทธิ์สืบทอดด้วย ยังไม่ได้คืนสิทธิ์เดิมของ reserve_quota_slot หรือ policy/trigger อื่น ต้องเทียบกับ snapshot ก่อนคืนสิทธิ์เป็นรายจุด เก็บตารางและข้อมูลทั้งหมดไว้ ถ้าต้องกู้ให้กู้แยกแล้วเทียบข้อมูลใหม่ก่อนสลับกลับ
- [undo-indexes.sql](undo-indexes.sql) ใช้เฉพาะกรณีลงดัชนีทางเลือกครบคู่ ตรวจตารางและป้ายกำกับ แล้วถอนเฉพาะดัชนี non-unique ด้วย RESTRICT ไม่มีคำสั่งลบตารางหรือแถวข้อมูลในขั้นย้อนกลับ
