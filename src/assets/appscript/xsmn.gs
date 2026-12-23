// Apps Script gắn với file Google Sheet XSMN (Tiện ích mở rộng > Apps Script).
// Mỗi ngày lấy kết quả XSMN từ xskt.com.vn (bổ sung ngày cũ thì dự phòng thêm minhngoc.net.vn), ghi vào tab tên đúng năm
// (vd "2027"); chưa có tab năm đó thì tự tạo (getSheet_). App tự tìm các tab năm: xem tìm_các_tab_năm trong src/composables/loto.ts.
// Cài đặt: dán vào Code.gs, chạy createTrigger 1 lần.
// File này chỉ để lưu mã nguồn: app không import, Vite không build. Sửa ở đây rồi dán lại vào Apps Script.

const CONFIG = {
  URL: 'https://xskt.com.vn/xsmn'
};

// ===================== VIẾT TẮT TÊN TỈNH =====================

// Bảng viết tắt (key: tên không dấu, chữ thường)
const ABBR = {
  'tp.hcm': 'HCM', 'tp hcm': 'HCM', 'tphcm': 'HCM', 'tp. hcm': 'HCM',
  'tp. ho chi minh': 'HCM', 'tp ho chi minh': 'HCM', 'ho chi minh': 'HCM',
  'dong thap': 'DT',   'ca mau': 'CM',      'ben tre': 'BT',
  'vung tau': 'VT',    'bac lieu': 'BL',    'dong nai': 'DN',
  'can tho': 'CT',     'soc trang': 'ST',   'tay ninh': 'TN',
  'an giang': 'AG',    'binh thuan': 'BTH', 'vinh long': 'VL',
  'binh duong': 'BD',  'tra vinh': 'TV',    'long an': 'LA',
  'binh phuoc': 'BP',  'hau giang': 'HG',   'tien giang': 'TG',
  'kien giang': 'KG',  'da lat': 'DL',      'lam dong': 'DL'
};

function abbr_(name) {
  const key = name
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')  // bỏ dấu
    .replace(/đ/gi, 'd')
    .toLowerCase().trim();
  if (ABBR[key]) return ABBR[key];
  // Không có trong bảng -> lấy chữ cái đầu mỗi từ (vd "Gia Lai" -> "GL")
  return key.split(/\s+/).map(w => w[0]).join('').toUpperCase();
}

// Chạy tất cả các sheet (tab có tên là năm): đổi TH -> HCM rồi dọn trùng
function fixAbbrAll() {
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(sheet => {
    if (!/^\d{4}$/.test(sheet.getName())) return;   // chỉ tab tên năm, bỏ qua tab khác
    const last = sheet.getLastRow();
    if (last < 1) return;
    const range = sheet.getRange(1, 1, last, 1);
    range.setValues(range.getValues().map(r => [r[0] === 'TH' ? 'HCM' : r[0]]));
    cleanSheet_(sheet);
    Logger.log('Đã sửa sheet ' + sheet.getName());
  });
}


// ===================== CẬP NHẬT HẰNG NGÀY =====================

function updateXSMN() {
  const res = UrlFetchApp.fetch(CONFIG.URL, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) return;

  const data = parseLatest_(res.getContentText());
  if (!data) return; // chưa quay xong hoặc trang đổi cấu trúc

  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('lastDate') === data.date) return; // đã ghi rồi

  const year = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy');
  writeRows_(data, year);
  props.setProperty('lastDate', data.date);
}

// Chạy 1 lần để tạo lịch tự động (17h mỗi ngày)
function createTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('updateXSMN')
    .timeBased()
    .everyDays(1)
    .atHour(17)
    .create();
}

// ===================== GHI SHEET =====================

