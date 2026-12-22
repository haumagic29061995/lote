// Can Chi, nạp âm và số của ngày (theo ngày dương lịch)
export type Hành = 'Kim' | 'Mộc' | 'Thủy' | 'Hỏa' | 'Thổ'

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý']
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi']
// 30 nạp âm, mỗi nạp âm ứng với 2 ngày liền nhau trong vòng 60 Giáp Tý
const NẠP_ÂM: [string, Hành][] = [
  ['Hải Trung Kim', 'Kim'],
  ['Lư Trung Hỏa', 'Hỏa'],
  ['Đại Lâm Mộc', 'Mộc'],
  ['Lộ Bàng Thổ', 'Thổ'],
  ['Kiếm Phong Kim', 'Kim'],
  ['Sơn Đầu Hỏa', 'Hỏa'],
  ['Giản Hạ Thủy', 'Thủy'],
  ['Thành Đầu Thổ', 'Thổ'],
  ['Bạch Lạp Kim', 'Kim'],
  ['Dương Liễu Mộc', 'Mộc'],
  ['Tuyền Trung Thủy', 'Thủy'],
  ['Ốc Thượng Thổ', 'Thổ'],
  ['Tích Lịch Hỏa', 'Hỏa'],
  ['Tùng Bách Mộc', 'Mộc'],
  ['Trường Lưu Thủy', 'Thủy'],
  ['Sa Trung Kim', 'Kim'],
  ['Sơn Hạ Hỏa', 'Hỏa'],
  ['Bình Địa Mộc', 'Mộc'],
  ['Bích Thượng Thổ', 'Thổ'],
  ['Kim Bạch Kim', 'Kim'],
  ['Phúc Đăng Hỏa', 'Hỏa'],
  ['Thiên Hà Thủy', 'Thủy'],
  ['Đại Dịch Thổ', 'Thổ'],
  ['Thoa Xuyến Kim', 'Kim'],
  ['Tang Đố Mộc', 'Mộc'],
  ['Đại Khê Thủy', 'Thủy'],
  ['Sa Trung Thổ', 'Thổ'],
  ['Thiên Thượng Hỏa', 'Hỏa'],
  ['Thạch Lựu Mộc', 'Mộc'],
  ['Đại Hải Thủy', 'Thủy'],
]

// Số của từng hành theo Hà Đồ (Thổ: 5 và 0)
const SỐ_CỦA_HÀNH: Record<Hành, [number, number]> = {
  Thủy: [1, 6],
  Hỏa: [2, 7],
  Mộc: [3, 8],
  Kim: [4, 9],
  Thổ: [5, 0],
}
// Hành sinh ra hành này (tương sinh): Mộc → Hỏa → Thổ → Kim → Thủy → Mộc
const HÀNH_SINH_RA: Record<Hành, Hành> = {
  Thổ: 'Hỏa',
  Kim: 'Thổ',
  Thủy: 'Kim',
  Mộc: 'Thủy',
  Hỏa: 'Mộc',
}
// Thiên Can của từng chữ số theo Hà Đồ (0 = 10 = Kỷ): số lẻ (số trời) là Can Dương, số chẵn (số đất) là Can Âm
const CAN_CỦA_SỐ = ['Kỷ', 'Nhâm', 'Đinh', 'Giáp', 'Tân', 'Mậu', 'Quý', 'Bính', 'Ất', 'Canh']
export const can_của_số = (số: string) => [...số].map((c) => CAN_CỦA_SỐ[Number(c)]).join(' ')
// Hành riêng của Thiên Can (Giáp Ất Mộc, Bính Đinh Hỏa, Mậu Kỷ Thổ, Canh Tân Kim, Nhâm Quý Thủy)
const HÀNH_CỦA_CAN: Hành[] = [
  'Mộc',
  'Mộc',
  'Hỏa',
  'Hỏa',
  'Thổ',
  'Thổ',
  'Kim',
  'Kim',
  'Thủy',
  'Thủy',
]
// Hành riêng của Địa Chi, thứ tự Tý → Hợi
const HÀNH_CỦA_CHI: Hành[] = [
  'Thủy',
  'Thổ',
  'Mộc',
  'Mộc',
  'Thổ',
  'Hỏa',
  'Hỏa',
  'Thổ',
  'Kim',
  'Kim',
  'Thổ',
  'Thủy',
]
const ghép_cặp = ([a, b]: [number, number]) => [`${a}${b}`, `${b}${a}`]

