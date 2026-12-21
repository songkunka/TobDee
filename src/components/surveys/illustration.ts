export function illustration(title: string, category: string) {
  if (/กาแฟ|อาหาร|เครื่องดื่ม/.test(title)) return 'coffee';
  if (/เดินทาง|รถไฟ|ขนส่ง/.test(title)) return 'train';
  if (/ช้อป|ซื้อ|สินค้า/.test(title)) return 'shopping';
  if (/สีเขียว|สิ่งแวดล้อม|ธรรมชาติ/.test(title)) return 'nature';
  if (/เพลง|ดนตรี|เสียง/.test(title)) return 'music';
  if (/รายจ่าย|การเงิน/.test(title)) return 'finance';
  return category === 'consumer_behavior' || category === 'market_research' || /ตลาด|ผู้บริโภค/.test(category) ? 'shopping' : null;
}
