export function identityNote(record: { status: string; expires_at?: string | null } | null) {
  if (record?.expires_at && Date.parse(record.expires_at) <= Date.now()) {
    return 'รายการเดิมหมดอายุแล้ว กรุณาเริ่มยืนยันตัวตนใหม่';
  }
  switch (record?.status) {
    case 'manual_review':
    case 'pending': return 'รายการเดิมยังรอผล โปรดกลับมาตรวจสถานะภายหลัง';
    case 'failed':
    case 'rejected': return 'รายการเดิมไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
    case 'expired': return 'รายการเดิมหมดอายุแล้ว กรุณาเริ่มยืนยันตัวตนใหม่';
    case 'verified': return 'พบประวัติเดิมในระบบ แต่ใช้ยืนยันตัวตนรอบนี้ไม่ได้ กรุณาดำเนินการยืนยันใหม่';
    default: return 'ยังไม่มีรายการยืนยันตัวตน คุณดูรายละเอียดแบบสอบถามได้โดยไม่ต้องส่งเอกสาร';
  }
}
