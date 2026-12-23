// Nguồn dữ liệu kết quả xổ số: Google Sheet xuất bản dạng CSV (Publish to web, tự xuất bản lại khi sửa sheet).
// Không có dữ liệu dự phòng: nếu không tải được thì app báo lỗi và cho tải lại.
// Tab lote45 (tab duy nhất của sheet) do Apps Script src/assets/appscript/lote45.gs cập nhật.
export const LINK_CSV_LOTE_45 =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTuQHHFRzAmMC_tHRnu8cCrr1k2eofH6e3cyk2_YqFfNmREGfR6cSyuIQJnr7OulqrBHF9wMueqpCsY/pub?gid=1819524273&single=true&output=csv'

// Tab lote55 (tab duy nhất của sheet) do Apps Script src/assets/appscript/lote55.gs cập nhật.
export const LINK_CSV_LOTE_55 =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQvXzBIgByEQchrAuLnQJsBrzcm1V64WMbQvDURph3nk7eMz13T26APw3jo466Ijt4m9Gg4q6zgT3bx/pub?gid=974883964&single=true&output=csv'

// Kết quả XSMN (Tỉnh | Ngày | 18 số) do Apps Script ghi vào Google Sheet, mỗi năm 1 tab tên đúng năm (vd "2028").
// Script lưu ở src/assets/appscript/xsmn.gs, tự tạo tab năm khi ghi kết quả đầu tiên của năm đó.
// Đã Publish to web "Entire document" nên tab mới tự được xuất bản, không cần xuất bản lại.
// App tự tìm các tab năm (xem tìm_các_tab_năm): năm mới chỉ cần tạo tab, không phải sửa gì ở đây.
const LINK_XUẤT_BẢN_XSMN =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSKJmxPPwbuVU8u8sGZp-Q7Mt5LX5yprCZIaT8LGom1NyuWIm5j2NjOnr6KZbj-9nRQKAPcDFkTeR8a'
// Trang xuất bản của cả sheet, có ghi tên và gid của mọi tab
export const LINK_DANH_SÁCH_TAB_XSMN = `${LINK_XUẤT_BẢN_XSMN}/pubhtml`
// Luôn phải có gid: link không có gid chỉ trả về tab đầu tiên trong sheet
export const link_xsmn = (gid: string) =>
  `${LINK_XUẤT_BẢN_XSMN}/pub?gid=${gid}&single=true&output=csv`

// Tên đầy đủ của các đài XSMN theo mã trong sheet.
// Lưu ý: sheet có lúc ghi Bình Thuận (thứ 5) là "BT", trùng mã Bến Tre (thứ 3); lúc tải dữ liệu đã đổi "BT" thứ 5 thành "BTH".
export const TÊN_ĐÀI_XSMN: Record<string, string> = {
  HCM: 'TP. Hồ Chí Minh',
  DT: 'Đồng Tháp',
  CM: 'Cà Mau',
  BT: 'Bến Tre',
  VT: 'Vũng Tàu',
  BL: 'Bạc Liêu',
  DN: 'Đồng Nai',
  CT: 'Cần Thơ',
  ST: 'Sóc Trăng',
  TN: 'Tây Ninh',
  AG: 'An Giang',
  BTH: 'Bình Thuận',
  VL: 'Vĩnh Long',
  BD: 'Bình Dương',
  TV: 'Trà Vinh',
  LA: 'Long An',
  BP: 'Bình Phước',
  HG: 'Hậu Giang',
  TG: 'Tiền Giang',
  KG: 'Kiên Giang',
  DL: 'Đà Lạt',
}

// Đài chính của mỗi thứ (theo getUTCDay: 0 = chủ nhật): đài đứng đầu trong lịch quay XSMN.
export const ĐÀI_CHÍNH_THEO_THỨ: Record<number, string> = {
  0: 'TG',
  1: 'HCM',
  2: 'BT',
  3: 'DN',
  4: 'TN',
  5: 'VL',
  6: 'HCM',
}

// Ngày xuất hành theo lịch Khổng Minh, tính theo ngày âm và nhóm tháng âm.
// Mỗi nhóm là 1 vòng tên lặp lại theo ngày âm (ngày 1 là tên đầu tiên); tốt = true là ngày tốt theo nguồn.
// Nguồn: thuexeoto-dulich.com (lịch xuất hành của cụ Khổng Minh). Ngày 30 của nhóm 2 và 3 rơi vào tên cuối của vòng.
const NGÀY_XUẤT_HÀNH_THEO_NHÓM_THÁNG: { tên: string; tốt: boolean }[][] = [
  // tháng 1, 4, 7, 10
  [
    { tên: 'Đường Phong', tốt: true },
    { tên: 'Kim Thổ', tốt: false },
    { tên: 'Kim Dương', tốt: true },
    { tên: 'Thuần Dương', tốt: true },
    { tên: 'Đạo Tặc', tốt: false },
    { tên: 'Hảo Thương', tốt: true },
  ],
  // tháng 2, 5, 8, 11
  [
    { tên: 'Thiên Đạo', tốt: false },
    { tên: 'Thiên Môn', tốt: true },
    { tên: 'Thiên Đường', tốt: true },
    { tên: 'Thiên Tài', tốt: true },
    { tên: 'Thiên Tặc', tốt: false },
    { tên: 'Thiên Dương', tốt: true },
    { tên: 'Thiên Hầu', tốt: false },
    { tên: 'Thiên Thương', tốt: true },
  ],
  // tháng 3, 6, 9, 12
  [
    { tên: 'Chu Tước', tốt: false },
    { tên: 'Bạch Hổ Đầu', tốt: true },
    { tên: 'Bạch Hổ Kiếp', tốt: true },
    { tên: 'Bạch Hổ Túc', tốt: false },
    { tên: 'Huyền Vũ', tốt: false },
    { tên: 'Thanh Long Đâu', tốt: true },
    { tên: 'Thanh Long Kiếp', tốt: true },
    { tên: 'Thanh Long Túc', tốt: false },
  ],
]
export const ngày_xuất_hành = (ngày_âm: number, tháng_âm: number) => {
  const vòng = NGÀY_XUẤT_HÀNH_THEO_NHÓM_THÁNG[(tháng_âm - 1) % 3]
  return vòng[ngày_âm === 30 && vòng.length === 8 ? 7 : (ngày_âm - 1) % vòng.length]
}