// Âm lịch Việt Nam (thuật toán Hồ Ngọc Đức, múi giờ +7)
const MÚI_GIỜ = 7
const jdn_của_ngày = (thời_điểm: number) => Math.floor(thời_điểm / 86_400_000) + 2_440_588
const jdn_từ_ngày = (d: number, m: number, y: number) => jdn_của_ngày(Date.UTC(y, m - 1, d))
// Ngày (JDN) có trăng non thứ k tính từ trăng non 1/1/1900
const ngày_trăng_non = (k: number) => {
  const T = k / 1236.85
  const T2 = T * T
  const T3 = T2 * T
  const dr = Math.PI / 180
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr)
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M)
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr)
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr)
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr))
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M))
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr))
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M))
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2
  return Math.floor(Jd1 + C1 - deltat + 0.5 + MÚI_GIỜ / 24)
}
// Cung hoàng đạo (0–11, mỗi cung 30°) của mặt trời lúc 0 giờ ngày jdn
const cung_mặt_trời = (jdn: number) => {
  const T = (jdn - 2451545.5 - MÚI_GIỜ / 24) / 36525
  const T2 = T * T
  const dr = Math.PI / 180
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M)
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M)
  let L = (L0 + DL) * dr
  L -= Math.PI * 2 * Math.floor(L / (Math.PI * 2))
  return Math.floor((L / Math.PI) * 6)
}
// Ngày bắt đầu tháng 11 âm lịch (tháng có Đông chí) của năm dương y
const ngày_đầu_tháng_11 = (y: number) => {
  const off = jdn_từ_ngày(31, 12, y) - 2415021
  const k = Math.floor(off / 29.530588853)
  const nm = ngày_trăng_non(k)
  return cung_mặt_trời(nm) >= 9 ? ngày_trăng_non(k - 1) : nm
}
// Vị trí tháng nhuận (tháng không có trung khí) tính từ sau tháng 11
const vị_trí_tháng_nhuận = (a11: number) => {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5)
  let last = 0
  let i = 1
  let arc = cung_mặt_trời(ngày_trăng_non(k + i))
  do {
    last = arc
    i++
    arc = cung_mặt_trời(ngày_trăng_non(k + i))
  } while (arc !== last && i < 14)
  return i - 1
}
export const ngày_âm_lịch = (thời_điểm: number) => {
  const jdn = jdn_của_ngày(thời_điểm)
  const năm_dương = new Date(thời_điểm).getUTCFullYear()
  const k = Math.floor((jdn - 2415021.076998695) / 29.530588853)
  let đầu_tháng = ngày_trăng_non(k + 1)
  if (đầu_tháng > jdn) đầu_tháng = ngày_trăng_non(k)
  let a11 = ngày_đầu_tháng_11(năm_dương)
  let b11 = a11
  let năm: number
  if (a11 >= đầu_tháng) {
    năm = năm_dương
    a11 = ngày_đầu_tháng_11(năm_dương - 1)
  } else {
    năm = năm_dương + 1
    b11 = ngày_đầu_tháng_11(năm_dương + 1)
  }
  const ngày = jdn - đầu_tháng + 1
  const chênh = Math.floor((đầu_tháng - a11) / 29)
  let nhuận = false
  let tháng = chênh + 11
  if (b11 - a11 > 365) {
    const vị_trí_nhuận = vị_trí_tháng_nhuận(a11)
    if (chênh >= vị_trí_nhuận) {
      tháng = chênh + 10
      if (chênh === vị_trí_nhuận) nhuận = true
    }
  }
  if (tháng > 12) tháng -= 12
  if (tháng >= 11 && chênh < 4) năm -= 1
  // Can Chi của năm âm lịch (vd 2026: Bính Ngọ)
  const can_chi_năm = `${CAN[(năm + 6) % 10]} ${CHI[(năm + 8) % 12]}`
  return { ngày, tháng, năm, nhuận, can_chi_năm }
}

