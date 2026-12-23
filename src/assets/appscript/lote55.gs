// Apps Script gắn với file Google Sheet 6/55 (Tiện ích mở rộng > Apps Script).
// Lấy kết quả Power 6/55 mới từ xosodaiphat.com, chèn lên đầu tab lote55 (sheet chỉ có 1 tab này,
// app đọc qua LINK_CSV_LOTE_55 trong src/constants/lote.ts). Cài đặt: dán vào Code.gs, chạy createDailyTrigger 1 lần.
// File này chỉ để lưu mã nguồn: app không import, Vite không build. Sửa ở đây rồi dán lại vào Apps Script.

// ================== CẤU HÌNH ==================
const SHEET_NAME = 'lote55';   // đổi thành tên sheet của bạn
const SOURCE_URL = 'https://xosodaiphat.com/xs-power-xo-so-power-655.html';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

// ================== HÀM CHÍNH ==================
function updateKQ655() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Không tìm thấy sheet "' + SHEET_NAME + '". Hãy sửa SHEET_NAME.');

  const res = UrlFetchApp.fetch(SOURCE_URL, {
    muteHttpExceptions: true,
    headers: { 'User-Agent': UA, 'Accept-Language': 'vi-VN,vi;q=0.9' }
  });
  const html = res.getContentText();
  const draws = parseDraws_(html);   // mới nhất -> cũ nhất

  if (!draws.length) {
    throw new Error('Không đọc được kết quả. HTTP ' + res.getResponseCode() +
      ' | độ dài ' + html.length + ' | ' + html.replace(/\s+/g, ' ').substring(0, 400));
  }

  // Mã kỳ mới nhất đang có trong sheet (ô B1)
  const lastId = parseInt(String(sheet.getRange('B1').getValue()).replace(/\D/g, ''), 10) || 0;
  const newDraws = draws.filter(d => parseInt(d.id, 10) > lastId);
  if (!newDraws.length) { Logger.log('Chưa có kỳ mới.'); return; }

  // Mỗi kỳ 2 hàng: [ngày, mã kỳ] và [6 số + " |" + số phụ]
  const rows = [];
  newDraws.forEach(d => {
    rows.push([d.date, d.id]);
    rows.push([d.nums.slice(0, 6).join('') + ' |' + d.nums[6], '']);
  });

  sheet.insertRowsBefore(1, rows.length);
  const range = sheet.getRange(1, 1, rows.length, 2);
  range.setNumberFormat('@');   // giữ dạng text: giữ số 0 đầu, không bị đổi thành ngày
  range.setValues(rows);
  Logger.log('Đã thêm ' + newDraws.length + ' kỳ mới.');
}

// ================== PHÂN TÍCH TRANG ==================
// Mẫu trên trang: "Kỳ 1415: Thứ Bảy, 24-10-2026" rồi 7 số liên tiếp (6 số + số phụ)
function parseDraws_(html) {
  const text = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');

  const re = /Kỳ\s*(\d{3,5})\s*:\s*[^,]{2,20},\s*(\d{2})-(\d{2})-(\d{4})((?:\s+\d{2}){7})(?!\d)/g;
  const result = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    const nums = m[5].match(/\d{2}/g);
    if (nums && nums.length === 7) {
      result.push({
        id: ('00000' + m[1]).slice(-5),          // 1415 -> 01415
        date: m[2] + '/' + m[3] + '/' + m[4],    // 24-10-2026 -> 24/10/2026
        nums: nums
      });
    }
  }
  return result;
}

// ================== LỊCH CHẠY TỰ ĐỘNG ==================
// Chạy hàm này 1 lần. Power 6/55 quay tối thứ 3, 5, 7 -> chạy lúc 20h, 21h, 23h cùng ngày (giờ Việt Nam)
function createDailyTrigger() {
  // Xóa trigger cũ
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'updateKQ655')
    .forEach(t => ScriptApp.deleteTrigger(t));

  const days = [
    ScriptApp.WeekDay.TUESDAY,   // Thứ 3
    ScriptApp.WeekDay.THURSDAY,  // Thứ 5
    ScriptApp.WeekDay.SATURDAY   // Thứ 7
  ];
  const hours = [20, 21, 23];

  days.forEach(day => {
    hours.forEach(hour => {
      ScriptApp.newTrigger('updateKQ655')
        .timeBased()
        .onWeekDay(day)
        .atHour(hour)
        .nearMinute(5)
        .inTimezone('Asia/Ho_Chi_Minh')
        .create();
    });
  });
}