// Lấy sheet theo tên = năm; chưa có thì tự tạo
function getSheet_(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const name = String(year || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'));
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

// Ghi 1 ngày vào sheet của năm; mặc định tự loại trùng + sắp xếp
function writeRows_(data, year, skipClean) {
  const sheet = getSheet_(year);

  const parts = data.date.split('/');
  const fullDate = ('0' + parts[0]).slice(-2) + '/' + ('0' + parts[1]).slice(-2) + '/' + year;

  // Mỗi dòng: Tỉnh (viết tắt) | Ngày | Kết quả (18 số cách nhau bằng dấu cách)
  const rows = data.provinces.map(p => [abbr_(p.name), fullDate, p.numbers.join(' ')]);

  const start = sheet.getLastRow() + 1;
  const range = sheet.getRange(start, 1, rows.length, 3);
  range.setNumberFormat('@');   // giữ nguyên số 0 đầu, không tự đổi ngày
  range.setValues(rows);

  if (!skipClean) cleanSheet_(sheet);
}

// Khoá sắp xếp: dd/mm/yyyy -> yyyymmdd
function dateKey_(v) {
  if (v instanceof Date) {
    return Number(Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyyMMdd'));
  }
  const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : 0;
}

// Loại trùng (Tỉnh + Ngày), sắp xếp ngày mới nhất lên trên
function cleanSheet_(sheet) {
  const last = sheet.getLastRow();
  if (last < 1) return;

  const values = sheet.getRange(1, 1, last, 3).getValues();
  const seen = {};
  const out = [];
  values.forEach(r => {
    if (!r[0] && !r[1]) return; // bỏ dòng trống
    const k = String(r[0]).trim() + '|' + dateKey_(r[1]);
    if (seen[k]) return;        // trùng -> giữ dòng đầu tiên
    seen[k] = true;
    out.push([
      String(r[0]).trim(),
      r[1] instanceof Date
        ? Utilities.formatDate(r[1], Session.getScriptTimeZone(), 'dd/MM/yyyy')
        : String(r[1]),
      String(r[2])
    ]);
  });

  out.sort((a, b) => dateKey_(b[1]) - dateKey_(a[1])); // mới nhất trước (sort ổn định)

  sheet.getRange(1, 1, last, 3).clearContent();
  const range = sheet.getRange(1, 1, out.length, 3);
  range.setNumberFormat('@');
  range.setValues(out);
}

// Dọn sheet của 1 năm (bỏ trống = năm hiện tại): chạy khi dữ liệu bị trùng / sai thứ tự
function cleanSheet(year) {
  cleanSheet_(getSheet_(year));
}

// ===================== BỔ SUNG DỮ LIỆU CŨ =====================

// Lấy kết quả 1 ngày: xskt trước, không được thì minhngoc
function fetchDay_(day, month, year) {
  const opts = { headers: { 'User-Agent': 'Mozilla/5.0' }, muteHttpExceptions: true };

  const r1 = UrlFetchApp.fetch(CONFIG.URL + '/ngay-' + day + '-' + month + '-' + year, opts);
  if (r1.getResponseCode() === 200) {
    const p = parseLatest_(r1.getContentText());
    if (p && p.date === day + '/' + month) return p;
  }

  const url = 'https://www.minhngoc.net.vn/ket-qua-xo-so/mien-nam/' + day + '-' + month + '-' + year + '.html';
  const r2 = UrlFetchApp.fetch(url, opts);
  if (r2.getResponseCode() === 200) {
    return parseMinhNgoc_(r2.getContentText(), day, month, year);
  }
  return null;
}

// Bổ sung 1 khoảng ngày bất kỳ, ví dụ: backfillRange_(2026, 11, 9, 2026, 11, 15)
// (khoảng ngắn thôi; cả năm thì dùng backfill2025 / backfillYear_)
function backfillRange_(y1, m1, d1, y2, m2, d2) {
  const start = new Date(y1, m1 - 1, d1);
  const end = new Date(y2, m2 - 1, d2);

  // Ghi từ ngày cũ đến mới -> ngày mới nhất nằm trên cùng
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const day = d.getDate(), month = d.getMonth() + 1, year = d.getFullYear();
    const data = fetchDay_(day, month, year);
    if (!data) {
      Logger.log(day + '/' + month + '/' + year + ': KHÔNG lấy được dữ liệu');
      continue;
    }
    writeRows_(data, year);
    Logger.log(day + '/' + month + '/' + year + ': đã ghi ' + data.provinces.length + ' tỉnh');
    Utilities.sleep(1000);
  }
}

// Bấm chạy 1 lần: chèn dữ liệu cả năm 2025 (tự chạy tiếp nếu chưa xong)
function backfill2025() {
  backfillYear_(2025);
}

function backfill2024() {
  backfillYear_(2024);
}

function cleanSheet2024() {
  cleanSheet(2024);
}

// Muốn năm khác: thêm hàm tương tự, ví dụ function backfill2024() { backfillYear_(2024); }
// (tên hàm phải đúng dạng 'backfill' + năm vì dùng để hẹn chạy tiếp)
function backfillYear_(year) {
  const START = Date.now();
  const MAX_MS = 4.5 * 60 * 1000;           // dừng trước giới hạn 6 phút

  // Xoá trigger tiếp tục của lần trước
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'backfill' + year) ScriptApp.deleteTrigger(t);
  });

  const sheet = getSheet_(year);

  // Các ngày đã có dữ liệu thì bỏ qua (chạy lại không bị trùng, không tốn lần tải trang)
  const have = {};
  if (sheet.getLastRow() > 0) {
    sheet.getRange(1, 2, sheet.getLastRow(), 1).getValues()
      .forEach(r => { have[dateKey_(r[0])] = true; });
  }

  const failed = [];

  // Luôn quét từ 01/01: ngày đã có thì bỏ qua, ngày từng bị lỗi sẽ được thử lại
  for (let n = 0; ; n++) {
    const d = new Date(year, 0, 1 + n);
    if (d.getFullYear() !== year) break;          // hết năm

    const day = d.getDate(), month = d.getMonth() + 1;
    if (have[year * 10000 + month * 100 + day]) continue;

    if (Date.now() - START > MAX_MS) {              // hết giờ -> hẹn chạy tiếp
      cleanSheet_(sheet);
      ScriptApp.newTrigger('backfill' + year).timeBased().after(60 * 1000).create();
      Logger.log('Tạm dừng ở ' + day + '/' + month + '/' + year + ', sẽ tự chạy tiếp sau 1 phút');
      return;
    }

    const data = fetchDay_(day, month, year);
    if (!data) {
      failed.push(day + '/' + month);
      Logger.log(day + '/' + month + '/' + year + ': KHÔNG lấy được dữ liệu');
      continue;
    }
    writeRows_(data, year, true);                   // chưa dọn, dọn 1 lần ở cuối
    Logger.log(day + '/' + month + '/' + year + ': đã ghi ' + data.provinces.length + ' tỉnh');
    Utilities.sleep(500);
  }

  cleanSheet_(sheet);                               // loại trùng + sắp xếp mới nhất lên trên
  Logger.log('XONG năm ' + year + '. Ngày thiếu: ' + (failed.length ? failed.join(', ') : 'không'));
}

