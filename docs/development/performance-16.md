# TobDee — ผลทดสอบการเปลี่ยนหน้าหลังเข้าสู่ระบบ

เปรียบเทียบ [baseline เดิม](before-16.json) จากจุดส่งต่องานก่อนแก้ Prompt 16 กับ [ผลรอบสุดท้าย](after-16.json) ในเครื่อง รวมชุดละ 72 การเปลี่ยนหน้า ฐานเปรียบเทียบคือไฟล์เดิมที่ผู้ใช้ระบุ ไม่ใช่การวัด commit 00fe58d ซ้ำ

## เวลาเป็นมิลลิวินาที ก่อน → หลัง

| ปลายทาง | Desktop cold | Desktop warm | Mobile cold | Mobile warm |
|---|---:|---:|---:|---:|
| /surveys | 623 → 373 | 543 → 462 | 564 → 359 | 544 → 345 |
| /profile | 458 → 461 | 461 → 462 | 527 → 444 | 444 → 445 |
| /kyc | 461 → 461 | 459 → 445 | 475 → 458 | 444 → 444 |
| /wallet | 554 → 445 | 775 → 445 | 542 → 443 | 527 → 428 |
| /history | 543 → 461 | 528 → 444 | 542 → 444 | 527 → 429 |
| /dashboard | 542 → 428 | 528 → 430 | 528 → 428 | 544 → 444 |

เริ่มจาก /dashboard คลิกเมนูตามลำดับในตาราง ค่ากลางจาก 3 ครั้งต่อช่อง Cold คือรอบแรกใน browser context ใหม่หลังเปิด Dashboard และรอ networkidle แล้ว Warm คือรอบที่สองใน context เดิม จึงอาจมีส่วนที่ prefetch ไว้แล้ว รวมถึง Dashboard ที่เคยเข้าตอนเริ่มรอบ

ใช้ Next production build บนเครื่อง Chrome headless ผ่าน Playwright เดสก์ท็อป 1440×900 และมือถือจำลอง 390×844 พร้อม touch ใช้ mock HTTP บน loopback หน่วง 80 ms ต่อคำขอและ 24 โครงการจำลอง ทั้งสองชุดไม่มีการจำกัดความเร็ว CPU เพิ่ม เริ่มนับเมื่อคลิกลิงก์ ไม่รวมการเปิดเมนูเพิ่มเติม จบเมื่อ URL ตรง ไม่มี aria-busy เห็นช่องค้นหาหรือ h1 และผ่านอีก 2 animation frames การค้นหาและเปิดฟอร์มตรวจแยกจากเวลาคลิก

## หลักฐานที่ใช้ปรับ

- จากลำดับคำขอ /surveys เดิมรอข้อมูลผู้ใช้และบทบาท แล้วรอโปรไฟล์ก่อนโหลดรายการ ตอนนี้โหลดโปรไฟล์และรายการพร้อมกันหลังตรวจผู้ใช้แล้ว ใช้เฉพาะเวอร์ชันที่เผยแพร่ และสร้างฟอร์มเมื่อเปิดรายละเอียดครั้งแรก เก็บฟอร์มไว้เมื่อยุบ
- ใช้ React cache ภายใน request เดียวเพื่อแชร์ผลตรวจ session และข้อมูลบัญชี ยังตรวจ middleware และ server และตรวจบทบาทในส่วนที่ต้องใช้ ไม่มี cache ข้าม session ของ KYC หรือยอดเงิน
- Dashboard ขอจำนวนทั้งหมดพร้อมประวัติล่าสุด ลดการอ่านซ้ำ ส่วน Wallet โหลดประวัติพร้อมการคำนวณยอด แสดงข้อผิดพลาดกรณี query ล้มเหลว
- ในรอบวิเคราะห์บน desktop ระหว่างเปิด Wallet มี prefetch ของ profile และ kyc ตามบริบท จึงปิด prefetch สำหรับลิงก์ร่วมที่เปลี่ยนตามต้นทาง จำนวนคำขอ RSC ระหว่างช่วงที่จับเวลาโดยรวม 84 → 72 และ HTTP ไป mock รวม 498 → 348 คำขอ ซึ่งรวมงานล่วงหน้าเฉพาะที่เกิดในช่วงวัด
- JavaScript transfer ตอนเข้า surveys รอบแรก 4662 → 2863 bytes โดยวัดก่อนเปิดฟอร์ม ตอนเริ่ม Dashboard 138292 → 138332 bytes ไม่พบ transfer จาก img ใน Dashboard จำลอง ช่วงเปลี่ยนหน้าพบ long task 0 → 0 ครั้ง ตอนเริ่ม Dashboard พบ 7 → 2 ครั้ง
- หลังปรับพบ loading 72/72 ครั้ง พบหน้าล้นแนวนอน 0/72 ครั้ง ทดสอบค้นหา เปิดฟอร์มด้วยคีย์บอร์ด ยุบและเปิดซ้ำ ย้อนกลับ รีเฟรช เปลี่ยนค่า KYC และยอดเงินระหว่างรอบ ข้อผิดพลาดของทั้งสี่หน้าหลัก และ redirect เมื่อไม่มี cookie

## ข้อจำกัดและวิธีทำซ้ำ

เทียบเฉพาะสภาพจำลองนี้ ค่าต่างเล็กน้อยอาจเป็นความผันผวนของเครื่อง ไม่ได้วัดบนมือถือจริง Netlify หรือ Supabase จริง ไม่ได้ตรวจ pixel diff หรือจับเวลา hydration และ React commits โดยตรง จำนวน DOM mutations ไม่ใช่จำนวน React renders และระยะเวลาถึงการเปิดฟอร์มครั้งแรกหลังแยก chunk ยังไม่ได้วัดแยก

ใช้ PowerShell ใหม่จาก root ของ repo พอร์ต 3116 และ 5416 ต้องว่าง ใช้เฉพาะค่าจำลองด้านล่าง ไม่ deploy build นี้ สคริปต์เปิด Next และ mock ให้อัตโนมัติ

~~~powershell
$env:NEXT_TELEMETRY_DISABLED='1'
$env:APP_ENV='development'
$env:NEXT_PUBLIC_APP_ENV='development'
$env:NEXT_PUBLIC_SITE_URL='http://127.0.0.1:3116'
$env:NEXT_PUBLIC_SUPABASE_URL='http://127.0.0.1:5416'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY='public-test-only'
$env:SUPABASE_SERVICE_ROLE_KEY='tester-only'
$env:ALLOW_SANDBOX_WRITES='true'
$env:AI_PROVIDER_MODE='mock'
$env:PAYMENT_PROVIDER_MODE='sandbox'
$env:IDENTITY_PROVIDER_MODE='mock'
$env:NOTIFICATION_PROVIDER_MODE='mock'
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
$env:NODE_ENV='production'
node scripts/benchmark-navigation.mjs after
~~~

การรันจะเขียนทับ after-16.json ใช้ label ใหม่เพื่อเก็บผลทดลองต่างหาก โดยการตรวจ error และ navigation เพิ่มเติมทำเฉพาะ label after