// thời_điểm: mili giây UTC lúc 0 giờ của ngày dương lịch
// Bộ số của 1 ngày theo 1 hành: 2 số tương sinh (hành sinh ra hành đó) + 2 số tương trợ (chính hành đó).
// Thiên Can ngày quyết định Âm/Dương khi chọn số chính và số phụ: Can Âm số cuối chẵn, Can Dương số cuối lẻ
const bộ_số_theo_hành = (tên: string, hành: Hành, can: number) => {
  const hành_sinh = HÀNH_SINH_RA[hành]
  const số_tương_sinh = ghép_cặp(SỐ_CỦA_HÀNH[hành_sinh])
  const số_tương_trợ = ghép_cặp(SỐ_CỦA_HÀNH[hành])
  const chọn_theo_can = (cặp: string[]) =>
    cặp.find((số) => Number(số[1]) % 2 === (can % 2 === 1 ? 0 : 1)) ?? cặp[0]
  return {
    tên,
    hành,
    hành_sinh,
    // tương sinh: số của hành sinh ra hành ngày (vd ngày Thổ ← Hỏa: 27, 72)
    số_tương_sinh,
    // tương trợ: số của chính hành ngày (vd ngày Thổ: 05, 50)
    số_tương_trợ,
    // số may mắn nhất: chọn trong cặp tương sinh ("Dương trước, Âm sau"). Vd Đinh Tỵ (Âm), Thổ ← Hỏa → 72
    số_may_mắn: chọn_theo_can(số_tương_sinh),
    // số phụ may mắn: cùng quy tắc, chọn trong cặp tương trợ
    số_phụ_may_mắn: chọn_theo_can(số_tương_trợ),
  }
}

export const thông_tin_ngày = (thời_điểm: number) => {
  const jdn = Math.floor(thời_điểm / 86_400_000) + 2_440_588
  const can = (jdn + 9) % 10
  const chi = (jdn + 1) % 12
  const vị_trí =
    Array.from({ length: 60 }, (_, i) => i).find((i) => i % 10 === can && i % 12 === chi) ?? 0
  const [nạp_âm, hành] = NẠP_ÂM[Math.floor(vị_trí / 2)]
  const hành_can = HÀNH_CỦA_CAN[can]
  const hành_chi = HÀNH_CỦA_CHI[chi]
  // 3 cách tính số: theo nạp âm (đổi 2 ngày một lần), theo hành Địa Chi (đổi mỗi ngày), theo hành Thiên Can (đổi 2 ngày một lần)
  const nạp_âm_số = bộ_số_theo_hành(`nạp âm ${nạp_âm}`, hành, can)
  const địa_chi_số = bộ_số_theo_hành(`hành địa chi ${CHI[chi]}`, hành_chi, can)
  const thiên_can_số = bộ_số_theo_hành(`hành thiên can ${CAN[can]}`, hành_can, can)
  return {
    // bộ số dùng để quyết định MUA: theo hành Địa Chi
    ...địa_chi_số,
    can_chi: `${CAN[can]} ${CHI[chi]}`,
    nạp_âm,
    hành,
    hành_can,
    hành_chi,
    các_cách: [nạp_âm_số, địa_chi_số, thiên_can_số],
  }
}

