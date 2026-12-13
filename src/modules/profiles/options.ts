import type { ChipOption } from "@/components/profile-ui/ChipSelect";

export const GENDER_OPTIONS: readonly ChipOption[] = [
  { value: "female", label: "หญิง" },
  { value: "male", label: "ชาย" },
  { value: "non_binary", label: "นอนไบนารี / เพศทางเลือก" },
  { value: "prefer_not_to_say", label: "ไม่ระบุ" },
];

export const REGION_OPTIONS: readonly ChipOption[] = [
  { value: "bangkok_metro", label: "กรุงเทพฯ และปริมณฑล" },
  { value: "central", label: "ภาคกลาง" },
  { value: "north", label: "ภาคเหนือ" },
  { value: "northeast", label: "ภาคตะวันออกเฉียงเหนือ (อีสาน)" },
  { value: "east", label: "ภาคตะวันออก" },
  { value: "west", label: "ภาคตะวันตก" },
  { value: "south", label: "ภาคใต้" },
];

export const PROVINCE_OPTIONS: readonly ChipOption[] = [
  { value: "bangkok", label: "กรุงเทพมหานคร" },
  { value: "nonthaburi", label: "นนทบุรี" },
  { value: "pathum_thani", label: "ปทุมธานี" },
  { value: "samut_prakan", label: "สมุทรปราการ" },
  { value: "chiang_mai", label: "เชียงใหม่" },
  { value: "chiang_rai", label: "เชียงราย" },
  { value: "khon_kaen", label: "ขอนแก่น" },
  { value: "nakhon_ratchasima", label: "นครราชสีมา" },
  { value: "udon_thani", label: "อุดรธานี" },
  { value: "ubon_ratchathani", label: "อุบลราชธานี" },
  { value: "chonburi", label: "ชลบุรี" },
  { value: "rayong", label: "ระยอง" },
  { value: "nakhon_pathom", label: "นครปฐม" },
  { value: "ayutthaya", label: "พระนครศรีอยุธยา" },
  { value: "phitsanulok", label: "พิษณุโลก" },
  { value: "phuket", label: "ภูเก็ต" },
  { value: "songkhla", label: "สงขลา" },
  { value: "surat_thani", label: "สุราษฎร์ธานี" },
  { value: "other", label: "จังหวัดอื่น ๆ" },
];

export const EDUCATION_OPTIONS: readonly ChipOption[] = [
  { value: "high_school", label: "มัธยมปลาย / ปวช." },
  { value: "vocational", label: "ปวส. / อนุปริญญา" },
  { value: "bachelor", label: "ปริญญาตรี" },
  { value: "master", label: "ปริญญาโท" },
  { value: "doctorate", label: "ปริญญาเอก" },
  { value: "prefer_not_to_say", label: "ไม่ระบุ" },
];

export const OCCUPATION_OPTIONS: readonly ChipOption[] = [
  { value: "student", label: "นักศึกษา / นักเรียน (18+)" },
  { value: "employee", label: "พนักงานบริษัท / เอกชน" },
  { value: "government", label: "ข้าราชการ / รัฐวิสาหกิจ" },
  { value: "freelancer", label: "ฟรีแลนซ์" },
  { value: "business_owner", label: "เจ้าของธุรกิจ" },
  { value: "self_employed", label: "ค้าขาย / อาชีพอิสระ" },
  { value: "homemaker", label: "พ่อบ้าน / แม่บ้าน" },
  { value: "unemployed", label: "ว่างงาน / กำลังหางาน" },
  { value: "other", label: "อื่น ๆ" },
];

export const INCOME_RANGE_OPTIONS: readonly ChipOption[] = [
  { value: "under_10000", label: "ต่ำกว่า 10,000 บาท/เดือน" },
  { value: "10000_20000", label: "10,000 – 20,000 บาท/เดือน" },
  { value: "20001_35000", label: "20,001 – 35,000 บาท/เดือน" },
  { value: "35001_50000", label: "35,001 – 50,000 บาท/เดือน" },
  { value: "50001_100000", label: "50,001 – 100,000 บาท/เดือน" },
  { value: "over_100000", label: "มากกว่า 100,000 บาท/เดือน" },
  { value: "prefer_not_to_say", label: "ไม่ระบุ" },
];

export const INTEREST_OPTIONS: readonly ChipOption[] = [
  { value: "shopping", label: "ช้อปปิ้งออนไลน์" },
  { value: "food", label: "อาหารและเครื่องดื่ม" },
  { value: "beauty", label: "ความงามและสกินแคร์" },
  { value: "technology", label: "เทคโนโลยีและแกดเจ็ต" },
  { value: "travel", label: "ท่องเที่ยว" },
  { value: "education", label: "การศึกษาและคอร์สเรียน" },
  { value: "entertainment", label: "บันเทิง / สตรีมมิง" },
  { value: "finance", label: "การเงินและการลงทุน" },
  { value: "lifestyle", label: "ไลฟ์สไตล์และบ้าน" },
  { value: "sports", label: "กีฬาและการออกกำลังกาย" },
  { value: "automotive", label: "ยานยนต์ / EV" },
  { value: "gaming", label: "เกมและอีสปอร์ต" },
  { value: "pets", label: "สัตว์เลี้ยง" },
  { value: "sustainability", label: "สิ่งแวดล้อม / ความยั่งยืน" },
];

export const RESEARCHER_TYPE_OPTIONS: readonly ChipOption[] = [
  { value: "student", label: "นักศึกษา" },
  { value: "lecturer", label: "อาจารย์" },
  { value: "academic_researcher", label: "นักวิจัยวิชาการ" },
  { value: "business", label: "เจ้าของธุรกิจ / SME" },
  { value: "marketing_team", label: "ทีมการตลาด" },
  { value: "other", label: "อื่น ๆ" },
];

export const RESEARCH_CATEGORY_OPTIONS: readonly ChipOption[] = [
  { value: "general_low_risk", label: "แบบสอบถามทั่วไปความเสี่ยงต่ำ" },
  { value: "academic_research", label: "งานวิจัยทางวิชาการ (ต้องแนบเอกสารตามนโยบาย)" },
  { value: "consumer_behavior", label: "วิจัยพฤติกรรมผู้บริโภค" },
  { value: "market_research", label: "วิจัยตลาด" },
  { value: "customer_satisfaction", label: "สำรวจความพึงพอใจลูกค้า" },
];
