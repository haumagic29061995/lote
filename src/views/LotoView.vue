<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { LINK_CSV_XSMN_THEO_NĂM, TÊN_ĐÀI_XSMN } from '@/constants/lote'
import { tách_csv } from '@/composables/loto'
import { bát_quái_ngày, can_của_số, ngày_âm_lịch, thông_tin_ngày } from '@/composables/canchi'

// Dữ liệu CSV: Tỉnh | Ngày (DD/MM/YYYY) | Kết quả (18 số cách nhau bằng dấu cách)
const tất_cả_hàng = ref<string[][]>([]) // dữ liệu của mọi năm gộp lại
const năm_lọc = ref('') // '' = tất cả các năm
const đang_tải = ref(true)
const lỗi = ref('')

type Lựa_Chọn =
  | 'cần_mua'
  | 'bảng_tổng_hợp'
  | 'dự_đoán_số_chục'
  | 'thống_kê_cát_hung'
  | 'số_ba_con'
  | 'hàng_chục'
  | 'đếm_hàng_chục'
  | 'bộ_đuôi'
  | 'dữ_liệu_gốc'
const lựa_chọn = ref<Lựa_Chọn>('cần_mua')
// nhãn đầy đủ cho ô chọn ở đầu trang, nhãn ngắn cho hộp nhỏ cố định khi cuộn xuống
const CÁC_LỰA_CHỌN: { giá_trị: Lựa_Chọn; nhãn: string; nhãn_ngắn: string }[] = [
  {
    giá_trị: 'cần_mua',
    nhãn: '0. Số cần mua: giải 8, giải 7, giải đặc biệt (hôm nay, ngày mai, ngày mốt)',
    nhãn_ngắn: '0. Số cần mua',
  },
  {
    giá_trị: 'bảng_tổng_hợp',
    nhãn: '1. Bảng tổng hợp (giống file CSV), lọc theo nạp âm, thiên can, địa chi, mai hoa',
    nhãn_ngắn: '1. Bảng tổng hợp',
  },
  {
    giá_trị: 'dự_đoán_số_chục',
    nhãn: '2. Dự đoán số chục từ ngày hôm qua (giải 8, 2 số cuối giải đặc biệt)',
    nhãn_ngắn: '2. Dự đoán số chục',
  },
  {
    giá_trị: 'thống_kê_cát_hung',
    nhãn: '3. Thống kê lời lỗ theo cặp cát hung (hôm qua → hôm nay), mỗi năm 1 cột',
    nhãn_ngắn: '3. Thống kê cát hung',
  },
  {
    giá_trị: 'số_ba_con',
    nhãn: '4. Số 3 con có 3 chữ số giống nhau (000, 111, …, 999) của từng ngày, lọc theo thứ',
    nhãn_ngắn: '4. Số 3 con',
  },
  {
    giá_trị: 'hàng_chục',
    nhãn: '5. Phân tích biến đổi theo hàng chục (0x–9x), lọc theo đài',
    nhãn_ngắn: '5. Hàng chục',
  },
  {
    giá_trị: 'đếm_hàng_chục',
    nhãn: '6. Đếm số lô theo hàng chục mỗi ngày (vd 06, 07 → 0x(2)), lọc theo đài',
    nhãn_ngắn: '6. Đếm hàng chục',
  },
  {
    giá_trị: 'bộ_đuôi',
    nhãn: '7. Lô theo bộ số đuôi giống nhau (01, 11, …, 91), lọc theo bộ',
    nhãn_ngắn: '7. Bộ đuôi',
  },
  { giá_trị: 'dữ_liệu_gốc', nhãn: 'Dữ liệu gốc', nhãn_ngắn: 'Dữ liệu gốc' },
]
// Cuộn xuống quá hàng chọn option ở đầu trang thì hiện hộp chọn nhỏ cố định ở góc trên
const đã_cuộn_xuống = ref(false)
const theo_dõi_cuộn = () => (đã_cuộn_xuống.value = window.scrollY > 80)
const lên_đầu_trang = () => window.scrollTo({ top: 0, behavior: 'smooth' })
onMounted(() => window.addEventListener('scroll', theo_dõi_cuộn, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', theo_dõi_cuộn))

const lấy_năm = (hàng: string[]) => hàng[1].slice(-4) // ngày dạng DD/MM/YYYY
const các_năm = computed(() => [...new Set(tất_cả_hàng.value.map(lấy_năm))].sort().reverse())
// Dữ liệu gốc: lọc thêm theo thứ trong tuần ('' = tất cả)
const thứ_lọc_dữ_liệu = ref<'' | number>('')
// Chỉ các dòng của năm và thứ đang chọn (dùng cho bảng dữ liệu gốc)
const các_hàng = computed(() =>
  tất_cả_hàng.value.filter(
    (hàng) =>
      (!năm_lọc.value || lấy_năm(hàng) === năm_lọc.value) &&
      (thứ_lọc_dữ_liệu.value === '' ||
        new Date(đổi_ngày_thành_số(hàng[1])).getUTCDay() === thứ_lọc_dữ_liệu.value),
  ),
)

// Dữ liệu gốc: số thứ tự nhóm ngày của từng dòng (tăng 1 khi sang ngày khác) để tô đường màu xen kẽ theo ngày
const MÀU_NHÓM_NGÀY = ['#3b82f6', '#f59e0b']
const nhóm_ngày_của_hàng = computed(() => {
  let nhóm = 0
  return các_hàng.value.map((hàng, i) => {
    if (i > 0 && hàng[1] !== các_hàng.value[i - 1][1]) nhóm++
    return nhóm
  })
})

// Tên đầy đủ của đài theo mã (không có trong bảng thì giữ mã)
const tên_đài = (mã: string) => TÊN_ĐÀI_XSMN[mã] ?? mã

const MILI_GIÂY_MỖI_NGÀY = 86400000
const đổi_ngày_thành_số = (ngày: string) => {
  const [d, m, y] = ngày.split('/').map(Number)
  return Date.UTC(y, m - 1, d)
}

const hai_chữ_số = (n: number) => String(n).padStart(2, '0')
const đổi_thời_điểm_thành_ngày = (thời_điểm: number) => {
  const d = new Date(thời_điểm)
  return `${hai_chữ_số(d.getUTCDate())}/${hai_chữ_số(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`
}
// Nhóm đài theo thứ trong tuần cho dễ xem: thứ 2 đến thứ 7, cuối cùng chủ nhật.
// Đài quay 2 thứ (ví dụ HCM) hiện ở cả 2 nhóm, mỗi nhóm chỉ tính các kỳ quay vào thứ đó.
const THỨ_THEO_TUẦN = [
  { thứ: 1, nhãn: 'Thứ 2' },
  { thứ: 2, nhãn: 'Thứ 3' },
  { thứ: 3, nhãn: 'Thứ 4' },
  { thứ: 4, nhãn: 'Thứ 5' },
  { thứ: 5, nhãn: 'Thứ 6' },
  { thứ: 6, nhãn: 'Thứ 7' },
  { thứ: 0, nhãn: 'Chủ nhật' },
]
const lấy_hôm_nay = () => {
  const bây_giờ = new Date()
  return Date.UTC(bây_giờ.getFullYear(), bây_giờ.getMonth(), bây_giờ.getDate())
}
const tên_thứ = (thời_điểm: number) =>
  THỨ_THEO_TUẦN.find((mục) => mục.thứ === new Date(thời_điểm).getUTCDay())?.nhãn ?? ''
// Lựa chọn 0 (mặc định): mỗi ngày (ngày mốt, ngày mai, hôm nay và các ngày đã qua) hiện số của ngày (can chi, mai hoa)
// và kết quả thật từng đài nếu đã quay; giải đặc biệt đủ 6 số
type Số_Cần_Mua_Đài = {
  đài: string
  giải_8: string
  giải_7: string
  giải_6: string[] // 3 số, mỗi số 4 chữ số
  giải_5: string // 4 chữ số, đứng trước giải 6 trong sheet
  giải_4: string[] // 7 số, mỗi số 5 chữ số
  giải_3: string[] // 2 số
  giải_2: string
  giải_1: string
  đặc_biệt: string // đủ 6 chữ số
}
// 1 dòng đài trong 1 ngày: kết quả thật của đài đó
type Dòng_Đài = {
  đài: string
  kết_quả: Số_Cần_Mua_Đài
}
// Số dòng ngày hiển thị: luôn có Ngày mốt, Ngày mai, Hôm nay, còn lại là các ngày đã qua (5 = đến hôm kia, 10 = lùi thêm...)
// 'tất_cả' = mọi ngày đã qua từ 01/01 của năm nay đến hôm qua
const SỐ_NGÀY_HIỂN_THỊ = [4, 8, 12, 16, 20, 24, 28, 32, 40, 80, 120, 'tất_cả'] as const
const số_ngày_hiển_thị = ref<(typeof SỐ_NGÀY_HIỂN_THỊ)[number]>(4)
// Lọc theo thứ trong tuần ('' = tất cả): chỉ giữ các ngày trong khoảng số ngày hiển thị rơi vào thứ đó
const thứ_lọc_cần_mua = ref<'' | number>('')
const nhãn_ngày_cần_mua = (cộng: number) =>
  cộng === 2
    ? 'Ngày mốt'
    : cộng === 1
      ? 'Ngày mai'
      : cộng === 0
        ? 'Hôm nay'
        : cộng === -1
          ? 'Hôm qua'
          : cộng === -2
            ? 'Hôm kia'
            : `${-cộng} ngày trước`
// Chọn năm khác năm nay (ô "năm") thì xem trọn năm đó (01/01 → 31/12, không quá ngày mốt), bỏ qua số ngày hiển thị;
// chọn năm nay hoặc "tất cả" thì xem theo hôm nay như cũ
const xem_năm_khác_cần_mua = computed(
  () => năm_lọc.value !== '' && Number(năm_lọc.value) !== new Date(lấy_hôm_nay()).getUTCFullYear(),
)
// Tách 18 số của 1 dòng CSV thành từng giải
const tách_giải_của_hàng = (hàng: string[]): Số_Cần_Mua_Đài => {
  const các_giải = hàng[2].split(/\s+/).filter(Boolean)
  // các số 5 chữ số theo thứ tự trong sheet: giải 1, giải 2, giải 3 (2 số), giải 4 (7 số)
  const năm_chữ_số = các_giải.filter((giải) => giải.length === 5)
  return {
    đài: hàng[0],
    giải_8: các_giải.find((giải) => giải.length === 2) ?? '',
    giải_7: các_giải.find((giải) => giải.length === 3) ?? '',
    // các số 4 chữ số theo thứ tự trong sheet là giải 5 (1 số) rồi giải 6 (3 số)
    giải_5: các_giải.find((giải) => giải.length === 4) ?? '',
    giải_4: năm_chữ_số.slice(4),
    giải_3: năm_chữ_số.slice(2, 4),
    giải_2: năm_chữ_số[1] ?? '',
    giải_1: năm_chữ_số[0] ?? '',
    giải_6: các_giải.filter((giải) => giải.length === 4).slice(1),
    đặc_biệt: các_giải.find((giải) => giải.length === 6) ?? '',
  }
}
const số_cần_mua = computed(() => {
  const hôm_nay = lấy_hôm_nay()
  const số_ngày_tới = (lúc: number) => Math.round((lúc - hôm_nay) / MILI_GIÂY_MỖI_NGÀY)
  let từ: number // cộng nhỏ nhất (ngày xa nhất về trước)
  let đến: number // cộng lớn nhất
  if (xem_năm_khác_cần_mua.value) {
    const năm = Number(năm_lọc.value)
    từ = số_ngày_tới(Date.UTC(năm, 0, 1))
    đến = Math.min(2, số_ngày_tới(Date.UTC(năm, 11, 31)))
  } else {
    từ =
      số_ngày_hiển_thị.value === 'tất_cả'
        ? Math.min(0, số_ngày_tới(Date.UTC(new Date(hôm_nay).getUTCFullYear(), 0, 1)))
        : 3 - số_ngày_hiển_thị.value
    đến = 2
  }
  return Array.from({ length: Math.max(0, đến - từ + 1) }, (_, vị_trí) => {
    const cộng = từ + vị_trí
    return { nhãn: xem_năm_khác_cần_mua.value ? '' : nhãn_ngày_cần_mua(cộng), cộng }
  })
    .filter(
      ({ cộng }) =>
        thứ_lọc_cần_mua.value === '' ||
        new Date(hôm_nay + cộng * MILI_GIÂY_MỖI_NGÀY).getUTCDay() === thứ_lọc_cần_mua.value,
    )
    .map(({ nhãn, cộng }) => {
      const thời_điểm = hôm_nay + cộng * MILI_GIÂY_MỖI_NGÀY
      const ngày = đổi_thời_điểm_thành_ngày(thời_điểm)
      // mỗi dòng 1 đài đã quay ngày đó (chưa quay thì không có dòng nào)
      const các_dòng_đài: Dòng_Đài[] = tất_cả_hàng.value
        .filter((hàng) => hàng[1] === ngày)
        .map((hàng) => ({ đài: hàng[0], kết_quả: tách_giải_của_hàng(hàng) }))
      return { nhãn, cộng, ngày, thời_điểm, các_dòng_đài }
    })
    .reverse() // ngày mốt ở trên cùng, rồi ngày mai, hôm nay, hôm qua, hôm kia ở dưới cùng
})

// Các ô giải 8 → giải đặc biệt của 1 đài (mỗi ô là danh sách số) để hiện bảng chia theo đài
const các_ô_giải_của_đài = (đài: Số_Cần_Mua_Đài) =>
  [
    [đài.giải_8],
    [đài.giải_7],
    đài.giải_6,
    [đài.giải_5],
    đài.giải_4,
    đài.giải_3,
    [đài.giải_2],
    [đài.giải_1],
    [đài.đặc_biệt],
  ].map((các_số) => các_số.filter((số) => số !== ''))
// 9 ô giải (kết quả thật) của 1 dòng đài
const các_ô_của_dòng = (dòng: Dòng_Đài) => các_ô_giải_của_đài(dòng.kết_quả)
// Lọc theo số cuối và giải: chỉ giữ các dòng đài có số kết quả (ở giải đang chọn) có đuôi trùng số cuối đã nhập;
// ngày không còn dòng nào thì ẩn. Số khớp được tô nền. Ô số cuối trống = không lọc.
const TÊN_CÁC_GIẢI = [
  'Giải 8',
  'Giải 7',
  'Giải 6',
  'Giải 5',
  'Giải 4',
  'Giải 3',
  'Giải 2',
  'Giải 1',
  'Giải đặc biệt',
]
const số_cuối_lọc = ref('')
const giải_lọc = ref<'' | number>('') // '' = mọi giải, còn lại = vị trí trong TÊN_CÁC_GIẢI
const NỀN_SỐ_KHỚP = '#fde68a'
const số_cuối_đã_nhập = computed(() => số_cuối_lọc.value.replace(/\D/g, ''))
const số_khớp = (số: string, i: number) =>
  số_cuối_đã_nhập.value !== '' &&
  (giải_lọc.value === '' || giải_lọc.value === i) &&
  số.endsWith(số_cuối_đã_nhập.value)
const dòng_khớp = (dòng: Dòng_Đài) =>
  các_ô_của_dòng(dòng).some((ô, i) => ô.some((số) => số_khớp(số, i)))
// Lọc ngày theo nhãn cát hung của Mai Hoa (Thể – Dụng); mặc định chọn cả 4
const CÁC_NHÃN_CÁT_HUNG = ['Đại cát', 'Cát', 'Hao', 'Hung'] as const
const nhãn_cát_hung_được_chọn = ref<string[]>([...CÁC_NHÃN_CÁT_HUNG])
const số_cần_mua_theo_số_cuối = computed(() =>
  số_cuối_đã_nhập.value === ''
    ? số_cần_mua.value
    : số_cần_mua.value
        .map((ngày) => ({ ...ngày, các_dòng_đài: ngày.các_dòng_đài.filter(dòng_khớp) }))
        .filter((ngày) => ngày.các_dòng_đài.length > 0),
)
const số_cần_mua_đã_lọc = computed(() => {
  const theo_số_cuối = số_cần_mua_theo_số_cuối.value
  return nhãn_cát_hung_được_chọn.value.length === CÁC_NHÃN_CÁT_HUNG.length
    ? theo_số_cuối
    : theo_số_cuối.filter((ngày) =>
        nhãn_cát_hung_được_chọn.value.includes(bát_quái_ngày(ngày.thời_điểm).mai_hoa.cát_hung),
      )
})
// Tìm số riêng cho từng ngày (ô nhập ở cột Ngày): số nào ở các giải của ngày đó có đuôi trùng số nhập thì tô vàng.
// Không lọc bớt dòng, chỉ tô; mỗi ngày nhập riêng, không ảnh hưởng ngày khác.
const tìm_số_theo_ngày = ref<Record<string, string>>({})
const số_tìm_của_ngày = (ngày: string) => (tìm_số_theo_ngày.value[ngày] ?? '').replace(/\D/g, '')
const số_khớp_tìm = (số: string, ngày: string) => {
  const số_tìm = số_tìm_của_ngày(ngày)
  return số_tìm !== '' && số.endsWith(số_tìm)
}
const số_lần_khớp_tìm = (ngày: { ngày: string; các_dòng_đài: Dòng_Đài[] }) =>
  ngày.các_dòng_đài
    .flatMap((dòng) => các_ô_của_dòng(dòng).flat())
    .filter((số) => số_khớp_tìm(số, ngày.ngày)).length
const kiểu_tô_vàng = {
  background: NỀN_SỐ_KHỚP,
  color: '#111827',
  padding: '0 3px',
  borderRadius: '3px',
}
const kiểu_số = (số: string, i: number, ngày: string) =>
  số_khớp(số, i) || số_khớp_tìm(số, ngày)
    ? { background: NỀN_SỐ_KHỚP, color: '#111827', padding: '0 3px', borderRadius: '3px' }
    : {}
// Màu xanh cho số chính và nhãn cát
const MÀU_KẾT_QUẢ = '#16a34a'
// Lô 2 con đã ra của từng ngày (2 số cuối của mọi giải, mọi đài); cả 4 số của ngày, số nào có trong đó thì gạch dưới
const lô_2_con_theo_ngày = computed(() => {
  const theo_ngày = new Map<string, { lô: Map<string, number>; số_đài: number }>()
  for (const hàng of tất_cả_hàng.value) {
    const mục = theo_ngày.get(hàng[1]) ?? { lô: new Map<string, number>(), số_đài: 0 }
    mục.số_đài++
    for (const giải of hàng[2].split(/\s+/))
      if (/^\d{2,}$/.test(giải)) mục.lô.set(giải.slice(-2), (mục.lô.get(giải.slice(-2)) ?? 0) + 1)
    theo_ngày.set(hàng[1], mục)
  }
  return theo_ngày
})
// Số mai hoa theo từng nhãn cát hung (không phụ thuộc ô chọn): số ngày gạch dưới / số ngày có kết quả / số lô đã ra
const mai_hoa_theo_nhãn = computed(() => {
  const theo_nhãn = new Map(CÁC_NHÃN_CÁT_HUNG.map((nhãn) => [nhãn, { số_ngày: 0, ngày: 0, lô: 0 }]))
  for (const ngày of số_cần_mua_theo_số_cuối.value) {
    const mục = lô_2_con_theo_ngày.value.get(ngày.ngày)
    if (!mục || mục.lô.size === 0) continue
    const mai_hoa = bát_quái_ngày(ngày.thời_điểm).mai_hoa
    const đích = theo_nhãn.get(mai_hoa.cát_hung)
    if (!đích) continue
    const lần = mục.lô.get(mai_hoa.số) ?? 0
    đích.số_ngày++
    if (lần > 0) đích.ngày++
    đích.lô += lần
  }
  return CÁC_NHÃN_CÁT_HUNG.map((nhãn) => ({ nhãn, ...theo_nhãn.get(nhãn)! }))
})
// ===== Xuất CSV để tổng hợp tỉ lệ trúng =====
// Mỗi dòng 1 ngày đã có kết quả. "Trúng" so với lô 2 con của ngày (2 số cuối mọi giải, mọi đài), giống gạch dưới.
// Mỗi cách (nạp âm, thiên can, địa chi): 4 số, số chính, các số trúng kèm số lần, số số trúng (0–4), số lần số chính ra
const CỘT_CSV = [
  'Ngày',
  'Thứ',
  'Âm lịch',
  'Can Chi',
  'Số đài',
  ...['Nạp âm', 'Thiên can', 'Địa chi'].flatMap((cách) => [
    `${cách} (hành)`,
    `Số ${cách.toLowerCase()} (chính, chính 2, phụ, phụ 2)`,
    `Trúng ${cách.toLowerCase()}`,
    `Số số trúng ${cách.toLowerCase()}`,
    `Số chính ra (lần) ${cách.toLowerCase()}`,
  ]),
  'Mai hoa (quẻ)',
  'Số mai hoa',
  'Mai hoa ra (lần)',
  'Cát hung',
]
// Dữ liệu 1 ngày (dùng chung cho CSV và JSON); ngày chưa có kết quả thì trả undefined
const dữ_liệu_ngày = (ngày: string) => {
  const mục = lô_2_con_theo_ngày.value.get(ngày)
  if (!mục || mục.lô.size === 0) return undefined
  const thời_điểm = đổi_ngày_thành_số(ngày)
  const thông_tin = thông_tin_ngày(thời_điểm)
  const âm = ngày_âm_lịch(thời_điểm)
  const mai_hoa = bát_quái_ngày(thời_điểm).mai_hoa
  const lần = (số: string) => mục.lô.get(số) ?? 0
  // các_cách theo thứ tự [nạp âm, địa chi, thiên can]
  const [nạp_âm, địa_chi, thiên_can] = thông_tin.các_cách
  const theo_cách = (cách: (typeof thông_tin.các_cách)[number]) => {
    // thứ tự: số chính, số chính thứ 2 (số còn lại của cặp tương sinh), số phụ, số phụ thứ 2 (còn lại của cặp tương trợ)
    const còn_lại = (cặp: string[], số: string) => cặp.find((x) => x !== số) ?? số
    const bốn_số = [
      cách.số_may_mắn,
      còn_lại(cách.số_tương_sinh, cách.số_may_mắn),
      cách.số_phụ_may_mắn,
      còn_lại(cách.số_tương_trợ, cách.số_phụ_may_mắn),
    ]
    const trúng = bốn_số.filter((số) => lần(số) > 0)
    return {
      tên: cách.tên,
      hành: cách.hành,
      số: bốn_số,
      // các số trúng (theo thứ tự trên) kèm số lần ra trong ngày; dùng mảng để giữ đúng thứ tự
      trúng: trúng.map((số) => ({ số, lần: lần(số) })),
      số_số_trúng: trúng.length,
      số_chính_ra: lần(cách.số_may_mắn),
    }
  }
  return {
    ngày,
    thứ: tên_thứ(thời_điểm),
    âm_lịch: `${âm.ngày}/${âm.tháng}/${âm.năm}${âm.nhuận ? ' nhuận' : ''}`,
    can_chi: thông_tin.can_chi,
    số_đài: mục.số_đài,
    nạp_âm: theo_cách(nạp_âm),
    thiên_can: theo_cách(thiên_can),
    địa_chi: theo_cách(địa_chi),
    mai_hoa: {
      quẻ: `${mai_hoa.thượng.tên}/${mai_hoa.hạ.tên} hào ${mai_hoa.hào_động}`,
      số: mai_hoa.số,
      ra: lần(mai_hoa.số),
      cát_hung: mai_hoa.cát_hung,
    },
  }
}
type Dữ_Liệu_Ngày = NonNullable<ReturnType<typeof dữ_liệu_ngày>>
const dòng_csv = (d: Dữ_Liệu_Ngày) => [
  d.ngày,
  d.thứ,
  d.âm_lịch,
  d.can_chi,
  d.số_đài,
  ...[d.nạp_âm, d.thiên_can, d.địa_chi].flatMap((cách) => [
    `${cách.tên} (${cách.hành})`,
    cách.số.join(' '),
    cách.trúng.map(({ số, lần }) => `${số}x${lần}`).join(' '),
    cách.số_số_trúng,
    cách.số_chính_ra,
  ]),
  d.mai_hoa.quẻ,
  d.mai_hoa.số,
  d.mai_hoa.ra,
  d.mai_hoa.cát_hung,
]
const tải_file = (nội_dung: string, tên_file: string, kiểu: string) => {
  const liên_kết = document.createElement('a')
  liên_kết.href = URL.createObjectURL(new Blob([nội_dung], { type: kiểu }))
  liên_kết.download = tên_file
  liên_kết.click()
  setTimeout(() => URL.revokeObjectURL(liên_kết.href), 1000)
}
// phạm_vi: 'đang_hiển_thị' = các ngày đang xem (đã qua các bộ lọc); 'tất_cả' = mọi ngày có dữ liệu đã tải
// định_dạng: 'csv' mở bằng Excel; 'json' tải file .json và log ra console (F12)
const xuất_dữ_liệu = (phạm_vi: 'đang_hiển_thị' | 'tất_cả', định_dạng: 'csv' | 'json') => {
  const các_ngày =
    phạm_vi === 'tất_cả'
      ? [...lô_2_con_theo_ngày.value.keys()]
      : số_cần_mua_đã_lọc.value.map((ngày) => ngày.ngày)
  const dữ_liệu = [...new Set(các_ngày)]
    .sort((a, b) => đổi_ngày_thành_số(a) - đổi_ngày_thành_số(b))
    .map(dữ_liệu_ngày)
    .filter((d) => d !== undefined)
  const hôm_nay = đổi_thời_điểm_thành_ngày(lấy_hôm_nay()).split('/').reverse().join('-')
  const tên_file = `loto_${phạm_vi}_${hôm_nay}`
  if (định_dạng === 'json') {
    console.log(`loto ${phạm_vi}: ${dữ_liệu.length} ngày`, dữ_liệu)
    tải_file(JSON.stringify(dữ_liệu, null, 2), `${tên_file}.json`, 'application/json')
    return
  }
  // mọi ô để trong ngoặc kép; số dạng ="05" để Excel giữ số 0 ở đầu
  const ô = (giá_trị: string | number) =>
    typeof giá_trị === 'string' && /^\d+$/.test(giá_trị)
      ? `"=""${giá_trị}"""`
      : `"${String(giá_trị).replace(/"/g, '""')}"`
  const nội_dung = [CỘT_CSV, ...dữ_liệu.map(dòng_csv)]
    .map((dòng) => dòng.map(ô).join(','))
    .join('\r\n')
  // BOM để Excel đọc đúng tiếng Việt (UTF-8)
  tải_file('﻿' + nội_dung, `${tên_file}.csv`, 'text/csv;charset=utf-8')
}
// ===== Option 1: bảng tổng hợp giống file CSV, lọc theo 4 cột =====
// Các ngày đã có kết quả của năm đang chọn (ô "năm"; "tất cả" = mọi năm đã tải), xếp theo ngày tăng dần như file CSV
const BỘ_LỌC_BẢNG = [
  { khóa: 'nạp_âm', nhãn: 'Nạp âm' },
  { khóa: 'thiên_can', nhãn: 'Thiên can' },
  { khóa: 'địa_chi', nhãn: 'Địa chi' },
  { khóa: 'mai_hoa', nhãn: 'Mai hoa (quẻ)' },
] as const
type Khóa_Lọc = (typeof BỘ_LỌC_BẢNG)[number]['khóa']
// giá trị lọc trùng đúng nội dung ô tương ứng trong bảng / file CSV
const giá_trị_lọc = (d: Dữ_Liệu_Ngày, khóa: Khóa_Lọc) =>
  khóa === 'mai_hoa' ? d.mai_hoa.quẻ : `${d[khóa].tên} (${d[khóa].hành})`
const lọc_bảng = ref<Record<Khóa_Lọc, string>>({
  nạp_âm: '',
  thiên_can: '',
  địa_chi: '',
  mai_hoa: '',
}) // '' = tất cả
const dữ_liệu_bảng = computed(() =>
  [...lô_2_con_theo_ngày.value.keys()]
    .filter((ngày) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .sort((a, b) => đổi_ngày_thành_số(a) - đổi_ngày_thành_số(b))
    .map(dữ_liệu_ngày)
    .filter((d) => d !== undefined),
)
// khớp mọi bộ lọc đang chọn, trừ bộ lọc bỏ_qua (dùng để tính lựa chọn còn hợp lệ của chính bộ lọc đó)
const khớp_lọc_bảng = (d: Dữ_Liệu_Ngày, bỏ_qua?: Khóa_Lọc) =>
  BỘ_LỌC_BẢNG.every(
    ({ khóa }) =>
      khóa === bỏ_qua || !lọc_bảng.value[khóa] || giá_trị_lọc(d, khóa) === lọc_bảng.value[khóa],
  )
const dòng_bảng = computed(() => dữ_liệu_bảng.value.filter((d) => khớp_lọc_bảng(d)))
// Lựa chọn của mỗi bộ lọc chỉ gồm các giá trị còn ngày khớp với 3 bộ lọc kia (kèm số ngày),
// nên chọn 1 bộ lọc thì 3 bộ lọc còn lại tự thu hẹp và luôn có dữ liệu
const lựa_chọn_lọc_bảng = computed(
  () =>
    Object.fromEntries(
      BỘ_LỌC_BẢNG.map(({ khóa }) => {
        const đếm = new Map<string, number>()
        for (const d of dữ_liệu_bảng.value)
          if (khớp_lọc_bảng(d, khóa)) {
            const giá_trị = giá_trị_lọc(d, khóa)
            đếm.set(giá_trị, (đếm.get(giá_trị) ?? 0) + 1)
          }
        return [khóa, [...đếm].sort(([a], [b]) => a.localeCompare(b, 'vi'))]
      }),
    ) as Record<Khóa_Lọc, [string, number][]>,
)
// Đổi năm mà giá trị đang chọn không còn ngày nào thì trả bộ lọc đó về "tất cả"
watch(lựa_chọn_lọc_bảng, (lựa_chọn) => {
  for (const { khóa } of BỘ_LỌC_BẢNG)
    if (
      lọc_bảng.value[khóa] &&
      !lựa_chọn[khóa].some(([giá_trị]) => giá_trị === lọc_bảng.value[khóa])
    )
      lọc_bảng.value[khóa] = ''
})
// ===== Option 2: dự đoán số chục từ ngày hôm qua =====
// Số từ 00 đến 99 không có trong lô 2 con (2 số cuối mọi giải, mọi đài) của ngày hôm qua, đếm theo số chục (0x … 9x);
// số chục có nhiều số không ra nhất (bằng nhau thì lấy hết) là số chục dự đoán cho hôm nay
const dự_đoán_từ_ngày = (ngày_trước: string) => {
  const lô = lô_2_con_theo_ngày.value.get(ngày_trước)?.lô
  if (!lô || lô.size === 0) return undefined
  const không_ra = Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0')).filter(
    (số) => !lô.has(số),
  )
  const đếm = Array.from(
    { length: 10 },
    (_, chục) => không_ra.filter((số) => số[0] === String(chục)).length,
  )
  const lớn_nhất = Math.max(...đếm)
  const số_chục =
    lớn_nhất > 0 ? đếm.flatMap((n, chục) => (n === lớn_nhất ? [String(chục)] : [])) : []
  return { không_ra, số_chục, lớn_nhất }
}
// Hiệu giải 8 (ab) với 2 số cuối giải đặc biệt (cd): lấy a − c và b − d, hiệu nào ≥ 0 thì giữ, < 0 thì loại;
// cộng các hiệu còn lại; không còn hiệu nào thì "-". Vd 56 − 44 = 1 + 2 = 3; 45 − 67 = "-"; 09 − 29 = 0; 91 − 82 = 1
const hiệu_giải_8_đặc_biệt = (giải_8: string, đặc_biệt_2: string) => {
  if (!/^\d{2}$/.test(giải_8) || !/^\d{2}$/.test(đặc_biệt_2)) return undefined
  const các_hiệu = [0, 1]
    .map((i) => Number(giải_8[i]) - Number(đặc_biệt_2[i]))
    .filter((hiệu) => hiệu >= 0)
  return {
    giá_trị: các_hiệu.length ? String(các_hiệu.reduce((t, hiệu) => t + hiệu, 0)) : '-',
    chi_tiết: các_hiệu.join(' + '),
  }
}
const hàng_theo_ngày = computed(() => {
  const theo_ngày = new Map<string, string[][]>()
  for (const hàng of tất_cả_hàng.value)
    theo_ngày.set(hàng[1], [...(theo_ngày.get(hàng[1]) ?? []), hàng])
  return theo_ngày
})
// Mỗi ngày có dữ liệu của năm đang chọn (mới nhất ở trên), thêm ngày kế tiếp sau ngày có dữ liệu mới nhất để dự đoán
const bảng_dự_đoán = computed(() => {
  const các_ngày = [...hàng_theo_ngày.value.keys()]
  if (các_ngày.length === 0) return []
  const mới_nhất = Math.max(...các_ngày.map(đổi_ngày_thành_số))
  const ngày_tới = đổi_thời_điểm_thành_ngày(mới_nhất + MILI_GIÂY_MỖI_NGÀY)
  return [...new Set([...các_ngày, ngày_tới])]
    .filter((ngày) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .sort((a, b) => đổi_ngày_thành_số(b) - đổi_ngày_thành_số(a))
    .map((ngày) => {
      const thời_điểm = đổi_ngày_thành_số(ngày)
      const dự_đoán = dự_đoán_từ_ngày(đổi_thời_điểm_thành_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY))
      // kết quả của ngày: giải 8 và 2 số cuối giải đặc biệt của từng đài
      const các_đài = (hàng_theo_ngày.value.get(ngày) ?? []).map((hàng) => {
        const đài = tách_giải_của_hàng(hàng)
        return {
          đài: đài.đài,
          số: [đài.giải_8, đài.đặc_biệt.slice(-2)].filter(Boolean),
          hiệu: hiệu_giải_8_đặc_biệt(đài.giải_8, đài.đặc_biệt.slice(-2)),
        }
      })
      const số_trúng = các_đài
        .flatMap((đài) => đài.số)
        .filter((số) => dự_đoán?.số_chục.includes(số[0]))
      // cát hung theo quẻ Mai hoa của ngày (Đại cát, Cát, Hao, Hung)
      const mai_hoa = bát_quái_ngày(thời_điểm).mai_hoa
      // cặp cát hung hôm qua → hôm nay (16 loại như option 3) để lọc
      const cặp_cát_hung = `${bát_quái_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY).mai_hoa.cát_hung} → ${mai_hoa.cát_hung}`
      return { ngày, thời_điểm, dự_đoán, các_đài, số_trúng, mai_hoa, cặp_cát_hung }
    })
})
// Lọc option 2 theo cặp cát hung hôm qua → hôm nay ('' = tất cả)
const cặp_lọc_dự_đoán = ref('')
// đủ 16 cặp theo thứ tự nhãn, kèm số ngày của mỗi cặp trong năm đang chọn
const lựa_chọn_cặp_dự_đoán = computed(() =>
  CÁC_NHÃN_CÁT_HUNG.flatMap((a) => CÁC_NHÃN_CÁT_HUNG.map((b) => `${a} → ${b}`)).map((cặp) => ({
    cặp,
    số_ngày: bảng_dự_đoán.value.filter((dòng) => dòng.cặp_cát_hung === cặp).length,
  })),
)
const bảng_dự_đoán_đã_lọc = computed(() =>
  cặp_lọc_dự_đoán.value
    ? bảng_dự_đoán.value.filter((dòng) => dòng.cặp_cát_hung === cặp_lọc_dự_đoán.value)
    : bảng_dự_đoán.value,
)
// Bảng hiển thị: khi lọc 1 cặp thì thêm ngày trước đó (hôm qua) của mỗi ngày khớp, đánh dấu để tô nền khác;
// ngày trước đó cũng khớp thì hiện như ngày khớp. Không lọc thì giống bảng đầy đủ.
const NỀN_NGÀY_TRƯỚC = 'rgba(128, 128, 128, 0.18)'
const bảng_dự_đoán_hiển_thị = computed(() => {
  if (!cặp_lọc_dự_đoán.value)
    return bảng_dự_đoán.value.map((dòng) => ({ ...dòng, là_ngày_trước: false }))
  const ngày_khớp = new Set(bảng_dự_đoán_đã_lọc.value.map((dòng) => dòng.thời_điểm))
  return bảng_dự_đoán.value.flatMap((dòng) =>
    ngày_khớp.has(dòng.thời_điểm)
      ? [{ ...dòng, là_ngày_trước: false }]
      : ngày_khớp.has(dòng.thời_điểm + MILI_GIÂY_MỖI_NGÀY)
        ? [{ ...dòng, là_ngày_trước: true }]
        : [],
  )
})
// Tổng hợp các ngày đã có kết quả và có dự đoán: số ngày có ít nhất 1 số trùng số chục, so với mức ngẫu nhiên
// (mỗi số rơi vào k số chục dự đoán với xác suất k/10, nên ít nhất 1 trong n số trùng: 1 - (1 - k/10)^n)
const tổng_hợp_dự_đoán = computed(() => {
  let số_ngày = 0
  let ngày_trúng = 0
  let ngẫu_nhiên = 0
  for (const dòng of bảng_dự_đoán_đã_lọc.value) {
    const n = dòng.các_đài.reduce((t, đài) => t + đài.số.length, 0)
    if (!dòng.dự_đoán || n === 0) continue
    số_ngày++
    if (dòng.số_trúng.length) ngày_trúng++
    ngẫu_nhiên += 1 - Math.pow(1 - dòng.dự_đoán.số_chục.length / 10, n)
  }
  return { số_ngày, ngày_trúng, ngẫu_nhiên }
})
// Option 3: thống kê lời lỗ theo cặp cát hung "hôm qua → hôm nay", mỗi năm 1 cột (và cột tất cả các năm).
// Mỗi ngày mua bao lô ở mọi đài: mỗi số mỗi đài vốn 18 + 8% = 19,44, mỗi lần ra được 70 (mức lý thuyết khoảng 65%).
// 2 cách mua: số mai hoa của hôm nay, và 3 số chính (nạp âm, địa chi, thiên can) của hôm nay.
const GIÁ_MỖI_SỐ_MỖI_ĐÀI = 18
const PHÍ_THÊM = 0.08 // trả thêm 8% trên giá
const VỐN_MỖI_SỐ_MỖI_ĐÀI = GIÁ_MỖI_SỐ_MỖI_ĐÀI * (1 + PHÍ_THÊM)
const TIỀN_MỖI_LẦN_RA = 70
type Lời_Lỗ = {
  ngày: number
  vốn_mai_hoa: number
  thu_mai_hoa: number
  vốn_chính: number
  thu_chính: number
}
const thống_kê_cát_hung = computed(() => {
  const CỘT_TẤT_CẢ = 'Tất cả'
  const các_cột = [...[...các_năm.value].sort(), CỘT_TẤT_CẢ]
  const ô_mới = (): Lời_Lỗ => ({
    ngày: 0,
    vốn_mai_hoa: 0,
    thu_mai_hoa: 0,
    vốn_chính: 0,
    thu_chính: 0,
  })
  // khóa: cặp → năm → lời lỗ; cặp 'Tất cả các ngày' là dòng tổng
  const theo_cặp = new Map<string, Map<string, Lời_Lỗ>>()
  const cộng = (cặp: string, cột: string, thêm: Omit<Lời_Lỗ, 'ngày'>) => {
    const theo_cột = theo_cặp.get(cặp) ?? new Map<string, Lời_Lỗ>()
    const ô = theo_cột.get(cột) ?? ô_mới()
    ô.ngày++
    ô.vốn_mai_hoa += thêm.vốn_mai_hoa
    ô.thu_mai_hoa += thêm.thu_mai_hoa
    ô.vốn_chính += thêm.vốn_chính
    ô.thu_chính += thêm.thu_chính
    theo_cột.set(cột, ô)
    theo_cặp.set(cặp, theo_cột)
  }
  for (const [ngày, { lô, số_đài }] of lô_2_con_theo_ngày.value) {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const mai_hoa = bát_quái_ngày(thời_điểm).mai_hoa
    const hôm_qua = bát_quái_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY).mai_hoa.cát_hung
    const số_chính = thông_tin_ngày(thời_điểm).các_cách.map((cách) => cách.số_may_mắn)
    const thêm = {
      vốn_mai_hoa: VỐN_MỖI_SỐ_MỖI_ĐÀI * số_đài,
      thu_mai_hoa: TIỀN_MỖI_LẦN_RA * (lô.get(mai_hoa.số) ?? 0),
      vốn_chính: VỐN_MỖI_SỐ_MỖI_ĐÀI * số_đài * số_chính.length,
      thu_chính: TIỀN_MỖI_LẦN_RA * số_chính.reduce((t, số) => t + (lô.get(số) ?? 0), 0),
    }
    for (const cặp of [`${hôm_qua} → ${mai_hoa.cát_hung}`, 'Tất cả các ngày'])
      for (const cột of [ngày.slice(-4), CỘT_TẤT_CẢ]) cộng(cặp, cột, thêm)
  }
  // đủ 16 cặp theo thứ tự nhãn, cặp nào không có ngày nào vẫn hiện (để thấy là không xảy ra)
  const các_cặp = CÁC_NHÃN_CÁT_HUNG.flatMap((a) => CÁC_NHÃN_CÁT_HUNG.map((b) => `${a} → ${b}`))
  return {
    các_cột,
    các_dòng: [...các_cặp, 'Tất cả các ngày'].map((cặp) => ({
      cặp,
      các_ô: các_cột.map((cột) => theo_cặp.get(cặp)?.get(cột)),
    })),
  }
})
const phần_trăm_thu = (thu: number, vốn: number) => (vốn ? Math.round((thu / vốn) * 100) : 0)
// Option 4: số 3 con (3 số cuối của mọi giải từ 3 chữ số trở lên, mọi đài) có 3 chữ số giống nhau: 000, 111, …, 999.
// Mỗi ngày có kết quả của năm và thứ đang chọn (mới nhất ở trên); ngày không có số nào thì hiện "-".
const thứ_lọc_ba_con = ref<'' | number>('')
// lọc giải: mọi giải, hoặc chỉ đầu (giải 7) + đuôi (3 số cuối giải đặc biệt)
const giải_lọc_ba_con = ref<'tất_cả' | 'đầu_đuôi'>('tất_cả')
const các_số_3_con_của_hàng = (hàng: string[]): { số: string; giải: string }[] => {
  if (giải_lọc_ba_con.value === 'đầu_đuôi') {
    const đài = tách_giải_của_hàng(hàng)
    return [
      { số: đài.giải_7, giải: 'đầu' },
      { số: đài.đặc_biệt.slice(-3), giải: 'đuôi' },
    ]
  }
  return hàng[2]
    .split(/\s+/)
    .filter((giải) => /^\d{3,}$/.test(giải))
    .map((giải) => ({ số: giải.slice(-3), giải: '' }))
}
const bảng_ba_con = computed(() =>
  [...hàng_theo_ngày.value.entries()]
    .map(([ngày, các_hàng_ngày]) => ({ ngày, thời_điểm: đổi_ngày_thành_số(ngày), các_hàng_ngày }))
    .filter(
      ({ ngày, thời_điểm }) =>
        (!năm_lọc.value || ngày.slice(-4) === năm_lọc.value) &&
        (thứ_lọc_ba_con.value === '' || new Date(thời_điểm).getUTCDay() === thứ_lọc_ba_con.value),
    )
    .sort((a, b) => b.thời_điểm - a.thời_điểm)
    .map(({ ngày, thời_điểm, các_hàng_ngày }) => {
      // mỗi đài 1 cột, theo thứ tự đài trong sheet (thứ 7 có 4 đài, các ngày khác 3 đài)
      const các_đài = các_hàng_ngày.map((hàng) => ({
        đài: hàng[0],
        các_số: các_số_3_con_của_hàng(hàng).filter(({ số }) => /^(\d)\1\1$/.test(số)),
      }))
      return { ngày, thời_điểm, các_đài, có_số: các_đài.some((đài) => đài.các_số.length) }
    }),
)
// số cột đài = số đài nhiều nhất trong 1 ngày (4 vì thứ 7 có 4 đài)
const SỐ_CỘT_ĐÀI_BA_CON = 4
// Option 5: lô 2 con (2 số cuối của mọi giải) có hàng chục đang chọn, của đài đang chọn ('' = tất cả các đài),
// mỗi ngày có kết quả của năm đang chọn (mới nhất ở trên). Số ra nhiều lần trong ngày ghi kèm số lần.
const hàng_chục_chọn = ref(0)
const đài_lọc_hàng_chục = ref('')
// các đài có trong năm đang chọn, sắp theo tên đầy đủ
const các_đài_hàng_chục = computed(() =>
  [
    ...new Set(
      tất_cả_hàng.value
        .filter((hàng) => !năm_lọc.value || lấy_năm(hàng) === năm_lọc.value)
        .map((hàng) => hàng[0]),
    ),
  ].sort((a, b) => tên_đài(a).localeCompare(tên_đài(b), 'vi')),
)
const bảng_hàng_chục = computed(() =>
  [...hàng_theo_ngày.value.entries()]
    .filter(([ngày]) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .map(([ngày, các_hàng_ngày]) => {
      const các_hàng_chọn = các_hàng_ngày.filter(
        (hàng) => !đài_lọc_hàng_chục.value || hàng[0] === đài_lọc_hàng_chục.value,
      )
      const đếm = new Map<string, number>()
      for (const hàng of các_hàng_chọn)
        for (const giải of hàng[2].split(/\s+/))
          if (/^\d{2,}$/.test(giải) && giải[giải.length - 2] === String(hàng_chục_chọn.value))
            đếm.set(giải.slice(-2), (đếm.get(giải.slice(-2)) ?? 0) + 1)
      return {
        ngày,
        thời_điểm: đổi_ngày_thành_số(ngày),
        có_đài: các_hàng_chọn.length > 0,
        các_số: [...đếm.entries()].sort(([a], [b]) => a.localeCompare(b)),
      }
    })
    // chọn 1 đài thì chỉ giữ các ngày đài đó có quay
    .filter((dòng) => dòng.có_đài)
    .sort((a, b) => b.thời_điểm - a.thời_điểm),
)
// đài đang chọn không còn trong năm mới chọn thì về tất cả
watch(các_đài_hàng_chục, (các_đài) => {
  if (đài_lọc_hàng_chục.value && !các_đài.includes(đài_lọc_hàng_chục.value))
    đài_lọc_hàng_chục.value = ''
})
// Tìm 1 số 2 con: tô vàng số đó, tự chuyển hàng chục theo số tìm, và cột bên phải ghi khoảng cách
// từ lần ra trước của số đó (cùng đài đang chọn, tính cả năm trước) đến ngày này, theo ngày và tuần.
const số_tìm_hàng_chục = ref('')
const số_tìm_hai_con = computed(() => {
  const số = số_tìm_hàng_chục.value.replace(/\D/g, '')
  return số.length === 2 ? số : ''
})
watch(số_tìm_hai_con, (số) => {
  if (số) hàng_chục_chọn.value = Number(số[0])
})
// các ngày (mọi năm) số tìm có ra ở đài đang chọn, tăng dần
const các_ngày_có_số_tìm = computed(() => {
  const số = số_tìm_hai_con.value
  if (!số) return []
  return [...hàng_theo_ngày.value.entries()]
    .filter(([, các_hàng_ngày]) =>
      các_hàng_ngày.some(
        (hàng) =>
          (!đài_lọc_hàng_chục.value || hàng[0] === đài_lọc_hàng_chục.value) &&
          hàng[2].split(/\s+/).some((giải) => /^\d{2,}$/.test(giải) && giải.endsWith(số)),
      ),
    )
    .map(([ngày]) => đổi_ngày_thành_số(ngày))
    .sort((a, b) => a - b)
})
// khoảng cách (ngày) từ lần ra trước tới ngày này; undefined = ngày này không ra; null = không có lần ra trước
const khoảng_cách_số_tìm = (thời_điểm: number) => {
  const các_ngày = các_ngày_có_số_tìm.value
  const vị_trí = các_ngày.indexOf(thời_điểm)
  if (vị_trí < 0) return undefined
  if (vị_trí === 0) return null
  return Math.round((thời_điểm - các_ngày[vị_trí - 1]) / MILI_GIÂY_MỖI_NGÀY)
}
const hiện_tuần = (số_ngày: number) =>
  `${Number.isInteger(số_ngày / 7) ? số_ngày / 7 : (số_ngày / 7).toFixed(1).replace('.', ',')} tuần`
// khoảng cách trung bình giữa các lần ra trong năm đang chọn
const khoảng_cách_trung_bình = computed(() => {
  const các_khoảng = bảng_hàng_chục.value
    .map((dòng) => khoảng_cách_số_tìm(dòng.thời_điểm))
    .filter((k): k is number => typeof k === 'number')
  return các_khoảng.length
    ? Math.round(các_khoảng.reduce((t, k) => t + k, 0) / các_khoảng.length)
    : undefined
})
// Option 6: mỗi ngày đếm số lô 2 con (2 số cuối của mọi giải) theo hàng chục 0x–9x, ở đài đang chọn ('' = tất cả).
// Số ra nhiều lần tính nhiều lần. Ngày mới nhất ở trên.
const đài_lọc_đếm_chục = ref('')
const bảng_đếm_chục = computed(() =>
  [...hàng_theo_ngày.value.entries()]
    .filter(([ngày]) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .map(([ngày, các_hàng_ngày]) => {
      const các_hàng_chọn = các_hàng_ngày.filter(
        (hàng) => !đài_lọc_đếm_chục.value || hàng[0] === đài_lọc_đếm_chục.value,
      )
      const đếm = Array<number>(10).fill(0)
      for (const hàng of các_hàng_chọn)
        for (const giải of hàng[2].split(/\s+/))
          if (/^\d{2,}$/.test(giải)) đếm[Number(giải[giải.length - 2])]++
      return {
        ngày,
        thời_điểm: đổi_ngày_thành_số(ngày),
        có_đài: các_hàng_chọn.length > 0,
        // giải 8 và 2 số cuối giải đặc biệt của từng đài đang chọn (giống option 2)
        các_đài: các_hàng_chọn.map((hàng) => {
          const đài = tách_giải_của_hàng(hàng)
          return { đài: đài.đài, số: [đài.giải_8, đài.đặc_biệt.slice(-2)].filter(Boolean) }
        }),
        đếm,
        tổng: đếm.reduce((t, n) => t + n, 0),
        nhiều_nhất: Math.max(...đếm),
      }
    })
    .filter((dòng) => dòng.có_đài)
    .sort((a, b) => b.thời_điểm - a.thời_điểm),
)
// trung bình mỗi hàng chục trên các ngày đang hiển thị
const trung_bình_đếm_chục = computed(() =>
  Array.from({ length: 10 }, (_, c) =>
    bảng_đếm_chục.value.length
      ? bảng_đếm_chục.value.reduce((t, dòng) => t + dòng.đếm[c], 0) / bảng_đếm_chục.value.length
      : 0,
  ),
)
watch(các_đài_hàng_chục, (các_đài) => {
  if (đài_lọc_đếm_chục.value && !các_đài.includes(đài_lọc_đếm_chục.value))
    đài_lọc_đếm_chục.value = ''
})
// Option 7: lô 2 con (2 số cuối của mọi giải, mọi đài) chia theo bộ số đuôi: bộ 1 = 01, 11, 21, …, 91.
// Mỗi ngày có kết quả của năm đang chọn (mới nhất ở trên); mỗi bộ 1 cột, hoặc chỉ 1 bộ khi có lọc.
const bộ_đuôi_lọc = ref<'' | number>('')
const các_bộ_đuôi_hiển_thị = computed(() =>
  bộ_đuôi_lọc.value === '' ? Array.from({ length: 10 }, (_, đuôi) => đuôi) : [bộ_đuôi_lọc.value],
)
const tên_bộ_đuôi = (đuôi: number) => `0${đuôi} → 9${đuôi}`
const bảng_bộ_đuôi = computed(() =>
  [...hàng_theo_ngày.value.entries()]
    .filter(([ngày]) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .map(([ngày, các_hàng_ngày]) => {
      // theo_bộ[đuôi] = các số (tăng dần) kèm số lần ra trong ngày
      const đếm = new Map<string, number>()
      for (const hàng of các_hàng_ngày)
        for (const giải of hàng[2].split(/\s+/))
          if (/^\d{2,}$/.test(giải)) đếm.set(giải.slice(-2), (đếm.get(giải.slice(-2)) ?? 0) + 1)
      const theo_bộ = Array.from({ length: 10 }, (_, đuôi) =>
        [...đếm.entries()]
          .filter(([số]) => số[1] === String(đuôi))
          .sort(([a], [b]) => a.localeCompare(b)),
      )
      return { ngày, thời_điểm: đổi_ngày_thành_số(ngày), theo_bộ }
    })
    .sort((a, b) => b.thời_điểm - a.thời_điểm),
)
// số ngày bộ đang lọc có ra ít nhất 1 số
const số_ngày_có_bộ = computed(() =>
  bộ_đuôi_lọc.value === ''
    ? 0
    : bảng_bộ_đuôi.value.filter((dòng) => dòng.theo_bộ[bộ_đuôi_lọc.value as number].length).length,
)
const kiểu_số_của_ngày = (
  số: string,
  vị_trí_số: number,
  ngày: { ngày: string; thời_điểm: number },
  cách: { số_may_mắn: string; số_phụ_may_mắn: string },
) => {
  const là_chính = số === cách.số_may_mắn
  const là_phụ = số === cách.số_phụ_may_mắn
  const đã_ra = lô_2_con_theo_ngày.value.get(ngày.ngày)?.lô.has(số) ?? false
  const kiểu = là_chính
    ? { fontWeight: 900, fontSize: '22px', color: MÀU_KẾT_QUẢ }
    : vị_trí_số < 2
      ? { fontWeight: 'normal' }
      : là_phụ
        ? { fontWeight: 900, fontSize: '18px' }
        : { fontWeight: 'normal', fontSize: '16px', opacity: 0.55 }
  return đã_ra ? { ...kiểu, textDecoration: 'underline' } : kiểu
}

onMounted(async () => {
  try {
    const các_phần = await Promise.all(
      Object.entries(LINK_CSV_XSMN_THEO_NĂM).map(async ([năm, link]) => {
        const phản_hồi = await fetch(link)
        if (!phản_hồi.ok) throw new Error(`năm ${năm}: HTTP ${phản_hồi.status}`)
        const văn_bản = await phản_hồi.text()
        return tách_csv(văn_bản).filter(
          (hàng) => hàng.length >= 3 && hàng[0] !== '' && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(hàng[1]),
        )
      }),
    )
    // sheet có lúc ghi Bình Thuận (thứ 5) là "BT", trùng mã Bến Tre (thứ 3): đổi thành "BTH"
    tất_cả_hàng.value = các_phần
      .flat()
      .map((hàng) =>
        hàng[0] === 'BT' && new Date(đổi_ngày_thành_số(hàng[1])).getUTCDay() === 4
          ? ['BTH', ...hàng.slice(1)]
          : hàng,
      )
    // mặc định năm hiện tại; nếu chưa có dữ liệu năm này thì lấy năm mới nhất có dữ liệu
    const năm_hiện_tại = String(new Date().getFullYear())
    năm_lọc.value = các_năm.value.includes(năm_hiện_tại) ? năm_hiện_tại : (các_năm.value[0] ?? '')
  } catch (e) {
    lỗi.value = `không tải được: ${(e as Error).message}`
  } finally {
    đang_tải.value = false
  }
})
// Đếm ngược tới mùng 1 tháng giêng âm lịch gần nhất (tính từ hôm nay)
const đếm_ngược_tết = computed(() => {
  const hôm_nay = lấy_hôm_nay()
  for (let cộng = 0; cộng <= 400; cộng++) {
    const âm = ngày_âm_lịch(hôm_nay + cộng * MILI_GIÂY_MỖI_NGÀY)
    if (âm.ngày === 1 && âm.tháng === 1 && !âm.nhuận) {
      return {
        nhãn: cộng === 0 ? 'hôm nay là mùng 1 Tết' : `còn ${cộng} ngày nữa tới Tết`,
      }
    }
  }
  return { nhãn: '' }
})
</script>

<template>
  <div :style="{ padding: '12px', fontSize: '19px' }">
    <h3>Loto - {{ đếm_ngược_tết.nhãn }}</h3>

    <div v-if="đang_tải">Đang tải...</div>
    <div v-else-if="lỗi" :style="{ color: '#dc2626' }">{{ lỗi }}</div>

    <template v-else>
      <div>
        <select v-model="lựa_chọn">
          <option v-for="mục in CÁC_LỰA_CHỌN" :key="mục.giá_trị" :value="mục.giá_trị">
            {{ mục.nhãn }}
          </option>
        </select>
        năm
        <select v-model="năm_lọc">
          <option value="">tất cả</option>
          <option v-for="năm in các_năm" :key="năm" :value="năm">{{ năm }}</option>
        </select>
      </div>
      <!-- cuộn xuống quá hàng chọn ở trên thì hiện hộp nhỏ cố định góc trên bên phải để đổi option / năm ngay -->
      <div
        v-if="đã_cuộn_xuống"
        :style="{
          position: 'fixed',
          top: '8px',
          right: '8px',
          zIndex: 10,
          background: 'Canvas',
          color: 'CanvasText',
          border: '1px solid rgba(128, 128, 128, 0.5)',
          borderRadius: '6px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
          padding: '4px 6px',
          fontSize: '17px',
        }"
      >
        <select v-model="lựa_chọn">
          <option v-for="mục in CÁC_LỰA_CHỌN" :key="mục.giá_trị" :value="mục.giá_trị">
            {{ mục.nhãn_ngắn }}
          </option>
        </select>
        <select v-model="năm_lọc" :style="{ marginLeft: '4px' }">
          <option value="">tất cả năm</option>
          <option v-for="năm in các_năm" :key="năm" :value="năm">{{ năm }}</option>
        </select>
        <button :style="{ marginLeft: '4px' }" title="lên đầu trang" @click="lên_đầu_trang">
          ↑
        </button>
      </div>

      <template v-if="lựa_chọn === 'cần_mua'">
        <div :style="{ marginTop: '6px' }">
          <template v-if="xem_năm_khác_cần_mua">xem cả năm {{ năm_lọc }}</template>
          <template v-else>
            số ngày hiển thị
            <select v-model="số_ngày_hiển_thị">
              <option v-for="số in SỐ_NGÀY_HIỂN_THỊ" :key="số" :value="số">
                {{ số === 'tất_cả' ? 'tất cả (từ đầu năm)' : số }}
              </option>
            </select>
          </template>
          , lọc thứ
          <select v-model="thứ_lọc_cần_mua">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc số cuối
          <input
            v-model="số_cuối_lọc"
            inputmode="numeric"
            placeholder="vd 03"
            :style="{ width: '70px' }"
          />
          , giải
          <select v-model="giải_lọc">
            <option value="">tất cả</option>
            <option v-for="(tên, i) in TÊN_CÁC_GIẢI" :key="i" :value="i">{{ tên }}</option>
          </select>
          <button v-if="số_cuối_lọc" :style="{ marginLeft: '6px' }" @click="số_cuối_lọc = ''">
            bỏ lọc
          </button>
          <template v-if="số_cuối_đã_nhập">
            ({{ số_cần_mua_đã_lọc.length }} ngày,
            {{ số_cần_mua_đã_lọc.reduce((t, ngày) => t + ngày.các_dòng_đài.length, 0) }} dòng đài)
          </template>
        </div>
        <div :style="{ marginTop: '6px' }">
          xuất dữ liệu (ngày, số từng cách và số trúng, mai hoa, cát hung):
          <span
            v-for="định_dạng in ['csv', 'json'] as const"
            :key="định_dạng"
            :style="{ whiteSpace: 'nowrap' }"
          >
            <button
              :style="{ marginLeft: '6px' }"
              @click="xuất_dữ_liệu('đang_hiển_thị', định_dạng)"
            >
              {{ định_dạng.toUpperCase() }} các ngày đang hiển thị
            </button>
            <button :style="{ marginLeft: '6px' }" @click="xuất_dữ_liệu('tất_cả', định_dạng)">
              {{ định_dạng.toUpperCase() }} tất cả ({{ lô_2_con_theo_ngày.size }} ngày)
            </button>
          </span>
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc mai hoa
          <label
            v-for="nhãn in CÁC_NHÃN_CÁT_HUNG"
            :key="nhãn"
            :style="{ marginLeft: '8px', whiteSpace: 'nowrap' }"
          >
            <input v-model="nhãn_cát_hung_được_chọn" type="checkbox" :value="nhãn" />
            {{ nhãn }}
          </label>
          <template v-if="nhãn_cát_hung_được_chọn.length < CÁC_NHÃN_CÁT_HUNG.length">
            ({{ số_cần_mua_đã_lọc.length }} ngày)
          </template>
        </div>
        <div :style="{ marginTop: '4px' }">
          số mai hoa theo nhãn (ngày gạch dưới / ngày có kết quả / số lô):
          <span
            v-for="mục in mai_hoa_theo_nhãn"
            :key="mục.nhãn"
            :style="{ marginLeft: '10px', whiteSpace: 'nowrap' }"
          >
            <b>{{ mục.nhãn }}</b> {{ mục.ngày }} / {{ mục.số_ngày }} / {{ mục.lô }}
          </span>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '20px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['Ngày', 'Đài', ...TÊN_CÁC_GIẢI]"
                  :key="tên"
                  :style="{ textAlign: 'left', padding: '2px 12px', whiteSpace: 'nowrap' }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <!-- mỗi ngày chia theo đài: mỗi đài 1 dòng, cột Ngày gộp chung; mỗi ô giải hiện kết quả thật của đài -->
              <template v-for="ngày in số_cần_mua_đã_lọc" :key="ngày.ngày">
                <tr
                  v-for="(đài, vị_trí_đài) in ngày.các_dòng_đài.length ? ngày.các_dòng_đài : [null]"
                  :key="đài?.đài ?? ''"
                  :style="{
                    borderTop:
                      vị_trí_đài === 0
                        ? '1px solid currentColor'
                        : '1px dashed rgba(128, 128, 128, 0.5)',
                  }"
                >
                  <td
                    v-if="vị_trí_đài === 0"
                    :rowspan="Math.max(1, ngày.các_dòng_đài.length)"
                    :style="{
                      padding: '4px 12px',
                      whiteSpace: 'nowrap',
                      verticalAlign: 'top',
                      color: ngày.nhãn === 'Hôm nay' ? '#16a34a' : 'inherit',
                    }"
                  >
                    {{ ngày.ngày }} ({{ tên_thứ(ngày.thời_điểm) }})
                    <!-- tìm số trong các giải của ngày này: số có đuôi trùng thì tô vàng -->
                    <div v-if="ngày.các_dòng_đài.length" :style="{ margin: '4px 0' }">
                      <input
                        v-model="tìm_số_theo_ngày[ngày.ngày]"
                        inputmode="numeric"
                        placeholder="tìm số"
                        :style="{ width: '90px', fontSize: '17px' }"
                      />
                      <template v-if="số_tìm_của_ngày(ngày.ngày)">
                        <span
                          :style="{
                            marginLeft: '6px',
                            fontSize: '17px',
                            color: số_lần_khớp_tìm(ngày) ? MÀU_KẾT_QUẢ : '#dc2626',
                          }"
                        >
                          {{ số_lần_khớp_tìm(ngày) ? `${số_lần_khớp_tìm(ngày)} số` : 'không có' }}
                        </span>
                        <button
                          :style="{ marginLeft: '4px' }"
                          @click="tìm_số_theo_ngày[ngày.ngày] = ''"
                        >
                          ×
                        </button>
                      </template>
                    </div>
                    <div
                      v-for="âm in [ngày_âm_lịch(ngày.thời_điểm)]"
                      :key="âm.tháng"
                      :style="{ fontSize: '16px', opacity: 0.75 }"
                    >
                      âm lịch: {{ String(âm.ngày).padStart(2, '0') }}/{{
                        String(âm.tháng).padStart(2, '0')
                      }}/{{ âm.năm }}{{ âm.nhuận ? ' (tháng nhuận)' : '' }} - năm
                      {{ âm.can_chi_năm }}
                    </div>
                    <div v-if="ngày.nhãn">
                      <b>{{ ngày.nhãn }}</b>
                    </div>
                    <div :style="{ fontSize: '19px' }">
                      {{ thông_tin_ngày(ngày.thời_điểm).can_chi }}
                      <div v-for="cách in thông_tin_ngày(ngày.thời_điểm).các_cách" :key="cách.tên">
                        {{ cách.tên }} ({{ cách.hành }}):
                        <template
                          v-for="(số, vị_trí_số) in [...cách.số_tương_sinh, ...cách.số_tương_trợ]"
                          :key="số"
                        >
                          <!-- 2 số đầu (tương sinh) là số chính; 2 số sau (tương trợ) là số phụ: nhỏ và mờ -->
                          <span :style="kiểu_số_của_ngày(số, vị_trí_số, ngày, cách)">{{ số }}</span
                          ><span :style="{ fontSize: '15px', opacity: vị_trí_số < 2 ? 0.8 : 0.5 }">
                            ({{ can_của_số(số) }})</span
                          >{{ ' ' }}
                        </template>
                      </div>
                    </div>
                    <div
                      v-for="quẻ in [bát_quái_ngày(ngày.thời_điểm)]"
                      :key="quẻ.mai_hoa.số"
                      :style="{ fontSize: '16px' }"
                    >
                      bát quái theo chi: {{ quẻ.theo_chi.quẻ.tên }} ({{ quẻ.theo_chi.quẻ.hành }}) →
                      <b>{{ quẻ.theo_chi.số }}</b
                      ><br />
                      bát quái theo can: {{ quẻ.theo_can.quẻ.tên }} ({{ quẻ.theo_can.quẻ.hành }}) →
                      <b>{{ quẻ.theo_can.số }}</b
                      ><br />
                      mai hoa: {{ quẻ.mai_hoa.thượng.tên }} / {{ quẻ.mai_hoa.hạ.tên }}, hào động
                      {{ quẻ.mai_hoa.hào_động }} →
                      <b
                        :style="{
                          textDecoration: lô_2_con_theo_ngày.get(ngày.ngày)?.lô.has(quẻ.mai_hoa.số)
                            ? 'underline'
                            : 'none',
                        }"
                        >{{ quẻ.mai_hoa.số }}</b
                      ><br />
                      thể {{ quẻ.mai_hoa.thể.tên }} ({{ quẻ.mai_hoa.thể.hành }}) – dụng
                      {{ quẻ.mai_hoa.dụng.tên }} ({{ quẻ.mai_hoa.dụng.hành }}):
                      <b
                        :style="{
                          color:
                            quẻ.mai_hoa.cát_hung === 'Đại cát' || quẻ.mai_hoa.cát_hung === 'Cát'
                              ? MÀU_KẾT_QUẢ
                              : '#dc2626',
                        }"
                        >{{ quẻ.mai_hoa.cát_hung }}</b
                      >
                    </div>
                  </td>
                  <td
                    v-if="!đài"
                    colspan="10"
                    :style="{ padding: '4px 12px', verticalAlign: 'top' }"
                  >
                    Chưa có kết quả ngày {{ ngày.ngày }}
                  </td>
                  <template v-else>
                    <td
                      :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                    >
                      {{ tên_đài(đài.đài) }}
                    </td>
                    <td
                      v-for="(ô, i) in các_ô_của_dòng(đài)"
                      :key="i"
                      :style="{ padding: '4px 12px', fontWeight: 'bold', verticalAlign: 'top' }"
                    >
                      <!-- mỗi số 1 dòng để bảng không quá rộng -->
                      <div v-for="(số, j) in ô" :key="j">
                        <span :style="kiểu_số(số, i, ngày.ngày)">{{ số }}</span>
                      </div>
                      <template v-if="ô.length === 0">—</template>
                    </td>
                  </template>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'bảng_tổng_hợp'">
        <div :style="{ marginTop: '6px' }">
          <span
            v-for="bộ_lọc in BỘ_LỌC_BẢNG"
            :key="bộ_lọc.khóa"
            :style="{ marginRight: '12px', whiteSpace: 'nowrap', display: 'inline-block' }"
          >
            {{ bộ_lọc.nhãn }}
            <select v-model="lọc_bảng[bộ_lọc.khóa]">
              <option value="">tất cả</option>
              <option
                v-for="[giá_trị, số_ngày] in lựa_chọn_lọc_bảng[bộ_lọc.khóa]"
                :key="giá_trị"
                :value="giá_trị"
              >
                {{ giá_trị }} ({{ số_ngày }} ngày)
              </option>
            </select>
          </span>
          <button
            v-if="BỘ_LỌC_BẢNG.some(({ khóa }) => lọc_bảng[khóa])"
            @click="BỘ_LỌC_BẢNG.forEach(({ khóa }) => (lọc_bảng[khóa] = ''))"
          >
            bỏ lọc
          </button>
          {{ dòng_bảng.length }} / {{ dữ_liệu_bảng.length }} ngày
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '17px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in CỘT_CSV"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 8px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="d in dòng_bảng" :key="d.ngày">
                <td
                  v-for="(ô, i) in dòng_csv(d)"
                  :key="i"
                  :style="{
                    padding: '2px 8px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.2)',
                  }"
                >
                  {{ ô }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'dự_đoán_số_chục'">
        <div :style="{ marginTop: '6px' }">
          Số chục dự đoán = số chục có nhiều số (00–99) không ra nhất trong lô 2 con của ngày hôm
          qua.
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc cát hung (hôm qua → hôm nay)
          <select v-model="cặp_lọc_dự_đoán">
            <option value="">tất cả ({{ bảng_dự_đoán.length }} ngày)</option>
            <option
              v-for="mục in lựa_chọn_cặp_dự_đoán"
              :key="mục.cặp"
              :value="mục.cặp"
              :disabled="mục.số_ngày === 0"
            >
              {{ mục.cặp }} ({{ mục.số_ngày }} ngày)
            </option>
          </select>
          <button
            v-if="cặp_lọc_dự_đoán"
            :style="{ marginLeft: '6px' }"
            @click="cặp_lọc_dự_đoán = ''"
          >
            bỏ lọc
          </button>
          <span v-if="cặp_lọc_dự_đoán" :style="{ marginLeft: '6px' }">
            (<span :style="{ background: NỀN_NGÀY_TRƯỚC, padding: '0 6px' }">nền xám</span> = ngày
            trước đó)
          </span>
        </div>
        <div v-if="tổng_hợp_dự_đoán.số_ngày" :style="{ marginTop: '4px' }">
          có số trùng:
          <b>{{ tổng_hợp_dự_đoán.ngày_trúng }} / {{ tổng_hợp_dự_đoán.số_ngày }}</b> ngày ({{
            ((tổng_hợp_dự_đoán.ngày_trúng / tổng_hợp_dự_đoán.số_ngày) * 100).toFixed(1)
          }}%),
          <span :style="{ opacity: 0.7 }">
            mức ngẫu nhiên khoảng {{ tổng_hợp_dự_đoán.ngẫu_nhiên.toFixed(1) }} ngày ({{
              ((tổng_hợp_dự_đoán.ngẫu_nhiên / tổng_hợp_dự_đoán.số_ngày) * 100).toFixed(1)
            }}%)
          </span>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'Ngày',
                    'Kết quả giải 8 / 2 số cuối giải đặc biệt',
                    'Giải 8 − đặc biệt',
                    'Cát hung (mai hoa)',
                  ]"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 12px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in bảng_dự_đoán_hiển_thị"
                :key="dòng.ngày"
                :style="{
                  borderBottom: '1px solid rgba(128, 128, 128, 0.3)',
                  background: dòng.là_ngày_trước ? NỀN_NGÀY_TRƯỚC : 'transparent',
                }"
              >
                <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                </td>
                <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  <template v-if="dòng.các_đài.length">
                    <div v-for="đài in dòng.các_đài" :key="đài.đài">
                      <span :style="{ display: 'inline-block', minWidth: '190px' }">{{
                        tên_đài(đài.đài)
                      }}</span>
                      <template v-for="(số, j) in đài.số" :key="j">
                        {{ số }}{{ j < đài.số.length - 1 ? ' / ' : '' }}
                      </template>
                    </div>
                  </template>
                  <span v-else :style="{ opacity: 0.6 }">chưa có kết quả</span>
                </td>
                <!-- mỗi đài 1 dòng, cùng hàng với kết quả của đài đó -->
                <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  <div v-for="đài in dòng.các_đài" :key="đài.đài">
                    <template v-if="đài.hiệu">
                      <b>{{ đài.hiệu.giá_trị }}</b>
                      <span
                        v-if="đài.hiệu.chi_tiết.includes('+')"
                        :style="{ fontSize: '16px', opacity: 0.6 }"
                      >
                        ({{ đài.hiệu.chi_tiết }})</span
                      >
                    </template>
                    <template v-else>—</template>
                  </div>
                </td>
                <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  <b
                    :style="{
                      color:
                        dòng.mai_hoa.cát_hung === 'Đại cát' || dòng.mai_hoa.cát_hung === 'Cát'
                          ? MÀU_KẾT_QUẢ
                          : '#dc2626',
                    }"
                    >{{ dòng.mai_hoa.cát_hung }}</b
                  >
                  <span :style="{ fontSize: '16px', opacity: 0.6 }">
                    ({{ dòng.mai_hoa.thượng.tên }}/{{ dòng.mai_hoa.hạ.tên }} hào
                    {{ dòng.mai_hoa.hào_động }})</span
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'số_ba_con'">
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <select v-model="thứ_lọc_ba_con">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          , giải
          <select v-model="giải_lọc_ba_con">
            <option value="tất_cả">tất cả các giải</option>
            <option value="đầu_đuôi">đầu giải 7 + đuôi giải đặc biệt 3 số</option>
          </select>
          , có số 3 con giống nhau:
          <b>{{ bảng_ba_con.filter((dòng) => dòng.có_số).length }} / {{ bảng_ba_con.length }}</b>
          ngày
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['Ngày', 'Đài 1', 'Đài 2', 'Đài 3', 'Đài 4']"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 12px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in bảng_ba_con"
                :key="dòng.ngày"
                :style="{ borderBottom: '1px solid rgba(128, 128, 128, 0.3)' }"
              >
                <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                </td>
                <!-- mỗi đài 1 cột: tên đài nhỏ, rồi các số 3 con giống nhau hoặc "-"; ngày ít đài thì ô trống -->
                <td
                  v-for="i in SỐ_CỘT_ĐÀI_BA_CON"
                  :key="i"
                  :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }"
                >
                  <template v-if="dòng.các_đài[i - 1]">
                    <span
                      :style="{
                        display: 'inline-block',
                        marginRight: '8px',
                        fontSize: '16px',
                        opacity: 0.6,
                      }"
                      >{{ tên_đài(dòng.các_đài[i - 1].đài) }}</span
                    >
                    <template v-if="dòng.các_đài[i - 1].các_số.length">
                      <span
                        v-for="(mục, k) in dòng.các_đài[i - 1].các_số"
                        :key="k"
                        :style="{ marginRight: '10px' }"
                      >
                        <b>{{ mục.số }}</b>
                        <span v-if="mục.giải" :style="{ fontSize: '16px', opacity: 0.6 }">
                          {{ mục.giải }}</span
                        >
                      </span>
                    </template>
                    <template v-else>-</template>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'hàng_chục'">
        <div :style="{ marginTop: '6px' }">
          hàng chục
          <select v-model="hàng_chục_chọn">
            <option v-for="c in 10" :key="c" :value="c - 1">{{ c - 1 }}x</option>
          </select>
          , đài
          <select v-model="đài_lọc_hàng_chục">
            <option value="">tất cả</option>
            <option v-for="mã in các_đài_hàng_chục" :key="mã" :value="mã">
              {{ tên_đài(mã) }}
            </option>
          </select>
          , {{ bảng_hàng_chục.length }} ngày,
          {{
            bảng_hàng_chục.reduce((t, dòng) => t + dòng.các_số.reduce((s, [, n]) => s + n, 0), 0)
          }}
          lần ra
        </div>
        <div :style="{ marginTop: '6px' }">
          tìm số
          <input
            v-model="số_tìm_hàng_chục"
            inputmode="numeric"
            maxlength="2"
            placeholder="vd 12"
            :style="{ width: '70px' }"
          />
          <button
            v-if="số_tìm_hàng_chục"
            :style="{ marginLeft: '6px' }"
            @click="số_tìm_hàng_chục = ''"
          >
            bỏ tìm
          </button>
          <template v-if="số_tìm_hai_con">
            : ra
            <b>{{
              bảng_hàng_chục.filter((dòng) => khoảng_cách_số_tìm(dòng.thời_điểm) !== undefined)
                .length
            }}</b>
            ngày
            <template v-if="khoảng_cách_trung_bình !== undefined">
              , khoảng cách trung bình
              <b>{{ khoảng_cách_trung_bình }} ngày ({{ hiện_tuần(khoảng_cách_trung_bình) }})</b>
            </template>
          </template>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'Ngày',
                    `Các số ${hàng_chục_chọn}x`,
                    ...(số_tìm_hai_con ? [`Khoảng cách ${số_tìm_hai_con} ra lại`] : []),
                  ]"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 12px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in bảng_hàng_chục"
                :key="dòng.ngày"
                :style="{ borderBottom: '1px solid rgba(128, 128, 128, 0.3)' }"
              >
                <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                </td>
                <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                  <template v-if="dòng.các_số.length">
                    <span
                      v-for="[số, lần] in dòng.các_số"
                      :key="số"
                      :style="{ marginRight: '12px' }"
                    >
                      <b :style="số === số_tìm_hai_con ? kiểu_tô_vàng : {}">{{ số }}</b
                      ><span v-if="lần > 1" :style="{ fontSize: '16px', opacity: 0.6 }"
                        >×{{ lần }}</span
                      >
                    </span>
                  </template>
                  <template v-else>-</template>
                </td>
                <!-- khoảng cách từ lần ra trước của số tìm; chỉ điền ở ngày số đó ra -->
                <td v-if="số_tìm_hai_con" :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                  <template v-for="k in [khoảng_cách_số_tìm(dòng.thời_điểm)]" :key="String(k)">
                    <template v-if="typeof k === 'number'">
                      <b>{{ hiện_tuần(k) }}</b>
                      <span :style="{ fontSize: '16px', opacity: 0.6 }"> ({{ k }} ngày)</span>
                    </template>
                    <span v-else-if="k === null" :style="{ opacity: 0.6 }">lần đầu có dữ liệu</span>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'đếm_hàng_chục'">
        <div :style="{ marginTop: '6px' }">
          đài
          <select v-model="đài_lọc_đếm_chục">
            <option value="">tất cả</option>
            <option v-for="mã in các_đài_hàng_chục" :key="mã" :value="mã">
              {{ tên_đài(mã) }}
            </option>
          </select>
          , {{ bảng_đếm_chục.length }} ngày. Mỗi ô = số lô của hàng chục đó trong ngày (vd 06, 07 →
          0x = 2); số nhiều nhất của ngày in đậm, 0 để mờ.
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="(tên, i) in [
                    'Ngày',
                    'Kết quả giải 8 / 2 số cuối giải đặc biệt',
                    ...Array.from({ length: 10 }, (_, c) => `${c}x`),
                    'Tổng',
                  ]"
                  :key="tên"
                  :style="{
                    padding: '2px 10px',
                    whiteSpace: 'nowrap',
                    textAlign: i <= 1 ? 'left' : 'right',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
              <!-- dòng trung bình mỗi ngày của từng hàng chục -->
              <tr :style="{ fontSize: '16px', opacity: 0.75 }">
                <td :style="{ padding: '2px 10px', whiteSpace: 'nowrap' }">trung bình</td>
                <td></td>
                <td
                  v-for="(tb, c) in trung_bình_đếm_chục"
                  :key="c"
                  :style="{ padding: '2px 10px', whiteSpace: 'nowrap', textAlign: 'right' }"
                >
                  {{ tb.toFixed(1).replace('.', ',') }}
                </td>
                <td :style="{ padding: '2px 10px', whiteSpace: 'nowrap', textAlign: 'right' }">
                  {{
                    trung_bình_đếm_chục
                      .reduce((t, tb) => t + tb, 0)
                      .toFixed(1)
                      .replace('.', ',')
                  }}
                </td>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in bảng_đếm_chục"
                :key="dòng.ngày"
                :style="{ borderTop: '1px solid rgba(128, 128, 128, 0.3)', verticalAlign: 'top' }"
              >
                <td :style="{ padding: '2px 10px', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                </td>
                <!-- mỗi đài 1 dòng: tên đài, giải 8 / 2 số cuối giải đặc biệt -->
                <td :style="{ padding: '2px 10px', whiteSpace: 'nowrap' }">
                  <div v-for="đài in dòng.các_đài" :key="đài.đài">
                    <span :style="{ display: 'inline-block', minWidth: '190px' }">{{
                      tên_đài(đài.đài)
                    }}</span>
                    <template v-for="(số, j) in đài.số" :key="j">
                      {{ số }}{{ j < đài.số.length - 1 ? ' / ' : '' }}
                    </template>
                  </div>
                </td>
                <td
                  v-for="(n, c) in dòng.đếm"
                  :key="c"
                  :style="{
                    padding: '2px 10px',
                    whiteSpace: 'nowrap',
                    textAlign: 'right',
                    fontWeight: n === dòng.nhiều_nhất && n > 0 ? 'bold' : 'normal',
                    color: n === dòng.nhiều_nhất && n > 0 ? MÀU_KẾT_QUẢ : 'inherit',
                    opacity: n === 0 ? 0.35 : 1,
                  }"
                >
                  {{ n }}
                </td>
                <td
                  :style="{
                    padding: '2px 10px',
                    whiteSpace: 'nowrap',
                    textAlign: 'right',
                    opacity: 0.7,
                  }"
                >
                  {{ dòng.tổng }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'bộ_đuôi'">
        <div :style="{ marginTop: '6px' }">
          bộ
          <select v-model="bộ_đuôi_lọc">
            <option value="">tất cả</option>
            <option v-for="đuôi in 10" :key="đuôi" :value="đuôi - 1">
              {{ tên_bộ_đuôi(đuôi - 1) }}
            </option>
          </select>
          , {{ bảng_bộ_đuôi.length }} ngày
          <template v-if="bộ_đuôi_lọc !== ''">
            , có ra số của bộ: <b>{{ số_ngày_có_bộ }}</b> ngày
          </template>
          . Số ra nhiều lần trong ngày ghi kèm số lần.
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['Ngày', ...các_bộ_đuôi_hiển_thị.map(tên_bộ_đuôi)]"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 10px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in bảng_bộ_đuôi"
                :key="dòng.ngày"
                :style="{ borderTop: '1px solid rgba(128, 128, 128, 0.3)' }"
              >
                <td :style="{ padding: '2px 10px', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                </td>
                <!-- mỗi bộ 1 ô: các số của bộ đã ra trong ngày, hoặc "-" -->
                <td
                  v-for="đuôi in các_bộ_đuôi_hiển_thị"
                  :key="đuôi"
                  :style="{
                    padding: '2px 10px',
                    whiteSpace: 'nowrap',
                    borderLeft: '1px solid rgba(128, 128, 128, 0.2)',
                  }"
                >
                  <template v-if="dòng.theo_bộ[đuôi].length">
                    <span
                      v-for="[số, lần] in dòng.theo_bộ[đuôi]"
                      :key="số"
                      :style="{ marginRight: '8px' }"
                    >
                      <b>{{ số }}</b
                      ><span v-if="lần > 1" :style="{ fontSize: '16px', opacity: 0.6 }"
                        >×{{ lần }}</span
                      >
                    </span>
                  </template>
                  <span v-else :style="{ opacity: 0.4 }">-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'thống_kê_cát_hung'">
        <!-- thống kê lời lỗ theo cặp cát hung hôm qua → hôm nay, mỗi năm 1 cột -->
        <div :style="{ marginTop: '6px' }">
          <b>Mua theo cát hung có lời không?</b> Gom các ngày theo cát hung của hôm qua và hôm nay
          (vd hôm qua Hung, hôm nay Cát), rồi xem nếu những ngày đó đều mua thì lời hay lỗ.
          <ul :style="{ margin: '4px 0', paddingLeft: '20px' }">
            <li>
              Cách mua: mỗi số mua bao lô ở tất cả các đài trong ngày. Mỗi đài tốn
              {{ GIÁ_MỖI_SỐ_MỖI_ĐÀI }} + {{ PHÍ_THÊM * 100 }}% =
              {{ VỐN_MỖI_SỐ_MỖI_ĐÀI.toLocaleString('vi-VN') }}, số đó ra 1 lần được
              {{ TIỀN_MỖI_LẦN_RA }}.
            </li>
            <li>
              Mỗi ô có 3 số, vd <b>26 · 101% · 73%</b> nghĩa là: có 26 ngày như vậy; mua số mai hoa
              thì bỏ 100 thu về 101 (lời); mua 3 số chính (nạp âm, địa chi, thiên can) thì bỏ 100
              thu về 73 (lỗ).
            </li>
            <li>
              <span :style="{ color: MÀU_KẾT_QUẢ }">Xanh</span> = lời (từ 100% trở lên),
              <span :style="{ color: '#dc2626' }">đỏ</span> = lỗ.
            </li>
          </ul>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '4px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '17px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['Hôm qua → hôm nay', ...thống_kê_cát_hung.các_cột]"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 12px',
                    whiteSpace: 'nowrap',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
              <!-- tên 3 số trong mỗi ô, cùng độ rộng với các số bên dưới -->
              <tr :style="{ opacity: 0.7 }">
                <th :style="{ borderBottom: '1px solid rgba(128, 128, 128, 0.5)' }"></th>
                <th
                  v-for="cột in thống_kê_cát_hung.các_cột"
                  :key="cột"
                  :style="{
                    textAlign: 'left',
                    padding: '0 12px 2px',
                    whiteSpace: 'nowrap',
                    fontWeight: 'normal',
                    fontSize: '17px',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  <span :style="{ display: 'inline-block', minWidth: '3em' }"
                    ><small>ngày</small></span
                  ><span :style="{ display: 'inline-block', minWidth: '4.5em' }"
                    ><small>mai hoa</small></span
                  ><small>3 số chính</small>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in thống_kê_cát_hung.các_dòng"
                :key="dòng.cặp"
                :style="{
                  borderBottom: '1px solid rgba(128, 128, 128, 0.3)',
                  fontWeight: dòng.cặp === 'Tất cả các ngày' ? 'bold' : 'normal',
                }"
              >
                <!-- tô màu từng nhãn: Đại cát, Cát xanh; Hao, Hung đỏ -->
                <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                  <template v-if="dòng.cặp.includes(' → ')">
                    <template v-for="(nhãn, k) in dòng.cặp.split(' → ')" :key="k">
                      <span v-if="k" :style="{ opacity: 0.6 }"> → </span>
                      <span
                        :style="{
                          color: nhãn === 'Đại cát' || nhãn === 'Cát' ? MÀU_KẾT_QUẢ : '#dc2626',
                        }"
                        >{{ nhãn }}</span
                      >
                    </template>
                  </template>
                  <template v-else>{{ dòng.cặp }}</template>
                </td>
                <td
                  v-for="(ô, j) in dòng.các_ô"
                  :key="j"
                  :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }"
                >
                  <template v-if="ô">
                    <span :style="{ display: 'inline-block', minWidth: '3em', opacity: 0.7 }">{{
                      ô.ngày
                    }}</span>
                    <span
                      v-for="([thu, vốn], k) in [
                        [ô.thu_mai_hoa, ô.vốn_mai_hoa],
                        [ô.thu_chính, ô.vốn_chính],
                      ]"
                      :key="k"
                      :style="{
                        display: 'inline-block',
                        minWidth: '4.5em',
                        color: phần_trăm_thu(thu, vốn) >= 100 ? MÀU_KẾT_QUẢ : '#dc2626',
                      }"
                      >{{ phần_trăm_thu(thu, vốn) }}%</span
                    >
                  </template>
                  <span v-else :style="{ opacity: 0.4 }">–</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else>
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <select v-model="thứ_lọc_dữ_liệu">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          , {{ các_hàng.length }} dòng
        </div>
        <table
          :style="{
            marginTop: '8px',
            borderCollapse: 'collapse',
            fontFamily: 'monospace',
            fontSize: '19px',
          }"
        >
          <thead>
            <tr>
              <th :style="{ textAlign: 'left', padding: '2px 12px 2px 0' }">Tỉnh</th>
              <th :style="{ textAlign: 'left', padding: '2px 12px' }">Ngày</th>
              <th :style="{ textAlign: 'left', padding: '2px 0 2px 12px' }">Kết quả</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(hàng, i) in các_hàng" :key="i">
              <!-- đường màu bên trái: các dòng cùng ngày cùng 1 màu, đổi màu khi sang ngày khác -->
              <td
                :style="{
                  padding: '2px 12px 2px 8px',
                  borderLeft: `5px solid ${MÀU_NHÓM_NGÀY[nhóm_ngày_của_hàng[i] % MÀU_NHÓM_NGÀY.length]}`,
                }"
              >
                {{ tên_đài(hàng[0]) }}
              </td>
              <td :style="{ padding: '2px 12px' }">{{ hàng[1] }}</td>
              <td :style="{ padding: '2px 0 2px 12px' }">{{ hàng[2] }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </template>
  </div>
</template>