// ===== Bát Quái =====
// Hậu Thiên (Lạc Thư): số và hành của từng quẻ
const QUẺ_HẬU_THIÊN: Record<string, { số: number; hành: Hành }> = {
  Khảm: { số: 1, hành: 'Thủy' },
  Khôn: { số: 2, hành: 'Thổ' },
  Chấn: { số: 3, hành: 'Mộc' },
  Tốn: { số: 4, hành: 'Mộc' },
  Càn: { số: 6, hành: 'Kim' },
  Đoài: { số: 7, hành: 'Kim' },
  Cấn: { số: 8, hành: 'Thổ' },
  Ly: { số: 9, hành: 'Hỏa' },
}
// Quẻ theo Địa Chi (Hậu Thiên), thứ tự Tý → Hợi
const QUẺ_THEO_CHI = [
  'Khảm',
  'Cấn',
  'Cấn',
  'Chấn',
  'Tốn',
  'Tốn',
  'Ly',
  'Khôn',
  'Khôn',
  'Đoài',
  'Càn',
  'Càn',
]
// Quẻ theo Thiên Can (Nạp Giáp), thứ tự Giáp → Quý
const QUẺ_THEO_CAN = ['Càn', 'Khôn', 'Cấn', 'Đoài', 'Khảm', 'Ly', 'Chấn', 'Tốn', 'Càn', 'Khôn']
// Tiên Thiên dùng cho Mai Hoa Dịch Số: 1 Càn, 2 Đoài, 3 Ly, 4 Chấn, 5 Tốn, 6 Khảm, 7 Cấn, 8 Khôn
const QUẺ_TIÊN_THIÊN = ['Khôn', 'Càn', 'Đoài', 'Ly', 'Chấn', 'Tốn', 'Khảm', 'Cấn']
// giờ quay số XSMN khoảng 16h15 = giờ Thân (số 9 trong thứ tự Tý = 1)
const SỐ_GIỜ_QUAY_SỐ = 9
const quẻ_có_số = (tên: string) => ({ tên, ...QUẺ_HẬU_THIÊN[tên] })

const HÀNH_SINH: Record<Hành, Hành> = {
  Mộc: 'Hỏa',
  Hỏa: 'Thổ',
  Thổ: 'Kim',
  Kim: 'Thủy',
  Thủy: 'Mộc',
}
const HÀNH_KHẮC: Record<Hành, Hành> = {
  Mộc: 'Thổ',
  Thổ: 'Thủy',
  Thủy: 'Hỏa',
  Hỏa: 'Kim',
  Kim: 'Mộc',
}

// Luận Thể – Dụng: quẻ có hào động là Dụng, quẻ còn lại là Thể
export type CátHung = 'Đại cát' | 'Cát' | 'Hao' | 'Hung'
const luận_thể_dụng = (thể: Hành, dụng: Hành): CátHung => {
  if (HÀNH_SINH[dụng] === thể) return 'Đại cát'
  if (thể === dụng || HÀNH_KHẮC[thể] === dụng) return 'Cát'
  if (HÀNH_SINH[thể] === dụng) return 'Hao'
  return 'Hung'
}

// 3 cách tính quẻ của ngày. Mỗi cách trả tên quẻ, số Lạc Thư và hành của quẻ; số = số Lạc Thư (Mai Hoa: số quẻ thượng + hạ)
export const bát_quái_ngày = (thời_điểm: number) => {
  const jdn = jdn_của_ngày(thời_điểm)
  const can = (jdn + 9) % 10
  const chi = (jdn + 1) % 12
  const âm = ngày_âm_lịch(thời_điểm)
  const quẻ_chi = quẻ_có_số(QUẺ_THEO_CHI[chi])
  const quẻ_can = quẻ_có_số(QUẺ_THEO_CAN[can])
  // Mai Hoa Dịch Số theo ngày: thượng = (chi năm + tháng + ngày) % 8, hạ = (… + giờ) % 8, hào động = (… + giờ) % 6
  const chi_năm = ((âm.năm + 8) % 12) + 1
  const tổng = chi_năm + âm.tháng + âm.ngày
  const thượng = quẻ_có_số(QUẺ_TIÊN_THIÊN[tổng % 8])
  const hạ = quẻ_có_số(QUẺ_TIÊN_THIÊN[(tổng + SỐ_GIỜ_QUAY_SỐ) % 8])
  const hào_động = (tổng + SỐ_GIỜ_QUAY_SỐ) % 6 || 6
  const dụng = hào_động <= 3 ? hạ : thượng
  const thể = hào_động <= 3 ? thượng : hạ
  return {
    theo_chi: { quẻ: quẻ_chi, số: String(quẻ_chi.số) },
    theo_can: { quẻ: quẻ_can, số: String(quẻ_can.số) },
    mai_hoa: {
      thượng,
      hạ,
      hào_động,
      số: `${thượng.số}${hạ.số}`,
      thể,
      dụng,
      cát_hung: luận_thể_dụng(thể.hành, dụng.hành),
    },
  }
}

