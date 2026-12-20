export function identityNote(record: { status: string; expires_at?: string | null } | null) {
  if (record?.expires_at && Date.parse(record.expires_at) <= Date.now()) {
    return 'รายการเดิมหมดอายุแล้ว ต้องเริ่มใหม่เมื่อเปิดบริการ';
  }
  switch (record?.status) {
    case 'manual_review':
    case 'pending': return 'รายการเดิมยังรอผล โปรดกลับมาตรวจสถานะภายหลัง';
    case 'failed':
    case 'rejected': return 'รายการเดิมไม่สำเร็จ ลองใหม่เมื่อเปิดบริการ ห้ามส่งข้อมูลบัตรให้ผู้อื่น';
    case 'expired': return 'รายการเดิมหมดอายุแล้ว ต้องเริ่มใหม่เมื่อเปิดบริการ';
    case 'verified': return 'มีผลเดิมในระบบ แต่รุ่นทดลองนี้ใช้เป็นหลักฐานยืนยันตัวตนจริงไม่ได้';
    default: return 'ยังไม่มีผลยืนยันที่ใช้ได้ คุณดูรายละเอียดแบบสอบถามได้โดยไม่ต้องส่งเอกสาร';
  }
}
