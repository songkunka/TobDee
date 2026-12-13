-- supabase/seed/demo_seed.sql
-- IMPORTANT: รันเฉพาะใน Environment local หรือ sandbox เท่านั้น ห้ามรันบน production เด็ดขาด
-- หมายเหตุ: ตาราง public.users อ้างอิง auth.users(id) ดังนั้นใน local/sandbox
-- ควรสร้างบัญชีผ่าน Supabase Auth (หรือ seed ใน auth.users บน Local Supabase) ก่อน แล้วค่อยผูก flag is_demo_account = true

-- ตัวอย่างการทำเครื่องหมายบัญชีทดสอบเมื่อมี user อยู่แล้วใน local/sandbox:
-- UPDATE public.users SET is_demo_account = TRUE WHERE id = '<LOCAL_DEMO_USER_UUID>';
-- INSERT INTO public.user_roles (user_id, role) VALUES ('<LOCAL_DEMO_USER_UUID>', 'respondent') ON CONFLICT DO NOTHING;
-- INSERT INTO public.user_roles (user_id, role) VALUES ('<LOCAL_DEMO_USER_UUID>', 'researcher') ON CONFLICT DO NOTHING;

-- ป้องกันการรันผิดพลาด: บันทึก audit event เมื่อมีตาราง audit_logs
INSERT INTO public.audit_logs (actor_id, action, resource_type, resource_id, outcome, metadata_json)
VALUES (
  NULL,
  'seed.notice',
  'system',
  'demo_seed',
  'success',
  '{"environment_policy":"local_or_sandbox_only","note":"No fake user balances or production credentials seeded."}'::jsonb
);