// ===== 12 trực =====
export const TÊN_12_TRỰC = [
  'Kiến',
  'Trừ',
  'Mãn',
  'Bình',
  'Định',
  'Chấp',
  'Phá',
  'Nguy',
  'Thành',
  'Thu',
  'Khai',
  'Bế',
] as const
// Kinh độ mặt trời (độ) lúc 23:59 giờ Việt Nam (UTC+7) của ngày dương lịch (công thức Meeus, đủ chính xác để biết ngày đổi tiết)
const kinh_độ_mặt_trời_cuối_ngày = (thời_điểm: number) => {
  const jd = thời_điểm / 86_400_000 + 2_440_587.5 + 17 / 24
  const t = (jd - 2_451_545) / 36_525
  const rad = Math.PI / 180
  const l0 = 280.46646 + 36_000.76983 * t
  const m = (357.52911 + 35_999.05029 * t) * rad
  const c =
    (1.914602 - 0.004817 * t) * Math.sin(m) +
    0.019993 * Math.sin(2 * m) +
    0.000289 * Math.sin(3 * m)
  const lệch = 0.00569 + 0.00478 * Math.sin((125.04 - 1934.136 * t) * rad)
  return (((l0 + c - lệch) % 360) + 360) % 360
}
// Trực của ngày = (chi ngày − chi tháng tiết khí) mod 12. Tháng tiết khí đổi vào các tiết (Lập xuân 315° → tháng Dần, ...).
// Ngày đổi tiết đã tính vào tháng mới nên trực lặp lại trực của ngày trước.
export const trực_ngày = (thời_điểm: number) => {
  const chi_ngày = (jdn_của_ngày(thời_điểm) + 1) % 12
  const tháng = Math.floor(((kinh_độ_mặt_trời_cuối_ngày(thời_điểm) - 315 + 360) % 360) / 30)
  const chi_tháng = (2 + tháng) % 12
  return TÊN_12_TRỰC[(chi_ngày - chi_tháng + 12) % 12]
}

// ===== Thần số học (Pythagoras) =====
export const Ý_NGHĨA_THẦN_SỐ: Record<number, string> = {
  1: 'độc lập, khởi đầu',
  2: 'hợp tác, cân bằng',
  3: 'sáng tạo, giao tiếp',
  4: 'ổn định, kỷ luật',
  5: 'tự do, thay đổi',
  6: 'yêu thương, trách nhiệm',
  7: 'chiêm nghiệm, tri thức',
  8: 'quyền lực, tài chính',
  9: 'cho đi, hoàn thành',
  11: 'trực giác, cảm hứng',
  22: 'kiến tạo lớn',
  33: 'chữa lành, phụng sự',
}
// Con số của ngày: cộng mọi chữ số của ngày/tháng/năm dương lịch, rút gọn tới khi còn 1 chữ số;
// gặp số bậc thầy 11, 22, 33 thì dừng. Vd 22/12/2026: 2+2+1+2+2+0+2+6 = 17 → 8
export const thần_số_ngày = (thời_điểm: number) => {
  const d = new Date(thời_điểm)
  const cộng_chữ_số = (chuỗi: string) => [...chuỗi].reduce((t, chữ_số) => t + Number(chữ_số), 0)
  const các_chữ_số = `${d.getUTCDate()}${d.getUTCMonth() + 1}${d.getUTCFullYear()}`
  let số = cộng_chữ_số(các_chữ_số)
  let phép_tính = `${[...các_chữ_số].join(' + ')} = ${số}`
  while (số > 9 && ![11, 22, 33].includes(số)) {
    số = cộng_chữ_số(String(số))
    phép_tính += ` → ${số}`
  }
  return { số, phép_tính, ý_nghĩa: Ý_NGHĨA_THẦN_SỐ[số] }
}