// ===================== ĐỌC DỮ LIỆU TỪ WEB =====================

// Nguồn 1: xskt.com.vn
function parseLatest_(html) {
  const tables = html.split(/<table/i).slice(1);
  const t = tables.find(x => x.indexOf('G.8') > -1);
  if (!t) return null;

  const rows = t.split(/<\/table>/i)[0].split(/<\/tr>/i)
    .map(r => (r.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || []).map(cellText_))
    .filter(c => c.length > 1);
  if (rows.length < 10) return null;

  const dm = rows[0][0].match(/(\d{1,2})\/(\d{1,2})/);
  if (!dm) return null;
  const date = dm[1] + '/' + dm[2];

  // Thứ tự dòng trên web: G.8, G.7, G.6, G.5, G.4, G.3, G.2, G.1, ĐB
  const prizeRows = rows.slice(1, 10);
  const order = [8, 7, 6, 5, 4, 3, 2, 1, 0]; // ĐB -> G8

  const provinces = [];
  for (let c = 1; c < rows[0].length; c++) {
    const numbers = [];
    order.forEach(i => {
      const m = (prizeRows[i][c] || '').match(/\d+/g) || [];
      m.forEach(n => numbers.push(n));
    });
    if (numbers.length !== 18 || numbers[0].length !== 6) return null; // chưa đủ
    provinces.push({ name: rows[0][c], numbers: numbers });
  }
  return { date: date, provinces: provinces };
}

// Nguồn 2 (dự phòng): minhngoc.net.vn
function parseMinhNgoc_(html, day, month, year) {
  const box = html.split('class="box_kqxs"')[1];   // khối kết quả đầu tiên
  if (!box) return null;

  // Kiểm tra đúng ngày yêu cầu (tránh trang trả về ngày khác)
  const dm = box.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!dm || Number(dm[1]) !== day || Number(dm[2]) !== month || Number(dm[3]) !== year) return null;

  const tables = box.split('class="rightcl"').slice(1);   // mỗi bảng = 1 tỉnh
  if (!tables.length) return null;

  const classes = ['giaidb', 'giai1', 'giai2', 'giai3', 'giai4', 'giai5', 'giai6', 'giai7', 'giai8'];
  const provinces = [];

  for (const t of tables) {
    const nm = t.match(/class="tinh"[^]*?<\/td>/i);
    const name = nm ? cellText_(nm[0].replace(/^class="tinh"\s*>/i, '')) : '';

    const numbers = [];
    classes.forEach(c => {
      const m = t.match(new RegExp('class="' + c + '"[^]*?</td>', 'i'));
      if (m) {
        (m[0].match(/<div>\s*(\d+)\s*<\/div>/g) || [])
          .forEach(d => numbers.push(d.replace(/\D/g, '')));
      }
    });

    if (!name || numbers.length !== 18 || numbers[0].length !== 6) return null;
    provinces.push({ name: name, numbers: numbers });
  }
  return { date: day + '/' + month, provinces: provinces };
}

function cellText_(html) {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Bổ sung các ngày cụ thể còn thiếu: sửa danh sách rồi bấm chạy
function backfillMissing() {
  backfillList_([
    '02/12/2025',
    '06/12/2025',
    '07/12/2025',
    '08/12/2025',
    '09/12/2025'
  ]);
}

// Nhận danh sách ngày dạng 'dd/mm/yyyy' (ngày có thể thuộc nhiều năm khác nhau)
function backfillList_(list) {
  const failed = [];
  list.forEach(s => {
    const [day, month, year] = s.split('/').map(Number);
    const data = fetchDay_(day, month, year);
    if (!data) {
      failed.push(s);
      Logger.log(s + ': KHÔNG lấy được dữ liệu');
      return;
    }
    writeRows_(data, year);   // tự loại trùng + sắp xếp mới nhất lên trên
    Logger.log(s + ': đã ghi ' + data.provinces.length + ' tỉnh');
    Utilities.sleep(1000);
  });
  Logger.log('XONG. Ngày chưa lấy được: ' + (failed.length ? failed.join(', ') : 'không'));
}
