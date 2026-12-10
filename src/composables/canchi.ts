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
// Thiên Can của từng chữ số theo Hà Đồ (0 = 10 = Kỷ)
const CAN_CỦA_SỐ = ['Kỷ', 'Nhâm', 'Bính', 'Giáp', 'Canh', 'Mậu', 'Quý', 'Đinh', 'Ất', 'Tân']
export const can_của_số = (số: string) => [...số].map((c) => CAN_CỦA_SỐ[Number(c)]).join(' ')
const ghép_cặp = ([a, b]: [number, number]) => [`${a}${b}`, `${b}${a}`]

// thời_điểm: mili giây UTC lúc 0 giờ của ngày dương lịch
export const thông_tin_ngày = (thời_điểm: number) => {
  const jdn = Math.floor(thời_điểm / 86_400_000) + 2_440_588
  const can = (jdn + 9) % 10
  const chi = (jdn + 1) % 12
  const vị_trí =
    Array.from({ length: 60 }, (_, i) => i).find((i) => i % 10 === can && i % 12 === chi) ?? 0
  const [nạp_âm, hành] = NẠP_ÂM[Math.floor(vị_trí / 2)]
  const hành_sinh = HÀNH_SINH_RA[hành]
  const số_tương_sinh = ghép_cặp(SỐ_CỦA_HÀNH[hành_sinh])
  const số_tương_trợ = ghép_cặp(SỐ_CỦA_HÀNH[hành])
  // cùng quy tắc Âm/Dương của Thiên Can: Can Âm số cuối chẵn, Can Dương số cuối lẻ
  const chọn_theo_can = (cặp: string[]) =>
    cặp.find((số) => Number(số[1]) % 2 === (can % 2 === 1 ? 0 : 1)) ?? cặp[0]
  return {
    can_chi: `${CAN[can]} ${CHI[chi]}`,
    nạp_âm,
    hành,
    hành_sinh,
    // số may mắn nhất: trong cặp tương sinh, "Dương trước, Âm sau" - chữ số hàng chục là Dương (lẻ), hàng đơn vị
    // hợp Âm/Dương của Thiên Can ngày (Can Âm: số cuối chẵn, Can Dương: số cuối lẻ). Vd Đinh Tỵ (Âm), Thổ ← Hỏa → 72
    số_may_mắn: chọn_theo_can(số_tương_sinh),
    // số phụ may mắn: cùng quy tắc, chọn trong cặp tương trợ
    số_phụ_may_mắn: chọn_theo_can(số_tương_trợ),
    // tương sinh: số của hành sinh ra hành ngày (vd ngày Thổ ← Hỏa: 27, 72)
    số_tương_sinh,
    // tương trợ: số của chính hành ngày (vd ngày Thổ: 05, 50)
    số_tương_trợ,
  }
}
