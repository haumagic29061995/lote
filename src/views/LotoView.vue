<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { TÊN_ĐÀI_XSMN, ĐÀI_CHÍNH_THEO_THỨ, ngày_xuất_hành } from '@/constants/lote'
import { tách_csv, tìm_các_tab_năm } from '@/composables/loto'
import {
  bát_quái_ngày,
  can_của_số,
  ngày_âm_lịch,
  thần_số_ngày,
  TÊN_12_TRỰC,
  thông_tin_ngày,
  trực_ngày,
} from '@/composables/canchi'

// Dữ liệu CSV: Tỉnh | Ngày (DD/MM/YYYY) | Kết quả (18 số cách nhau bằng dấu cách)
const tất_cả_hàng = ref<string[][]>([]) // dữ liệu của mọi năm gộp lại
const năm_lọc = ref('') // '' = tất cả các năm
const đang_tải = ref(true)
const lỗi = ref('')

type Lựa_Chọn =
  | 'home'
  | 'cần_mua'
  | 'bảng_tổng_hợp'
  | 'tổng_giải'
  | 'số_lô'
  | 'lô_âm_lịch'
  | 'lô_nhiều_nhất'
  | 'dữ_liệu_gốc'
const lựa_chọn = ref<Lựa_Chọn>('home')
// nhãn đầy đủ cho ô chọn ở đầu trang, nhãn ngắn cho hộp nhỏ cố định khi cuộn xuống
const CÁC_LỰA_CHỌN: { giá_trị: Lựa_Chọn; nhãn: string; nhãn_ngắn: string }[] = [
  { giá_trị: 'home', nhãn: 'Home', nhãn_ngắn: 'Home' },
  {
    giá_trị: 'cần_mua',
    nhãn: '0. Số cần mua: giải 8, giải 7, giải đặc biệt (hôm nay, ngày mai, ngày mốt)',
    nhãn_ngắn: '0. Số cần mua',
  },
  {
    giá_trị: 'bảng_tổng_hợp',
    nhãn: '1. Bảng tổng hợp và dự đoán từ ngày hôm qua, lọc theo nạp âm, thiên can, địa chi, mai hoa, cát hung, bát quái can / chi',
    nhãn_ngắn: '1. Bảng tổng hợp',
  },
  {
    giá_trị: 'tổng_giải',
    nhãn: '2. Tổng mỗi cột kết quả theo chiều dọc (cộng các đài trong ngày), thần số học của ngày',
    nhãn_ngắn: '2. Tổng mỗi cột',
  },
  {
    giá_trị: 'lô_âm_lịch',
    nhãn: '3. Xem lô theo ngày âm lịch: các số có lô mỗi ngày, xếp từ ít tới nhiều',
    nhãn_ngắn: '3. Lô theo ngày âm lịch',
  },
  {
    giá_trị: 'số_lô',
    nhãn: '4. Chọn số 00–99, xem số đó có bao nhiêu lô mỗi ngày (theo tuần, chủ nhật → thứ 7)',
    nhãn_ngắn: '4. Số lô theo ngày',
  },
  {
    giá_trị: 'lô_nhiều_nhất',
    nhãn: '5. Các số ra nhiều lô nhất (tổng số lô của từng số 00–99)',
    nhãn_ngắn: '5. Số ra nhiều lô nhất',
  },
  { giá_trị: 'dữ_liệu_gốc', nhãn: 'Dữ liệu gốc', nhãn_ngắn: 'Dữ liệu gốc' },
]
const NỀN_TRANG = '#010010'
// Cỡ chữ: phóng to/thu nhỏ cả trang (zoom) vì nhiều chỗ đặt cỡ chữ cố định; nhớ lựa chọn trong localStorage
const CÁC_CỠ_CHỮ = [30, 50, 70, 80, 90, 100, 110, 125, 150, 175, 200]
const cỡ_chữ = ref(Number(localStorage.getItem('loto_cỡ_chữ')) || 100)
watch(cỡ_chữ, (giá_trị) => localStorage.setItem('loto_cỡ_chữ', String(giá_trị)))
// Cuộn xuống quá hàng chọn option ở đầu trang thì hiện hộp chọn nhỏ cố định ở góc trên
const đã_cuộn_xuống = ref(false)
const theo_dõi_cuộn = () => (đã_cuộn_xuống.value = window.scrollY > 80)
const lên_đầu_trang = () => window.scrollTo({ top: 0, behavior: 'smooth' })
onMounted(() => window.addEventListener('scroll', theo_dõi_cuộn, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', theo_dõi_cuộn))

const lấy_năm = (hàng: string[]) => hàng[1].slice(-4) // ngày dạng DD/MM/YYYY
// Luôn có năm nay, kể cả khi sheet chưa có kết quả nào của năm nay (sáng 1/1)
const năm_nay = String(new Date().getFullYear())
const các_năm = computed(() =>
  [...new Set([...tất_cả_hàng.value.map(lấy_năm), năm_nay])].sort().reverse(),
)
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
// Đài chính của ngày (theo thời điểm UTC của ngày đó)
const là_đài_chính = (mã: string, thời_điểm: number) =>
  ĐÀI_CHÍNH_THEO_THỨ[new Date(thời_điểm).getUTCDay()] === mã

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
// thông_tin_ngày trả các cách theo thứ tự [nạp âm, địa chi, thiên can]; khi hiện thì đặt thiên can trên địa chi
// màu tên từng cách theo thứ tự hiển thị: nạp âm (tím), thiên can (xanh dương), địa chi (xanh ngọc)
const MÀU_CÁCH = ['#a855f7', '#3b82f6', '#14b8a6']
const MÀU_MAI_HOA = '#ec4899' // chữ "mai hoa" (hồng)
// 4 số của 1 cách theo thứ tự: chính, chính 2 (số còn lại của cặp tương sinh), phụ, phụ 2 (số còn lại của cặp tương trợ)
const bốn_số_của_cách = (cách: {
  số_may_mắn: string
  số_phụ_may_mắn: string
  số_tương_sinh: string[]
  số_tương_trợ: string[]
}) => {
  const còn_lại = (cặp: string[], số: string) => cặp.find((x) => x !== số) ?? số
  return [
    cách.số_may_mắn,
    còn_lại(cách.số_tương_sinh, cách.số_may_mắn),
    cách.số_phụ_may_mắn,
    còn_lại(cách.số_tương_trợ, cách.số_phụ_may_mắn),
  ]
}
const các_cách_hiển_thị = (thời_điểm: number) => {
  const [nạp_âm, địa_chi, thiên_can] = thông_tin_ngày(thời_điểm).các_cách
  return [nạp_âm, thiên_can, địa_chi]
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
const kiểu_số = (số: string, i: number, ngày: string) =>
  số_khớp(số, i) || số_khớp_tìm(số, ngày)
    ? { background: NỀN_SỐ_KHỚP, color: '#111827', padding: '0 3px', borderRadius: '3px' }
    : {}
// Đài nào có nhiều lô 2 con trùng các số can chi (nạp âm, thiên can, địa chi) của ngày nhất thì tô nền xanh lá nhạt;
// số ra nhiều lần tính nhiều lần, bằng nhau thì tô hết, không đài nào trúng thì không tô
const NỀN_ĐÀI_TRÚNG_NHIỀU = 'rgba(22, 163, 74, 0.1)'
const nền_đài = (ngày: { thời_điểm: number; các_dòng_đài: Dòng_Đài[] }, mã: string) =>
  các_đài_trúng_nhiều_nhất(ngày).has(mã) ? NỀN_ĐÀI_TRÚNG_NHIỀU : 'transparent'
const các_đài_trúng_nhiều_nhất = (ngày: { thời_điểm: number; các_dòng_đài: Dòng_Đài[] }) => {
  const số_can_chi = new Set(
    thông_tin_ngày(ngày.thời_điểm).các_cách.flatMap((cách) => [
      ...cách.số_tương_sinh,
      ...cách.số_tương_trợ,
    ]),
  )
  const điểm = ngày.các_dòng_đài.map((dòng) => ({
    đài: dòng.đài,
    lô_trúng: các_ô_của_dòng(dòng)
      .flat()
      .filter((số) => số_can_chi.has(số.slice(-2))).length,
  }))
  const lớn_nhất = Math.max(0, ...điểm.map((c) => c.lô_trúng))
  return new Set(lớn_nhất > 0 ? điểm.filter((c) => c.lô_trúng === lớn_nhất).map((c) => c.đài) : [])
}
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
// ===== Dữ liệu từng ngày để tổng hợp tỉ lệ trúng (dùng cho bảng option 1) =====
// Mỗi dòng 1 ngày đã có kết quả. "Trúng" so với lô 2 con của ngày (2 số cuối mọi giải, mọi đài), giống gạch dưới.
// Mỗi cách (nạp âm, thiên can, địa chi): 4 số, số chính, các số trúng kèm số lần, số số trúng (0–4), số lần số chính ra
const CỘT_CSV = [
  'Ngày',
  'Thứ',
  'Âm lịch',
  'Can Chi',
  'Trực',
  'Xuất hành',
  'Số đài',
  'Tập số khác nhau',
  'Tổng lô trúng',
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
  'Bát quái theo can',
  'Bát quái theo chi',
]
// Dữ liệu 1 ngày (dùng chung cho CSV và JSON); ngày chưa có kết quả vẫn có đủ can chi, số, mai hoa
// nhưng có_kết_quả = false (không có lô nên các cột trúng để trống)
// nhãn xuất hành của ngày, vd "Thiên Hầu (tốt)"; dùng cho cột và bộ lọc ở option 1
const nhãn_xuất_hành = (thời_điểm: number) => {
  const âm = ngày_âm_lịch(thời_điểm)
  const { tên, tốt } = ngày_xuất_hành(âm.ngày, âm.tháng)
  return `${tên} (${tốt ? 'tốt' : 'xấu'})`
}
// cặp cát hung hôm qua → hôm nay (16 loại), vd "Cát → Đại cát"
const cặp_cát_hung_của_ngày = (thời_điểm: number) =>
  [thời_điểm - MILI_GIÂY_MỖI_NGÀY, thời_điểm]
    .map((t) => bát_quái_ngày(t).mai_hoa.cát_hung)
    .join(' → ')
const dữ_liệu_ngày = (ngày: string) => {
  const mục = lô_2_con_theo_ngày.value.get(ngày)
  const có_kết_quả = !!mục && mục.lô.size > 0
  const thời_điểm = đổi_ngày_thành_số(ngày)
  const thông_tin = thông_tin_ngày(thời_điểm)
  const âm = ngày_âm_lịch(thời_điểm)
  const bát_quái = bát_quái_ngày(thời_điểm)
  const mai_hoa = bát_quái.mai_hoa
  const lần = (số: string) => mục?.lô.get(số) ?? 0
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
      // theo đúng vị trí của 4 số: số trúng ghi "số x lần", số không trúng ghi "-" (vd - 49x1 - 61x2)
      trúng_theo_vị_trí: bốn_số.map((số) => (lần(số) > 0 ? `${số}x${lần(số)}` : '-')),
      số_số_trúng: trúng.length,
      số_chính_ra: lần(cách.số_may_mắn),
    }
  }
  const các_cách = [theo_cách(nạp_âm), theo_cách(thiên_can), theo_cách(địa_chi)]
  // tập các số khác nhau của 12 số (xếp 00 → 99), kèm số lần ra trong ngày; tổng lô trúng = cộng số lần của cả tập
  const tập_số = [...new Set(các_cách.flatMap((cách) => cách.số))]
    .sort()
    .map((số) => ({ số, lần: lần(số) }))
  return {
    ngày,
    thứ: tên_thứ(thời_điểm),
    âm_lịch: `${âm.ngày}/${âm.tháng}/${âm.năm}${âm.nhuận ? ' nhuận' : ''}`,
    can_chi: thông_tin.can_chi,
    trực: trực_ngày(thời_điểm),
    xuất_hành: nhãn_xuất_hành(thời_điểm),
    có_kết_quả,
    số_đài: mục?.số_đài ?? 0,
    nạp_âm: các_cách[0],
    thiên_can: các_cách[1],
    địa_chi: các_cách[2],
    tập_số,
    tổng_lô_trúng: tập_số.reduce((t, { lần }) => t + lần, 0),
    mai_hoa: {
      quẻ: `${mai_hoa.thượng.tên}/${mai_hoa.hạ.tên} hào ${mai_hoa.hào_động}`,
      số: mai_hoa.số,
      ra: lần(mai_hoa.số),
      cát_hung: mai_hoa.cát_hung,
    },
    cặp_cát_hung: cặp_cát_hung_của_ngày(thời_điểm),
    // bát quái theo can / theo chi, dạng "Cấn (Thổ) → 8"
    bát_quái_can: `${bát_quái.theo_can.quẻ.tên} (${bát_quái.theo_can.quẻ.hành}) → ${bát_quái.theo_can.số}`,
    bát_quái_chi: `${bát_quái.theo_chi.quẻ.tên} (${bát_quái.theo_chi.quẻ.hành}) → ${bát_quái.theo_chi.số}`,
  }
}
type Dữ_Liệu_Ngày = NonNullable<ReturnType<typeof dữ_liệu_ngày>>
const dòng_csv = (d: Dữ_Liệu_Ngày) => [
  d.ngày,
  d.thứ,
  d.âm_lịch,
  d.can_chi,
  d.trực,
  d.xuất_hành,
  d.có_kết_quả ? d.số_đài : '',
  d.tập_số.map(({ số }) => số).join(' '),
  d.có_kết_quả ? d.tổng_lô_trúng : '',
  ...[d.nạp_âm, d.thiên_can, d.địa_chi].flatMap((cách) => [
    `${cách.tên} (${cách.hành})`,
    cách.số.join(' '),
    d.có_kết_quả ? cách.trúng_theo_vị_trí.join(' ') : '',
    d.có_kết_quả ? cách.số_số_trúng : '',
    d.có_kết_quả ? cách.số_chính_ra : '',
  ]),
  d.mai_hoa.quẻ,
  d.mai_hoa.số,
  d.có_kết_quả ? d.mai_hoa.ra : '',
  d.mai_hoa.cát_hung,
  d.bát_quái_can,
  d.bát_quái_chi,
]
// ===== Option 1: bảng tổng hợp giống file CSV, thêm các cột dự đoán từ hôm qua ở cuối =====
const CỘT_DỰ_ĐOÁN = [
  'Kết quả giải 8 / 2 số cuối giải đặc biệt',
  'Giải 8 − đặc biệt',
  'Giải 8 hôm qua → số lô ra ở các đài',
  'Tổng lô giải 8 hôm qua',
  'Số nhiều lô nhất hôm đó',
]
// Các ngày đã có kết quả của năm đang chọn (ô "năm"; "tất cả" = mọi năm đã tải), xếp theo ngày giảm dần (mới nhất ở trên)
const BỘ_LỌC_BẢNG = [
  { khóa: 'nạp_âm', nhãn: 'Nạp âm' },
  { khóa: 'thiên_can', nhãn: 'Thiên can' },
  { khóa: 'địa_chi', nhãn: 'Địa chi' },
  { khóa: 'mai_hoa', nhãn: 'Mai hoa (quẻ)' },
  { khóa: 'cát_hung', nhãn: 'Cát hung' },
  { khóa: 'cặp_cát_hung', nhãn: 'Cát hung hôm qua → hôm nay' },
  { khóa: 'bát_quái_can', nhãn: 'Bát quái theo can' },
  { khóa: 'bát_quái_chi', nhãn: 'Bát quái theo chi' },
  { khóa: 'trực', nhãn: 'Trực' },
  { khóa: 'xuất_hành', nhãn: 'Xuất hành' },
] as const
type Khóa_Lọc = (typeof BỘ_LỌC_BẢNG)[number]['khóa']
// giá trị lọc trùng đúng nội dung ô tương ứng trong bảng / file CSV
const giá_trị_lọc = (d: Dữ_Liệu_Ngày, khóa: Khóa_Lọc) =>
  khóa === 'mai_hoa'
    ? d.mai_hoa.quẻ
    : khóa === 'cát_hung'
      ? d.mai_hoa.cát_hung
      : khóa === 'cặp_cát_hung'
        ? d.cặp_cát_hung
        : khóa === 'trực'
          ? d.trực
          : khóa === 'xuất_hành'
            ? d.xuất_hành
            : khóa === 'bát_quái_can' || khóa === 'bát_quái_chi'
              ? d[khóa]
              : `${d[khóa].tên} (${d[khóa].hành})`
const lọc_bảng = ref<Record<Khóa_Lọc, string>>({
  nạp_âm: '',
  thiên_can: '',
  địa_chi: '',
  mai_hoa: '',
  cát_hung: '',
  cặp_cát_hung: '',
  bát_quái_can: '',
  bát_quái_chi: '',
  trực: '',
  xuất_hành: '',
}) // '' = tất cả
// Tất cả các ngày trong năm đang chọn (cả ngày chưa có kết quả); "tất cả các năm" = mọi năm đã có dữ liệu.
// Mới nhất ở trên.
const dữ_liệu_bảng = computed(() => {
  const các_năm = năm_lọc.value
    ? [Number(năm_lọc.value)]
    : [...new Set([...lô_2_con_theo_ngày.value.keys()].map((ngày) => Number(ngày.slice(-4))))]
  const các_ngày: string[] = []
  for (const năm of các_năm)
    for (let t = Date.UTC(năm, 0, 1); t <= Date.UTC(năm, 11, 31); t += MILI_GIÂY_MỖI_NGÀY)
      các_ngày.push(đổi_thời_điểm_thành_ngày(t))
  return các_ngày.sort((a, b) => đổi_ngày_thành_số(b) - đổi_ngày_thành_số(a)).map(dữ_liệu_ngày)
})
// Tô nền tiêu đề 4 cột chính của bảng option 1, mỗi cột 1 màu (khớp với bộ lọc phía trên)
const MÀU_TIÊU_ĐỀ_CỘT: [string, string][] = [
  ['Số nạp âm', 'rgba(245, 158, 11, 0.3)'],
  ['Số thiên can', 'rgba(59, 130, 246, 0.3)'],
  ['Số địa chi', 'rgba(22, 163, 74, 0.3)'],
  ['Mai hoa (quẻ)', 'rgba(168, 85, 247, 0.3)'],
  ['Cát hung', 'rgba(239, 68, 68, 0.3)'],
  ['Bát quái theo can', 'rgba(20, 184, 166, 0.3)'],
  ['Bát quái theo chi', 'rgba(236, 72, 153, 0.3)'],
]
const màu_tiêu_đề_cột = (tên: string) =>
  MÀU_TIÊU_ĐỀ_CỘT.find(([đầu]) => tên.startsWith(đầu))?.[1] ?? 'transparent'
const CHỈ_SỐ_CỘT_TẬP_SỐ = CỘT_CSV.indexOf('Tập số khác nhau')
// 3 cột "Số nạp âm / thiên can / địa chi": số nào trúng (ra trong ngày) thì tô đỏ
const CỘT_SỐ_CỦA_CÁCH: [number, 'nạp_âm' | 'thiên_can' | 'địa_chi'][] = [
  [CỘT_CSV.findIndex((tên) => tên.startsWith('Số nạp âm')), 'nạp_âm'],
  [CỘT_CSV.findIndex((tên) => tên.startsWith('Số thiên can')), 'thiên_can'],
  [CỘT_CSV.findIndex((tên) => tên.startsWith('Số địa chi')), 'địa_chi'],
]
const cách_của_cột_số = (d: Dữ_Liệu_Ngày, i: number) => {
  const khóa = CỘT_SỐ_CỦA_CÁCH.find(([cột]) => cột === i)?.[1]
  return khóa ? d[khóa] : undefined
}
// Bát quái theo can / chi có thêm 2 lựa chọn "Chẵn" và "Lẻ": lọc theo số cuối của "Quẻ (hành) → số" (vd Cấn (Thổ) → 8 là chẵn)
const LỌC_CHẴN = 'Chẵn'
const LỌC_LẺ = 'Lẻ'
const là_bát_quái = (khóa: Khóa_Lọc) => khóa === 'bát_quái_can' || khóa === 'bát_quái_chi'
const số_bát_quái = (d: Dữ_Liệu_Ngày, khóa: 'bát_quái_can' | 'bát_quái_chi') =>
  Number(d[khóa].split('→')[1])
const khớp_giá_trị_lọc = (d: Dữ_Liệu_Ngày, khóa: Khóa_Lọc, giá_trị: string) =>
  là_bát_quái(khóa) && (giá_trị === LỌC_CHẴN || giá_trị === LỌC_LẺ)
    ? (số_bát_quái(d, khóa as 'bát_quái_can' | 'bát_quái_chi') % 2 === 0) === (giá_trị === LỌC_CHẴN)
    : giá_trị_lọc(d, khóa) === giá_trị
// Lọc theo thứ của ngày, chọn được nhiều thứ; không chọn thứ nào = tất cả
const các_thứ_lọc_giải_8 = ref<number[]>([])
// Lọc theo số giải 8 hôm qua: nhập số rồi Enter (hoặc bấm "thêm") để thêm vào danh sách, bấm vào số để xóa. Giữ các ngày có
// ít nhất 1 số trong danh sách; danh sách trống = tất cả. Nhập được nhiều số 1 lần (vd "03 27"), số 1 chữ số thì thêm 0
const các_số_lọc_giải_8 = ref<string[]>([])
const số_đang_nhập_giải_8 = ref('')
const lỗi_nhập_số_giải_8 = ref(false)
watch(số_đang_nhập_giải_8, () => (lỗi_nhập_số_giải_8.value = false))
const thêm_số_lọc_giải_8 = () => {
  const các_phần = số_đang_nhập_giải_8.value.split(/[\s,.;]+/).filter(Boolean)
  if (các_phần.some((phần) => !/^\d{1,2}$/.test(phần))) {
    lỗi_nhập_số_giải_8.value = true
    return
  }
  const các_số_mới = các_phần.map((phần) => phần.padStart(2, '0'))
  các_số_lọc_giải_8.value = [...new Set([...các_số_lọc_giải_8.value, ...các_số_mới])].sort()
  số_đang_nhập_giải_8.value = ''
}
const xóa_số_lọc_giải_8 = (số: string) => {
  các_số_lọc_giải_8.value = các_số_lọc_giải_8.value.filter((x) => x !== số)
}
const đang_lọc_bảng = computed(
  () =>
    các_thứ_lọc_giải_8.value.length > 0 ||
    các_số_lọc_giải_8.value.length > 0 ||
    BỘ_LỌC_BẢNG.some(({ khóa }) => lọc_bảng.value[khóa]),
)
const bỏ_lọc_bảng = () => {
  các_thứ_lọc_giải_8.value = []
  các_số_lọc_giải_8.value = []
  BỘ_LỌC_BẢNG.forEach(({ khóa }) => (lọc_bảng.value[khóa] = ''))
}
// khớp mọi bộ lọc đang chọn, trừ bộ lọc bỏ_qua (dùng để tính lựa chọn còn hợp lệ của chính bộ lọc đó)
const khớp_lọc_bảng = (d: Dữ_Liệu_Ngày, bỏ_qua?: Khóa_Lọc) =>
  (các_thứ_lọc_giải_8.value.length === 0 ||
    các_thứ_lọc_giải_8.value.includes(new Date(đổi_ngày_thành_số(d.ngày)).getUTCDay())) &&
  (các_số_lọc_giải_8.value.length === 0 ||
    !!giải_8_hôm_sau_theo_ngày.value
      .get(d.ngày)
      ?.các_số.some(({ số }) => các_số_lọc_giải_8.value.includes(số))) &&
  BỘ_LỌC_BẢNG.every(
    ({ khóa }) =>
      khóa === bỏ_qua || !lọc_bảng.value[khóa] || khớp_giá_trị_lọc(d, khóa, lọc_bảng.value[khóa]),
  )
// dòng đang bấm chọn trong bảng (ngày, '' = chưa chọn): tô nền xanh, chữ trắng
const ngày_bảng_được_chọn = ref('')
const NỀN_DÒNG_CHỌN = '#2563eb'
const dòng_bảng = computed(() => dữ_liệu_bảng.value.filter((d) => khớp_lọc_bảng(d)))
// chữ màu trong dòng đang chọn (nền xanh dương) đổi sang màu nhạt cho dễ đọc
const màu_trong_dòng = (ngày: string, màu: string) =>
  ngày !== ngày_bảng_được_chọn.value ? màu : màu === MÀU_KẾT_QUẢ ? '#bbf7d0' : '#fecaca'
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
        // cát hung xếp theo thứ tự Đại cát, Cát, Hao, Hung; các bộ lọc khác xếp theo bảng chữ cái
        const thứ_tự_cát_hung = (nhãn: string) =>
          CÁC_NHÃN_CÁT_HUNG.indexOf(nhãn as (typeof CÁC_NHÃN_CÁT_HUNG)[number])
        const thứ_tự_trực = (nhãn: string) =>
          TÊN_12_TRỰC.indexOf(nhãn as (typeof TÊN_12_TRỰC)[number])
        const thứ_tự_cặp = (cặp: string) => {
          const [hôm_qua, hôm_nay] = cặp.split(' → ').map(thứ_tự_cát_hung)
          return hôm_qua * CÁC_NHÃN_CÁT_HUNG.length + hôm_nay
        }
        const các_giá_trị = [...đếm].sort(([a], [b]) =>
          khóa === 'cát_hung'
            ? thứ_tự_cát_hung(a) - thứ_tự_cát_hung(b)
            : khóa === 'cặp_cát_hung'
              ? thứ_tự_cặp(a) - thứ_tự_cặp(b)
              : khóa === 'trực'
                ? thứ_tự_trực(a) - thứ_tự_trực(b)
                : a.localeCompare(b, 'vi'),
        )
        if (!là_bát_quái(khóa)) return [khóa, các_giá_trị]
        // thêm Chẵn / Lẻ lên đầu danh sách (kèm số ngày)
        const số_ngày_chẵn_lẻ = [LỌC_CHẴN, LỌC_LẺ].flatMap((nhãn): [string, number][] => {
          const các_ngày = dữ_liệu_bảng.value.filter(
            (d) => khớp_lọc_bảng(d, khóa) && khớp_giá_trị_lọc(d, khóa, nhãn),
          )
          return các_ngày.length ? [[nhãn, các_ngày.length]] : []
        })
        return [khóa, [...số_ngày_chẵn_lẻ, ...các_giá_trị]]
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
// Liên kết từ option 0: bấm vào nạp âm / thiên can / địa chi / mai hoa / cát hung / bát quái của 1 ngày thì sang option 1
// và chỉ lọc theo giá trị đó (các bộ lọc khác về tất cả). Giá trị lọc có cùng dạng với cột của bảng option 1.
const KIỂU_LIÊN_KẾT = { cursor: 'pointer', textDecoration: 'underline dotted' }
const KHÓA_LỌC_CÁCH: Khóa_Lọc[] = ['nạp_âm', 'thiên_can', 'địa_chi'] // theo thứ tự hiển thị ở option 0
const giá_trị_lọc_của_ngày = (thời_điểm: number, khóa: Khóa_Lọc) => {
  const bát_quái = bát_quái_ngày(thời_điểm)
  const mai_hoa = bát_quái.mai_hoa
  const quẻ_số = (q: typeof bát_quái.theo_can) => `${q.quẻ.tên} (${q.quẻ.hành}) → ${q.số}`
  if (khóa === 'mai_hoa') return `${mai_hoa.thượng.tên}/${mai_hoa.hạ.tên} hào ${mai_hoa.hào_động}`
  if (khóa === 'cát_hung') return mai_hoa.cát_hung
  if (khóa === 'cặp_cát_hung') return cặp_cát_hung_của_ngày(thời_điểm)
  if (khóa === 'trực') return trực_ngày(thời_điểm)
  if (khóa === 'xuất_hành') return nhãn_xuất_hành(thời_điểm)
  if (khóa === 'bát_quái_can') return quẻ_số(bát_quái.theo_can)
  if (khóa === 'bát_quái_chi') return quẻ_số(bát_quái.theo_chi)
  // thông_tin_ngày trả các cách theo thứ tự [nạp âm, địa chi, thiên can]
  const [nạp_âm, địa_chi, thiên_can] = thông_tin_ngày(thời_điểm).các_cách
  const cách = { nạp_âm, địa_chi, thiên_can }[khóa]
  return `${cách.tên} (${cách.hành})`
}
const sang_option_1_và_lọc = (khóa: Khóa_Lọc, thời_điểm: number) => {
  bỏ_lọc_bảng()
  lọc_bảng.value[khóa] = giá_trị_lọc_của_ngày(thời_điểm, khóa)
  ngày_bảng_được_chọn.value = ''
  lựa_chọn.value = 'bảng_tổng_hợp'
  window.scrollTo({ top: 0 })
}
// ===== Option 1, các cột dự đoán: dự đoán số chục từ ngày hôm qua =====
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
// Các số ra nhiều lô nhất trong 1 ngày (mọi đài, mọi giải), bằng nhau thì lấy hết, xếp theo số
const số_nhiều_lô_nhất = (ngày: string) => {
  const lô = [...(lô_2_con_theo_ngày.value.get(ngày)?.lô ?? [])]
  const lần = Math.max(0, ...lô.map(([, n]) => n))
  return {
    lần,
    các_số: lô
      .filter(([, n]) => n === lần)
      .map(([số]) => số)
      .sort(),
  }
}
// Giải 8 hôm qua → hôm sau: lấy giải 8 của các đài ngày hôm qua (3 đài, thứ 7 có 4 đài) dự đoán cho ngày hôm sau: đếm số lô (2 số cuối của
// mọi giải) ở từng đài hôm sau. Tra theo ngày được dự đoán, gồm cả ngày kế tiếp chưa có kết quả;
// 2 đài trùng giải 8 thì gộp thành 1 số để không đếm lô 2 lần
// Màu tổng số lô của ngày: đủ số lô tối thiểu thì xanh, ngược lại đỏ. Thường là 2 lô; thứ 7 (4 đài) đoán bằng
// 3 số thì 3 lô; chủ nhật đoán bằng 4 số thì 3 lô
const số_lô_tối_thiểu_để_xanh = (thời_điểm: number, số_lượng_số: number) => {
  const thứ = new Date(thời_điểm).getUTCDay()
  return (thứ === 6 && số_lượng_số >= 3) || (thứ === 0 && số_lượng_số >= 4) ? 3 : 2
}
const màu_xanh_đỏ = (xanh: boolean) => (xanh ? MÀU_KẾT_QUẢ : MÀU_SỐ_CÓ_RA)
const giải_8_hôm_sau_theo_ngày = computed(() => {
  const các_dòng = [...hàng_theo_ngày.value]
    .map(([ngày_trước, các_hàng_trước]) => {
      const thời_điểm = đổi_ngày_thành_số(ngày_trước) + MILI_GIÂY_MỖI_NGÀY
      const ngày = đổi_thời_điểm_thành_ngày(thời_điểm)
      const các_đài_sau = (hàng_theo_ngày.value.get(ngày) ?? [])
        .map((hàng) => ({
          đài: hàng[0],
          lô: hàng[2]
            .split(/\s+/)
            .filter((giải) => /^\d{2,}$/.test(giải))
            .map((giải) => giải.slice(-2)),
        }))
        .filter(({ lô }) => lô.length > 0)
      const đài_của_số = new Map<string, string[]>()
      for (const hàng of các_hàng_trước) {
        const { đài, giải_8 } = tách_giải_của_hàng(hàng)
        if (giải_8) đài_của_số.set(giải_8, [...(đài_của_số.get(giải_8) ?? []), đài])
      }
      const các_số = [...đài_của_số].map(([số, các_đài]) => {
        const theo_đài = các_đài_sau
          .map(({ đài, lô }) => ({ đài, lần: lô.filter((x) => x === số).length }))
          .filter(({ lần }) => lần > 0)
        return { số, các_đài, theo_đài, lần: theo_đài.reduce((t, { lần }) => t + lần, 0) }
      })
      const tổng_lô = các_số.reduce((t, { lần }) => t + lần, 0)
      return {
        ngày,
        thời_điểm,
        các_số,
        có_kết_quả: các_đài_sau.length > 0,
        nhiều_nhất: số_nhiều_lô_nhất(ngày),
        tổng_lô,
        xanh: tổng_lô >= số_lô_tối_thiểu_để_xanh(thời_điểm, các_số.length),
        // số lô trung bình nếu chọn đại từng ấy số: mỗi lô trúng 1 số với xác suất 1/100
        ngẫu_nhiên: (các_số.length * các_đài_sau.reduce((t, { lô }) => t + lô.length, 0)) / 100,
      }
    })
    .filter(({ các_số }) => các_số.length > 0)
  return new Map(các_dòng.map((dòng) => [dòng.ngày, dòng]))
})
// Dữ liệu các cột dự đoán của 1 ngày
const tạo_dòng_dự_đoán = (ngày: string) => {
  const thời_điểm = đổi_ngày_thành_số(ngày)
  const dự_đoán = dự_đoán_từ_ngày(đổi_thời_điểm_thành_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY))
  // kết quả của ngày: giải 8 và 2 số cuối giải đặc biệt của từng đài
  // giải 8 và 2 số cuối giải đặc biệt của mọi đài ngày hôm sau (cột "Kết quả giải 8 / 2 số cuối giải đặc biệt"):
  // hiệu 1 chữ số d (0–9) gạch dưới nếu hôm sau có số từ d0 đến d9; hiệu lớn hơn 9 hoặc "-" thì không tính
  const số_hôm_sau = (
    hàng_theo_ngày.value.get(đổi_thời_điểm_thành_ngày(thời_điểm + MILI_GIÂY_MỖI_NGÀY)) ?? []
  ).flatMap((hàng) => {
    const đài = tách_giải_của_hàng(hàng)
    return [đài.giải_8, đài.đặc_biệt.slice(-2)].filter(Boolean)
  })
  const các_đài = (hàng_theo_ngày.value.get(ngày) ?? []).map((hàng) => {
    const đài = tách_giải_của_hàng(hàng)
    const hiệu = hiệu_giải_8_đặc_biệt(đài.giải_8, đài.đặc_biệt.slice(-2))
    return {
      đài: đài.đài,
      số: [đài.giải_8, đài.đặc_biệt.slice(-2)].filter(Boolean),
      hiệu,
      hiệu_ra_hôm_sau:
        !!hiệu && /^\d$/.test(hiệu.giá_trị) && số_hôm_sau.some((số) => số[0] === hiệu.giá_trị),
    }
  })
  const số_trúng = các_đài.flatMap((đài) => đài.số).filter((số) => dự_đoán?.số_chục.includes(số[0]))
  return {
    ngày,
    thời_điểm,
    dự_đoán,
    các_đài,
    số_trúng,
    giải_8_hôm_qua: giải_8_hôm_sau_theo_ngày.value.get(ngày),
  }
}
// Mỗi ngày có dữ liệu của năm đang chọn (mới nhất ở trên), thêm ngày kế tiếp sau ngày có dữ liệu mới nhất để dự đoán
const bảng_dự_đoán = computed(() => {
  const các_ngày = [...hàng_theo_ngày.value.keys()]
  if (các_ngày.length === 0) return []
  const mới_nhất = Math.max(...các_ngày.map(đổi_ngày_thành_số))
  const ngày_tới = đổi_thời_điểm_thành_ngày(mới_nhất + MILI_GIÂY_MỖI_NGÀY)
  return [...new Set([...các_ngày, ngày_tới])]
    .filter((ngày) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .sort((a, b) => đổi_ngày_thành_số(b) - đổi_ngày_thành_số(a))
    .map(tạo_dòng_dự_đoán)
})
const dự_đoán_theo_ngày = computed(
  () => new Map(bảng_dự_đoán.value.map((dòng) => [dòng.ngày, dòng])),
)
const bảng_dự_đoán_đã_lọc = computed(() =>
  dòng_bảng.value.flatMap(({ ngày }) => dự_đoán_theo_ngày.value.get(ngày) ?? []),
)
// Dòng của bảng tổng hợp kèm dữ liệu dự đoán của ngày đó; ngày chưa tới (hoặc không có dữ liệu) thì để trống các cột dự đoán.
// Lọc theo cặp cát hung hôm qua → hôm nay thì thêm dòng hôm qua (nền xám) ngay dưới mỗi ngày khớp, kể cả hôm qua thuộc năm
// trước; hôm qua cũng khớp thì hiện như ngày khớp. Dòng nền xám không tính vào số ngày và thống kê
const NỀN_NGÀY_TRƯỚC = 'rgba(128, 128, 128, 0.25)'
const dòng_bảng_hiển_thị = computed(() => {
  const các_dòng = dòng_bảng.value.map((d) => ({
    d,
    dòng: dự_đoán_theo_ngày.value.get(d.ngày),
    là_ngày_trước: false,
  }))
  if (!lọc_bảng.value.cặp_cát_hung) return các_dòng
  const ngày_khớp = new Set(dòng_bảng.value.map(({ ngày }) => ngày))
  return các_dòng.flatMap((mục) => {
    const hôm_qua = đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(mục.d.ngày) - MILI_GIÂY_MỖI_NGÀY)
    if (ngày_khớp.has(hôm_qua)) return [mục]
    const dòng =
      dự_đoán_theo_ngày.value.get(hôm_qua) ??
      (hàng_theo_ngày.value.has(hôm_qua) ? tạo_dòng_dự_đoán(hôm_qua) : undefined)
    return [mục, { d: dữ_liệu_ngày(hôm_qua), dòng, là_ngày_trước: true }]
  })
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
// Khi đang lọc: đếm các số trong cột "Kết quả giải 8 / 2 số cuối giải đặc biệt" của các ngày khớp lọc
// theo số chục 0x … 9x
const tổng_hợp_số_chục = computed(() => {
  const đếm = Array<number>(10).fill(0)
  for (const dòng of bảng_dự_đoán_đã_lọc.value)
    for (const đài of dòng.các_đài) for (const số of đài.số) đếm[Number(số[0])]++
  const tổng = đếm.reduce((t, n) => t + n, 0)
  return { đếm, tổng, nhiều_nhất: Math.max(...đếm) }
})
// Tổng hợp số lô của giải 8 hôm qua, chỉ tính các ngày khớp lọc đã có kết quả
const tổng_hợp_giải_8_hôm_sau = computed(() => {
  const các_dòng = bảng_dự_đoán_đã_lọc.value.flatMap(({ giải_8_hôm_qua }) =>
    giải_8_hôm_qua?.có_kết_quả ? [giải_8_hôm_qua] : [],
  )
  return {
    số_ngày: các_dòng.length,
    ngày_có_lô: các_dòng.filter((dòng) => dòng.tổng_lô > 0).length,
    ngày_xanh: các_dòng.filter((dòng) => dòng.xanh).length,
    lô: các_dòng.reduce((t, dòng) => t + dòng.tổng_lô, 0),
    ngẫu_nhiên: các_dòng.reduce((t, dòng) => t + dòng.ngẫu_nhiên, 0),
  }
})
// Option 2: mỗi ngày cộng theo chiều dọc từng cột của file CSV (18 cột): cột nào cộng số ở cột đó của tất cả các đài
// trong ngày (vd cột đầu: 303258 + 961488 + 057610). Thứ tự cột như trong sheet.
const TÊN_CÁC_CỘT_SỐ = [
  'ĐB',
  'G1',
  'G2',
  ...['G3', 'G3'].map((t, i) => `${t}.${i + 1}`),
  ...Array.from({ length: 7 }, (_, i) => `G4.${i + 1}`),
  'G5',
  ...Array.from({ length: 3 }, (_, i) => `G6.${i + 1}`),
  'G7',
  'G8',
]
const ngày_dữ_liệu_mới_nhất = computed(() =>
  Math.max(0, ...[...hàng_theo_ngày.value.keys()].map(đổi_ngày_thành_số)),
)
// Các cột 4 chữ số: G5, G6.1, G6.2, G6.3 (vị trí trong TÊN_CÁC_CỘT_SỐ). Giá trị tổng hiện dạng 4 số cuối (vd 7.563 → 7563)
const CHỈ_SỐ_CỘT_BỐN_SỐ = ['G5', 'G6.1', 'G6.2', 'G6.3'].map((tên) => TÊN_CÁC_CỘT_SỐ.indexOf(tên))
const bốn_số_cuối = (tổng: number) => String(tổng % 10000).padStart(4, '0')
// Lọc theo thứ (tuần sau, +7 ngày) hoặc theo ngày (tháng sau, cùng ngày): lô ra nhiều của ngày mà kỳ sau cũng ra thì tô nền này
const NỀN_LÔ_KỲ_SAU = '#fca5a5'
const thứ_lọc_tổng = ref<'' | number>('') // '' = tất cả các thứ
const ngày_lọc_tổng = ref<'' | number>('') // '' = tất cả; còn lại = ngày trong tháng (1–31), vd 14 → 14/10, 14/11...
// Lọc cách nhau N ngày: chỉ giữ các ngày cách ngày có dữ liệu mới nhất N, 2N, 3N... ngày; kỳ sau = +N ngày
const SỐ_NGÀY_CÁCH_LỌC = [2, 8]
const cách_ngày_lọc_tổng = ref<'' | number>('')
// Khung chú thích khi rê chuột vào ô thần số học (thay cho title của trình duyệt: hiện chậm, có nơi không hiện)
const chú_thích_thần_số = ref<{ dòng: string[]; x: number; y: number } | null>(null)
const hiện_chú_thích_thần_số = (
  e: MouseEvent,
  dòng: { ngày: string; thần_số: ReturnType<typeof thần_số_ngày> },
) => {
  chú_thích_thần_số.value = {
    dòng: [
      `Thần số học ngày ${dòng.ngày}`,
      dòng.thần_số.phép_tính,
      `Số ${dòng.thần_số.số}: ${dòng.thần_số.ý_nghĩa}`,
    ],
    x: e.clientX + 14,
    y: Math.min(e.clientY + 14, window.innerHeight - 100), // không tràn khỏi đáy màn hình
  }
}
// Lọc theo thần số học của ngày ('' = tất cả); chỉ liệt kê các số có ngày trong dữ liệu (vd 33 rất hiếm)
const thần_số_lọc_tổng = ref<'' | number>('')
const các_thần_số_có_ngày = computed(() => {
  const các_số = new Map<number, string>()
  for (const ngày of hàng_theo_ngày.value.keys()) {
    const { số, ý_nghĩa } = thần_số_ngày(đổi_ngày_thành_số(ngày))
    các_số.set(số, ý_nghĩa)
  }
  return [...các_số].map(([số, ý_nghĩa]) => ({ số, ý_nghĩa })).sort((a, b) => a.số - b.số)
})
const bảng_tổng_giải = computed(() =>
  [...hàng_theo_ngày.value.entries()]
    .filter(([ngày]) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .filter(
      ([ngày]) => ngày_lọc_tổng.value === '' || Number(ngày.split('/')[0]) === ngày_lọc_tổng.value,
    )
    .filter(
      ([ngày]) =>
        cách_ngày_lọc_tổng.value === '' ||
        Math.round((ngày_dữ_liệu_mới_nhất.value - đổi_ngày_thành_số(ngày)) / MILI_GIÂY_MỖI_NGÀY) %
          cách_ngày_lọc_tổng.value ===
          0,
    )
    .filter(
      ([ngày]) =>
        thứ_lọc_tổng.value === '' ||
        new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === thứ_lọc_tổng.value,
    )
    .filter(
      ([ngày]) =>
        thần_số_lọc_tổng.value === '' ||
        thần_số_ngày(đổi_ngày_thành_số(ngày)).số === thần_số_lọc_tổng.value,
    )
    .map(([ngày, các_hàng_ngày]) => {
      const tổng = Array<number>(TÊN_CÁC_CỘT_SỐ.length).fill(0)
      const các_đài = các_hàng_ngày.map((hàng) => {
        const các_số = hàng[2].split(/\s+/).filter(Boolean)
        các_số.forEach((số, i) => {
          if (i < tổng.length) tổng[i] += Number(số)
        })
        return { đài: hàng[0], các_số }
      })
      // lô 2 con ra từ 2 lần trở lên trong ngày (mọi đài), nhiều nhất trước
      const thời_điểm = đổi_ngày_thành_số(ngày)
      // đang lọc theo thứ: mỗi lô kèm số lần ra ở cùng thứ tuần sau; đang lọc cùng ngày: kèm số lần ra ở cùng ngày tháng sau
      // (lần = undefined khi kỳ sau chưa có kết quả; tháng sau không có ngày đó thì bỏ qua)
      const ngày_gốc = new Date(thời_điểm)
      const thời_điểm_tháng_sau = Date.UTC(
        ngày_gốc.getUTCFullYear(),
        ngày_gốc.getUTCMonth() + 1,
        ngày_gốc.getUTCDate(),
      )
      const các_kỳ_của_lô = [
        ...(thứ_lọc_tổng.value !== ''
          ? [{ nhãn: 'tuần sau', thời_điểm: thời_điểm + 7 * MILI_GIÂY_MỖI_NGÀY }]
          : []),
        ...(cách_ngày_lọc_tổng.value !== ''
          ? [
              {
                nhãn: `sau ${cách_ngày_lọc_tổng.value} ngày`,
                thời_điểm: thời_điểm + cách_ngày_lọc_tổng.value * MILI_GIÂY_MỖI_NGÀY,
              },
            ]
          : []),
        ...(ngày_lọc_tổng.value !== '' &&
        new Date(thời_điểm_tháng_sau).getUTCMonth() === (ngày_gốc.getUTCMonth() + 1) % 12
          ? [{ nhãn: 'tháng sau', thời_điểm: thời_điểm_tháng_sau }]
          : []),
      ].map(({ nhãn, thời_điểm: lúc }) => ({
        nhãn,
        lô: lô_2_con_theo_ngày.value.get(đổi_thời_điểm_thành_ngày(lúc))?.lô,
      }))
      // số ngày × số tháng, lấy 2 số cuối (vd 14/11: 14 × 11 = 154 → 54), rồi đếm số lô đó ra trong ngày (mọi đài)
      const [số_ngày_trong_tháng, số_tháng] = ngày.split('/').map(Number)
      const số_ngày_nhân_tháng = hai_chữ_số((số_ngày_trong_tháng * số_tháng) % 100)
      const lần_ngày_nhân_tháng =
        lô_2_con_theo_ngày.value.get(ngày)?.lô.get(số_ngày_nhân_tháng) ?? 0
      // thần số học của ngày viết thành lô 2 số (8 → 08, 11 → 11), đếm số lô đó ra trong ngày (mọi đài)
      const thần_số = thần_số_ngày(thời_điểm)
      const lô_thần_số = hai_chữ_số(thần_số.số)
      const lần_thần_số = lô_2_con_theo_ngày.value.get(ngày)?.lô.get(lô_thần_số) ?? 0
      const lô_nhiều = [...(lô_2_con_theo_ngày.value.get(ngày)?.lô ?? [])]
        .filter(([, lần]) => lần >= 2)
        .sort(([a, la], [b, lb]) => lb - la || a.localeCompare(b))
        .map(([số, lần]) => ({
          số,
          lần,
          các_kỳ_sau: các_kỳ_của_lô.map(({ nhãn, lô }) => ({
            nhãn,
            lần: lô ? (lô.get(số) ?? 0) : undefined,
          })),
        }))
      // 2 số cuối của tổng cột G8 dự đoán cho tuần sau (lọc theo thứ: cùng thứ tuần sau) và tháng sau
      // (lọc theo ngày: cùng ngày tháng sau, bỏ qua nếu tháng sau không có ngày đó); từ 1 lô 2 con trở lên thì tô đỏ.
      // Không lọc gì thì hiện cả tuần sau và tháng sau
      const không_lọc =
        thứ_lọc_tổng.value === '' && ngày_lọc_tổng.value === '' && cách_ngày_lọc_tổng.value === ''
      const số_g8 = String(tổng[tổng.length - 1] % 100).padStart(2, '0')
      const các_kỳ_sau = [
        ...(thứ_lọc_tổng.value !== '' || không_lọc
          ? [{ nhãn: 'tuần sau', thời_điểm: thời_điểm + 7 * MILI_GIÂY_MỖI_NGÀY }]
          : []),
        ...(cách_ngày_lọc_tổng.value !== ''
          ? [
              {
                nhãn: `sau ${cách_ngày_lọc_tổng.value} ngày`,
                thời_điểm: thời_điểm + cách_ngày_lọc_tổng.value * MILI_GIÂY_MỖI_NGÀY,
              },
            ]
          : []),
        ...((ngày_lọc_tổng.value !== '' || không_lọc) &&
        new Date(thời_điểm_tháng_sau).getUTCMonth() === (ngày_gốc.getUTCMonth() + 1) % 12
          ? [{ nhãn: 'tháng sau', thời_điểm: thời_điểm_tháng_sau }]
          : []),
      ].map(({ nhãn, thời_điểm: lúc }) => {
        const ngày_sau = đổi_thời_điểm_thành_ngày(lúc)
        const lô = lô_2_con_theo_ngày.value.get(ngày_sau)?.lô
        return { nhãn, ngày: ngày_sau, lần: lô ? (lô.get(số_g8) ?? 0) : undefined }
      })
      return {
        ngày,
        thời_điểm,
        thần_số,
        lô_thần_số,
        lần_thần_số,
        các_đài,
        tổng,
        lô_nhiều,
        số_ngày_nhân_tháng,
        lần_ngày_nhân_tháng,
        số_g8,
        các_kỳ_sau,
      }
    })
    .sort((a, b) => b.thời_điểm - a.thời_điểm),
)
// Option 4: chọn 1 số 00–99, mỗi dòng 1 tuần (chủ nhật → thứ 7), mỗi ô là số lô của số đó trong ngày
// (2 số cuối của mọi giải, mọi đài; ra nhiều lần tính nhiều lần). Ô không có kết quả (chưa quay) để trống.
const SỐ_00_99 = Array.from({ length: 100 }, (_, i) => hai_chữ_số(i))
const THỨ_TỪ_CHỦ_NHẬT = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
const số_lô_chọn = ref('00')
// Danh sách số cho ô chọn, xếp từ 00 đến 99, kèm số ngày từ lần ra gần nhất (mọi năm, mọi đài)
// tới ngày có dữ liệu mới nhất (Infinity = chưa từng ra trong dữ liệu)
const danh_sách_số_lô = computed(() => {
  const lần_ra_gần_nhất = new Map<string, number>()
  for (const [ngày, { lô }] of lô_2_con_theo_ngày.value) {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    for (const số of lô.keys())
      if (thời_điểm > (lần_ra_gần_nhất.get(số) ?? -Infinity)) lần_ra_gần_nhất.set(số, thời_điểm)
  }
  return SỐ_00_99.map((số) => {
    const lần_cuối = lần_ra_gần_nhất.get(số)
    return {
      số,
      số_ngày:
        lần_cuối === undefined
          ? Infinity
          : Math.round((ngày_dữ_liệu_mới_nhất.value - lần_cuối) / MILI_GIÂY_MỖI_NGÀY),
    }
  })
})
const bảng_số_lô = computed(() => {
  const các_ngày = [...hàng_theo_ngày.value.keys()]
    .filter((ngày) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .map(đổi_ngày_thành_số)
  if (các_ngày.length === 0) return { các_tuần: [], tổng_theo_thứ: [] }
  const ngày_đầu = Math.min(...các_ngày)
  const ngày_cuối = Math.max(...các_ngày)
  // lùi về chủ nhật của tuần đầu
  const đầu_tuần = ngày_đầu - new Date(ngày_đầu).getUTCDay() * MILI_GIÂY_MỖI_NGÀY
  const các_tuần = []
  const tổng_theo_thứ = Array.from({ length: 7 }, () => ({ lô: 0, ngày: 0 }))
  for (let tuần = đầu_tuần; tuần <= ngày_cuối; tuần += 7 * MILI_GIÂY_MỖI_NGÀY) {
    const các_ô = THỨ_TỪ_CHỦ_NHẬT.map((_, vị_trí) => {
      const thời_điểm = tuần + vị_trí * MILI_GIÂY_MỖI_NGÀY
      const ngày = đổi_thời_điểm_thành_ngày(thời_điểm)
      const trong_phạm_vi = thời_điểm >= ngày_đầu && thời_điểm <= ngày_cuối
      const lô = trong_phạm_vi ? lô_2_con_theo_ngày.value.get(ngày)?.lô : undefined
      const lần = lô ? (lô.get(số_lô_chọn.value) ?? 0) : undefined
      if (lần !== undefined) {
        tổng_theo_thứ[vị_trí].lô += lần
        tổng_theo_thứ[vị_trí].ngày++
      }
      // số lô của số đang chọn ở từng đài quay ngày đó (theo thứ tự đài trong dữ liệu)
      const theo_đài = trong_phạm_vi
        ? (hàng_theo_ngày.value.get(ngày) ?? []).map((hàng) => ({
            đài: hàng[0],
            lần: hàng[2]
              .split(/\s+/)
              .filter((giải) => /^\d{2,}$/.test(giải) && giải.endsWith(số_lô_chọn.value)).length,
          }))
        : []
      return { ngày, lần, theo_đài }
    })
    các_tuần.push({ tuần, các_ô })
  }
  return { các_tuần: các_tuần.reverse(), tổng_theo_thứ }
})
// Option 3: lô theo ngày âm lịch. Mỗi dòng 1 ngày có kết quả của năm đang chọn (mới nhất ở trên), ghi theo ngày âm lịch.
// Các số có cùng số lô (2 số cuối của mọi giải, mọi đài) gom thành 1 nhóm (xếp 00 → 99), nhóm ít lô đứng trước;
// số không có lô nào thì không hiện.
// Chọn 1 ngày âm lịch (hôm nay hoặc 30 ngày trước đó, dạng ngày/tháng/năm) thì hiện ngày âm đó của mọi năm có dữ liệu
// (bỏ qua ô "năm", gồm cả tháng nhuận); '' = hiện bảng đầy đủ
const ngày_âm_tìm = ref('')
const ngày_âm_đã_chọn = computed(() => {
  const khớp = /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(ngày_âm_tìm.value.trim())
  if (!khớp) return undefined
  const [ngày, tháng] = [Number(khớp[1]), Number(khớp[2])]
  return ngày >= 1 && ngày <= 30 && tháng >= 1 && tháng <= 12 ? { ngày, tháng } : undefined
})
const ghi_âm_lịch = (thời_điểm: number) => {
  const âm = ngày_âm_lịch(thời_điểm)
  return `${hai_chữ_số(âm.ngày)}/${hai_chữ_số(âm.tháng)}/${âm.năm}${âm.nhuận ? ' (tháng nhuận)' : ''}`
}
// Hôm nay và 30 ngày trước đó (mới nhất ở trên): dùng cho ô chọn ngày âm, và chỉ các ngày này bấm được trong bảng
const SỐ_NGÀY_GẦN = 30
const các_ngày_gần = computed(() => {
  const hôm_nay = lấy_hôm_nay()
  return Array.from({ length: SỐ_NGÀY_GẦN + 1 }, (_, i) => {
    const thời_điểm = hôm_nay - i * MILI_GIÂY_MỖI_NGÀY
    return {
      thời_điểm,
      ngày: đổi_thời_điểm_thành_ngày(thời_điểm),
      âm_lịch: ghi_âm_lịch(thời_điểm),
      nhãn: i === 0 ? 'hôm nay' : i === 1 ? 'hôm qua' : `${i} ngày trước`,
    }
  })
})
const bấm_được_ngày_âm = (thời_điểm: number) =>
  các_ngày_gần.value.some((mục) => mục.thời_điểm === thời_điểm)
const bảng_lô_âm_lịch = computed(() => {
  // hôm nay luôn có 1 dòng, kể cả khi chưa có kết quả (các_nhóm rỗng)
  const hôm_nay = đổi_thời_điểm_thành_ngày(lấy_hôm_nay())
  const theo_ngày = new Map(
    [...lô_2_con_theo_ngày.value].map(([ngày, { lô }]): [string, Map<string, number>] => [
      ngày,
      lô,
    ]),
  )
  if (!theo_ngày.has(hôm_nay)) theo_ngày.set(hôm_nay, new Map())
  return [...theo_ngày]
    .filter(([ngày, lô]) => {
      if (lô.size === 0 && ngày !== hôm_nay) return false
      const tìm = ngày_âm_đã_chọn.value
      if (!tìm) return !năm_lọc.value || ngày.slice(-4) === năm_lọc.value
      const âm = ngày_âm_lịch(đổi_ngày_thành_số(ngày))
      return âm.ngày === tìm.ngày && âm.tháng === tìm.tháng
    })
    .map(([ngày, lô]) => {
      const thời_điểm = đổi_ngày_thành_số(ngày)
      const các_nhóm = new Map<number, string[]>() // số lô → các số có đúng số lô đó
      for (const số of SỐ_00_99) {
        const lần = lô.get(số)
        if (lần) các_nhóm.set(lần, [...(các_nhóm.get(lần) ?? []), số])
      }
      return {
        ngày,
        thời_điểm,
        âm_lịch: ghi_âm_lịch(thời_điểm),
        các_nhóm: [...các_nhóm].sort(([a], [b]) => a - b),
      }
    })
    .sort((a, b) => b.thời_điểm - a.thời_điểm)
})
// Bấm vào ngày âm lịch của 1 dòng thì tìm luôn ngày đó (bỏ phần "(tháng nhuận)") và về đầu trang để thấy kết quả
const tìm_theo_dòng = (âm_lịch: string) => {
  ngày_âm_tìm.value = âm_lịch.slice(0, 10)
  window.scrollTo({ top: 0 })
}
// Đang lọc 1 ngày âm: chọn nhóm số (1 lô, 2 lô...) để xem các số trong nhóm của từng dòng có ra vào ngày đang lọc không
const nhóm_lô_được_chọn = ref<number[]>([])
const các_nhóm_lô = computed(() =>
  [...new Set(bảng_lô_âm_lịch.value.flatMap((dòng) => dòng.các_nhóm.map(([lần]) => lần)))].sort(
    (a, b) => a - b,
  ),
)
// Ngày dương của ngày âm đang lọc (trong 30 ngày gần nhất); undefined = không lọc
const ngày_đang_lọc = computed(() => {
  const tìm = ngày_âm_đã_chọn.value
  return (
    tìm &&
    các_ngày_gần.value.find(({ thời_điểm }) => {
      const âm = ngày_âm_lịch(thời_điểm)
      return âm.ngày === tìm.ngày && âm.tháng === tìm.tháng
    })
  )
})
// So các số của nhóm đang chọn ở từng dòng (theo ngày dương) với kết quả của ngày đang lọc; dòng của chính ngày đó thì bỏ qua
const so_với_ngày_lọc = computed(() => {
  // nhóm đã chọn mà ngày đang lọc không có dòng nào thuộc nhóm đó thì coi như chưa chọn
  const có_nhóm = các_nhóm_lô.value.some((lần) => nhóm_lô_được_chọn.value.includes(lần))
  const ngày_lọc = ngày_đang_lọc.value
  if (!ngày_lọc || !có_nhóm) return undefined
  const lô = lô_2_con_theo_ngày.value.get(ngày_lọc.ngày)?.lô
  return new Map(
    bảng_lô_âm_lịch.value
      .filter((dòng) => dòng.thời_điểm !== ngày_lọc.thời_điểm)
      .map((dòng) => [
        dòng.ngày,
        {
          ngày_lọc,
          số_ra: lô?.size ?? 0, // số khác nhau ra trong ngày đó (trên 100 số), để so với tỉ lệ của nhóm
          số_lô: [...(lô?.values() ?? [])].reduce((t, lần) => t + lần, 0), // tổng số lô của cả ngày
          các_nhóm: dòng.các_nhóm
            .filter(([lần]) => nhóm_lô_được_chọn.value.includes(lần))
            .map(([lần, các_số]) => {
              const kết_quả = các_số.map((số) => ({ số, lần: lô?.get(số) ?? 0 }))
              return {
                lần,
                kết_quả,
                có_ra: kết_quả.filter((mục) => mục.lần > 0).length,
                số_lô: kết_quả.reduce((t, mục) => t + mục.lần, 0),
              }
            }),
        },
      ]),
  )
})
// Số thuộc nhóm đang chọn của 1 dòng mà có ra vào ngày đang lọc thì tô chữ đỏ ngay trên số
const MÀU_SỐ_CÓ_RA = '#ef4444'
const có_ra_ngày_lọc = (ngày: string, lần: number, số: string) =>
  so_với_ngày_lọc.value
    ?.get(ngày)
    ?.các_nhóm.find((nhóm) => nhóm.lần === lần)
    ?.kết_quả.some((mục) => mục.số === số && mục.lần > 0) ?? false
// Đang lọc 1 ngày âm: các số có lô ở ít nhất 2 năm âm khác nhau (không tính ngày đang lọc) thì gạch dưới,
// không phụ thuộc nhóm số đang chọn; tháng nhuận cùng năm chỉ tính 1 năm
const số_giống_nhau_giữa_các_năm = computed(() => {
  const ngày_lọc = ngày_đang_lọc.value
  const các_năm_của_số = new Map<string, Set<number>>()
  if (ngày_lọc)
    for (const dòng of bảng_lô_âm_lịch.value) {
      if (dòng.thời_điểm === ngày_lọc.thời_điểm) continue
      const { năm } = ngày_âm_lịch(dòng.thời_điểm)
      for (const số of dòng.các_nhóm.flatMap(([, các_số]) => các_số))
        các_năm_của_số.set(số, (các_năm_của_số.get(số) ?? new Set<number>()).add(năm))
    }
  return new Set([...các_năm_của_số].filter(([, năm]) => năm.size >= 2).map(([số]) => số))
})
// Giải 8 của các đài vào ngày (dương) liền trước ngày đang lọc: số nào thuộc các số này thì gạch xanh trên đầu, ở mọi dòng
// (inline-block + marginTop để vạch sát đầu số và cách hàng trên, không bị nhìn nhầm là gạch dưới của hàng trên)
const KIỂU_GẠCH_GIẢI_8 = {
  display: 'inline-block',
  lineHeight: 1,
  marginTop: '6px',
  borderTop: '3px solid #38bdf8',
}
const giải_8_trước_ngày_lọc = computed(() => {
  const ngày_lọc = ngày_đang_lọc.value
  if (!ngày_lọc) return undefined
  const ngày = đổi_thời_điểm_thành_ngày(ngày_lọc.thời_điểm - MILI_GIÂY_MỖI_NGÀY)
  const các_số = (hàng_theo_ngày.value.get(ngày) ?? [])
    .map((hàng) => tách_giải_của_hàng(hàng).giải_8)
    .filter(Boolean)
  return { ngày, các_số: [...new Set(các_số)] }
})
const kiểu_số_lô_âm_lịch = (
  dòng: { ngày: string; thời_điểm: number },
  lần: number,
  số: string,
) => ({
  ...(có_ra_ngày_lọc(dòng.ngày, lần, số) ? { color: MÀU_SỐ_CÓ_RA, fontWeight: 'bold' } : {}),
  ...(dòng.thời_điểm !== ngày_đang_lọc.value?.thời_điểm && số_giống_nhau_giữa_các_năm.value.has(số)
    ? { textDecoration: 'underline', textUnderlineOffset: '3px' }
    : {}),
  ...(giải_8_trước_ngày_lọc.value?.các_số.includes(số) ? KIỂU_GẠCH_GIẢI_8 : {}),
})
// Option 5: tổng số lô (2 số cuối của mọi giải, mọi đài) của từng số 00–99 trong năm đang chọn, nhiều lô nhất ở trên;
// bằng nhau thì xếp theo số
const bảng_lô_nhiều_nhất = computed(() => {
  const tổng = new Map(SỐ_00_99.map((số) => [số, 0]))
  for (const [ngày, { lô }] of lô_2_con_theo_ngày.value) {
    if (năm_lọc.value && ngày.slice(-4) !== năm_lọc.value) continue
    for (const [số, lần] of lô) tổng.set(số, (tổng.get(số) ?? 0) + lần)
  }
  return [...tổng]
    .map(([số, lần]) => ({ số, lần }))
    .sort((a, b) => b.lần - a.lần || a.số.localeCompare(b.số))
})
// Đánh sao các số ở option 3. 1 sao: số thuộc top (mặc định 20) nhiều lô nhất trong 4 tháng liền trước ngày đó. 3 sao: thuộc top của năm đó tính từ 1/1
// nếu năm đã qua đủ 6 tháng (từ 1/7), chưa đủ thì của toàn bộ năm trước. Không tính chính ngày đó, để kết quả của ngày
// không tự đẩy số lên top; bằng nhau thì xếp theo số như option 5. Không phụ thuộc ô "năm"
const SỐ_THÁNG_TOP_LÔ = 4
const SỐ_THÁNG_TỐI_THIỂU_CỦA_NĂM = 6
// Chọn top bao nhiêu số thì được sao
const CÁC_TOP_LÔ = [3, 5, 7, 10, 15, 17, 20]
const số_lượng_top_lô = ref(20)
// đổi ngày sang số 1 lần thôi, vì top_lô được gọi nhiều lần
const lô_theo_thời_điểm = computed(() =>
  [...lô_2_con_theo_ngày.value].map(([ngày, { lô }]) => ({ lúc: đổi_ngày_thành_số(ngày), lô })),
)
// top số nhiều lô nhất từ từ_lúc tới trước đến_lúc
const top_lô = (từ_lúc: number, đến_lúc: number) => {
  const tổng = new Map<string, number>()
  for (const { lúc, lô } of lô_theo_thời_điểm.value) {
    if (lúc < từ_lúc || lúc >= đến_lúc) continue
    for (const [số, lần] of lô) tổng.set(số, (tổng.get(số) ?? 0) + lần)
  }
  return [...tổng]
    .sort(([a, la], [b, lb]) => lb - la || a.localeCompare(b))
    .slice(0, số_lượng_top_lô.value)
    .map(([số]) => số)
}
const top_lô_4_tháng = (thời_điểm: number) => {
  const d = new Date(thời_điểm)
  const [năm, tháng] = [d.getUTCFullYear(), d.getUTCMonth() - SỐ_THÁNG_TOP_LÔ]
  // tháng bắt đầu không có ngày đó (vd 30/2) thì lấy ngày cuối tháng
  const từ_lúc = Math.min(Date.UTC(năm, tháng, d.getUTCDate()), Date.UTC(năm, tháng + 1, 0))
  return top_lô(từ_lúc, thời_điểm)
}
const top_lô_năm = (thời_điểm: number) => {
  const d = new Date(thời_điểm)
  const năm = d.getUTCFullYear()
  return d.getUTCMonth() >= SỐ_THÁNG_TỐI_THIỂU_CỦA_NĂM
    ? { năm, các_số: top_lô(Date.UTC(năm, 0, 1), thời_điểm) }
    : { năm: năm - 1, các_số: top_lô(Date.UTC(năm - 1, 0, 1), Date.UTC(năm, 0, 1)) }
}
// Option 3, đang tìm 1 ngày âm: top 4 tháng (1 sao) và top năm (3 sao) tính từ dữ liệu trước ngày đang chọn:
// chọn hôm nay thì tới hết hôm qua, chọn hôm qua thì tới hết hôm kia...
// Mọi dòng dùng chung, kể cả dòng của năm cũ (vd dòng 11/11/2025 vẫn xét theo năm 2026)
const MÀU_1_SAO = '#facc15'
const MÀU_3_SAO = '#f472b6'
const top_lô_ngày_âm = computed(() => {
  const mốc = ngày_đang_lọc.value?.thời_điểm ?? lấy_hôm_nay()
  return {
    tới_ngày: đổi_thời_điểm_thành_ngày(mốc - MILI_GIÂY_MỖI_NGÀY),
    bốn_tháng: top_lô_4_tháng(mốc),
    năm: top_lô_năm(mốc),
  }
})
// Tổng hợp dự đoán G8 các ngày đang hiển thị (chỉ tính dự đoán đã có kết quả kỳ sau): số lô ra / số dự đoán / số dự đoán có ra,
// tính cả nhóm tổng G8 < 100 và riêng nhóm tổng G8 < 100
const tổng_hợp_g8_kỳ_sau = computed(() => {
  const tính = (chỉ_nhỏ_hơn_100: boolean) => {
    const các_kỳ = bảng_tổng_giải.value
      .filter((dòng) => !chỉ_nhỏ_hơn_100 || dòng.tổng[dòng.tổng.length - 1] < 100)
      .flatMap((dòng) => dòng.các_kỳ_sau)
      .filter((kỳ) => kỳ.lần !== undefined)
    return {
      dự_đoán: các_kỳ.length,
      có_ra: các_kỳ.filter((kỳ) => kỳ.lần).length,
      lô: các_kỳ.reduce((t, kỳ) => t + (kỳ.lần ?? 0), 0),
    }
  }
  return { tất_cả: tính(false), nhỏ_hơn_100: tính(true) }
})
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
    const các_tab = await tìm_các_tab_năm()
    const các_phần = await Promise.all(
      các_tab.map(async ([năm, link]) => {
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
    // mặc định năm nay, dù chưa có kết quả: chọn năm cũ thì option 0 hiện cả năm đó thay vì hôm nay, ngày mai, ngày mốt
    năm_lọc.value = năm_nay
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
  <div
    :style="{
      padding: '12px',
      fontSize: '19px',
      zoom: cỡ_chữ / 100,
      background: NỀN_TRANG,
      color: '#e5e7eb',
      colorScheme: 'dark', // ô chọn, nút, ô nhập và hộp 'Canvas' cố định cũng chuyển sang tông tối
      minHeight: '100vh',
    }"
  >
    <h3>{{ đếm_ngược_tết.nhãn }}</h3>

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
        , cỡ chữ
        <select v-model="cỡ_chữ">
          <option v-for="cỡ in CÁC_CỠ_CHỮ" :key="cỡ" :value="cỡ">{{ cỡ }}%</option>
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

      <!-- Home: trang mặc định, đang để trống -->
      <template v-if="lựa_chọn === 'home'" />

      <template v-else-if="lựa_chọn === 'cần_mua'">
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
            :style="{ width: '85px' }"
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
                      <br />
                      trực:
                      <b
                        title="bấm để lọc ở option 1"
                        :style="KIỂU_LIÊN_KẾT"
                        @click="sang_option_1_và_lọc('trực', ngày.thời_điểm)"
                        >{{ trực_ngày(ngày.thời_điểm) }}</b
                      >
                      <br />
                      xuất hành:
                      <b
                        v-for="xh in [ngày_xuất_hành(âm.ngày, âm.tháng)]"
                        :key="xh.tên"
                        title="bấm để lọc ở option 1"
                        :style="{ color: xh.tốt ? MÀU_KẾT_QUẢ : '#dc2626', ...KIỂU_LIÊN_KẾT }"
                        @click="sang_option_1_và_lọc('xuất_hành', ngày.thời_điểm)"
                        >{{ xh.tên }} ({{ xh.tốt ? 'tốt' : 'xấu' }})</b
                      >
                    </div>
                    <div v-if="ngày.nhãn">
                      <b>{{ ngày.nhãn }}</b>
                    </div>
                    <div :style="{ fontSize: '19px' }">
                      {{ thông_tin_ngày(ngày.thời_điểm).can_chi }}
                      <div
                        v-for="(cách, vị_trí_cách) in các_cách_hiển_thị(ngày.thời_điểm)"
                        :key="cách.tên"
                      >
                        <b
                          :style="{ color: MÀU_CÁCH[vị_trí_cách], ...KIỂU_LIÊN_KẾT }"
                          title="bấm để lọc ở option 1"
                          @click="sang_option_1_và_lọc(KHÓA_LỌC_CÁCH[vị_trí_cách], ngày.thời_điểm)"
                          >{{ cách.tên }}</b
                        >
                        ({{ cách.hành }}):
                        <template v-for="(số, vị_trí_số) in bốn_số_của_cách(cách)" :key="số">
                          <!-- thứ tự: chính, chính 2, phụ, phụ 2; 2 số đầu là số chính, 2 số sau là số phụ: nhỏ và mờ -->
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
                      <span
                        :style="KIỂU_LIÊN_KẾT"
                        title="bấm để lọc ở option 1"
                        @click="sang_option_1_và_lọc('bát_quái_can', ngày.thời_điểm)"
                        >bát quái theo can:</span
                      >
                      {{ quẻ.theo_can.quẻ.tên }} ({{ quẻ.theo_can.quẻ.hành }}) →
                      <b>{{ quẻ.theo_can.số }}</b
                      ><br />
                      <span
                        :style="KIỂU_LIÊN_KẾT"
                        title="bấm để lọc ở option 1"
                        @click="sang_option_1_và_lọc('bát_quái_chi', ngày.thời_điểm)"
                        >bát quái theo chi:</span
                      >
                      {{ quẻ.theo_chi.quẻ.tên }} ({{ quẻ.theo_chi.quẻ.hành }}) →
                      <b>{{ quẻ.theo_chi.số }}</b
                      ><br />
                      <b
                        :style="{ color: MÀU_MAI_HOA, ...KIỂU_LIÊN_KẾT }"
                        title="bấm để lọc ở option 1"
                        @click="sang_option_1_và_lọc('mai_hoa', ngày.thời_điểm)"
                        >mai hoa:</b
                      >
                      {{ quẻ.mai_hoa.thượng.tên }} /{{ quẻ.mai_hoa.hạ.tên }}, hào động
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
                        title="bấm để lọc ở option 1"
                        :style="{
                          color:
                            quẻ.mai_hoa.cát_hung === 'Đại cát' || quẻ.mai_hoa.cát_hung === 'Cát'
                              ? MÀU_KẾT_QUẢ
                              : '#dc2626',
                          ...KIỂU_LIÊN_KẾT,
                        }"
                        @click="sang_option_1_và_lọc('cát_hung', ngày.thời_điểm)"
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
                      :style="{
                        padding: '4px 12px',
                        whiteSpace: 'nowrap',
                        verticalAlign: 'top',
                        background: nền_đài(ngày, đài.đài),
                      }"
                    >
                      <b v-if="là_đài_chính(đài.đài, ngày.thời_điểm)" :style="{ color: '#d97706' }"
                        >★ {{ tên_đài(đài.đài) }} (chính)</b
                      >
                      <template v-else>{{ tên_đài(đài.đài) }}</template>
                    </td>
                    <td
                      v-for="(ô, i) in các_ô_của_dòng(đài)"
                      :key="i"
                      :style="{
                        padding: '4px 12px',
                        fontWeight: 'bold',
                        verticalAlign: 'top',
                        background: nền_đài(ngày, đài.đài),
                      }"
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
          <button v-if="đang_lọc_bảng" @click="bỏ_lọc_bảng">bỏ lọc tất cả</button>
          {{ dòng_bảng.length }} / {{ dữ_liệu_bảng.length }} ngày
          <span v-if="lọc_bảng.cặp_cát_hung">
            (<span :style="{ background: NỀN_NGÀY_TRƯỚC, padding: '0 6px' }">nền xám</span> = ngày
            hôm qua)
          </span>
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <label
            v-for="mục in THỨ_THEO_TUẦN"
            :key="mục.thứ"
            :style="{ marginLeft: '8px', whiteSpace: 'nowrap', cursor: 'pointer' }"
          >
            <input v-model="các_thứ_lọc_giải_8" type="checkbox" :value="mục.thứ" />
            {{ mục.nhãn }}
          </label>
          <button
            v-if="các_thứ_lọc_giải_8.length"
            :style="{ marginLeft: '8px' }"
            @click="các_thứ_lọc_giải_8 = []"
          >
            bỏ lọc thứ
          </button>
          <span v-else :style="{ marginLeft: '8px', opacity: 0.6 }">(không chọn = tất cả)</span>
        </div>
        <!-- dùng form để vừa Enter vừa bấm nút được: bàn phím số của iPhone không có phím Enter -->
        <form :style="{ marginTop: '6px' }" @submit.prevent="thêm_số_lọc_giải_8">
          lọc số giải 8 hôm qua
          <input
            v-model="số_đang_nhập_giải_8"
            inputmode="numeric"
            placeholder="vd 03"
            :style="{ width: '100px' }"
          />
          <button type="submit" :style="{ marginLeft: '6px' }">thêm</button>
          <button
            v-for="số in các_số_lọc_giải_8"
            :key="số"
            type="button"
            :title="`bỏ số ${số}`"
            :style="{ marginLeft: '6px', fontWeight: 'bold' }"
            @click="xóa_số_lọc_giải_8(số)"
          >
            {{ số }} ×
          </button>
          <button
            v-if="các_số_lọc_giải_8.length > 1"
            type="button"
            :style="{ marginLeft: '6px' }"
            @click="các_số_lọc_giải_8 = []"
          >
            xóa hết
          </button>
          <span v-if="lỗi_nhập_số_giải_8" :style="{ marginLeft: '6px', color: '#dc2626' }">
            chỉ nhập số từ 00 đến 99
          </span>
        </form>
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
        <!-- đang lọc: tổng hợp số chục 0x … 9x của cột kết quả các ngày khớp lọc -->
        <div v-if="đang_lọc_bảng && tổng_hợp_số_chục.tổng" :style="{ marginTop: '4px' }">
          số chục của kết quả ({{ tổng_hợp_số_chục.tổng }} số):
          <span
            v-for="(n, chục) in tổng_hợp_số_chục.đếm"
            :key="chục"
            :style="{
              marginLeft: '10px',
              whiteSpace: 'nowrap',
              fontWeight: n === tổng_hợp_số_chục.nhiều_nhất ? 'bold' : 'normal',
              color: n === tổng_hợp_số_chục.nhiều_nhất ? MÀU_KẾT_QUẢ : 'inherit',
            }"
          >
            {{ chục }}x: {{ n }}
            <span :style="{ fontSize: '15px', opacity: 0.6 }"
              >({{ ((n / tổng_hợp_số_chục.tổng) * 100).toFixed(0) }}%)</span
            >
          </span>
        </div>
        <div :style="{ marginTop: '6px' }">
          <template v-if="tổng_hợp_giải_8_hôm_sau.số_ngày">
            {{ tổng_hợp_giải_8_hôm_sau.số_ngày }} ngày đã có kết quả: giải 8 hôm qua ra
            <b :style="{ color: màu_xanh_đỏ(tổng_hợp_giải_8_hôm_sau.lô >= 2) }"
              >{{ tổng_hợp_giải_8_hôm_sau.lô }} lô</b
            >
            (chọn số ngẫu nhiên: khoảng {{ tổng_hợp_giải_8_hôm_sau.ngẫu_nhiên.toFixed(0) }} lô), có
            <b>{{ tổng_hợp_giải_8_hôm_sau.ngày_có_lô }}</b> ngày ra ít nhất 1 lô ({{
              (
                (tổng_hợp_giải_8_hôm_sau.ngày_có_lô / tổng_hợp_giải_8_hôm_sau.số_ngày) *
                100
              ).toFixed(0)
            }}%)
            <div>
              <b :style="{ color: MÀU_KẾT_QUẢ }"
                >{{ tổng_hợp_giải_8_hôm_sau.ngày_xanh }} ngày xanh</b
              >
              (từ 2 lô; thứ 7 đoán bằng 3 số và chủ nhật đoán bằng 4 số thì từ 3 lô),
              <b :style="{ color: MÀU_SỐ_CÓ_RA }"
                >{{ tổng_hợp_giải_8_hôm_sau.số_ngày - tổng_hợp_giải_8_hôm_sau.ngày_xanh }} ngày
                đỏ</b
              >
              (còn lại)
            </div>
          </template>
          <template v-else>chưa có ngày nào có kết quả</template>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '17px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in [...CỘT_CSV, ...CỘT_DỰ_ĐOÁN]"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 8px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                    background: màu_tiêu_đề_cột(tên),
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <!-- bấm vào dòng để tô nền xanh chữ trắng cho dễ nhìn, bấm lại để bỏ -->
              <tr
                v-for="{ d, dòng, là_ngày_trước } in dòng_bảng_hiển_thị"
                :key="d.ngày"
                :style="{
                  cursor: 'pointer',
                  background:
                    d.ngày === ngày_bảng_được_chọn
                      ? NỀN_DÒNG_CHỌN
                      : là_ngày_trước
                        ? NỀN_NGÀY_TRƯỚC
                        : 'transparent',
                  color: d.ngày === ngày_bảng_được_chọn ? '#fff' : 'inherit',
                  opacity: d.có_kết_quả ? 1 : 0.55,
                }"
                @click="ngày_bảng_được_chọn = ngày_bảng_được_chọn === d.ngày ? '' : d.ngày"
              >
                <td
                  v-for="(ô, i) in dòng_csv(d)"
                  :key="i"
                  :style="{
                    padding: '2px 8px',
                    verticalAlign: 'top',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.2)',
                  }"
                >
                  <template v-if="i === CHỈ_SỐ_CỘT_TẬP_SỐ">
                    <template v-for="(mục, vị_trí) in d.tập_số" :key="mục.số">
                      <span
                        :style="
                          mục.lần
                            ? {
                                color: d.ngày === ngày_bảng_được_chọn ? '#fecaca' : '#dc2626',
                                fontWeight: 'bold',
                              }
                            : {}
                        "
                        >{{ mục.số }}</span
                      >{{ vị_trí < d.tập_số.length - 1 ? ' ' : '' }}
                    </template>
                  </template>
                  <template v-else-if="cách_của_cột_số(d, i)">
                    <template v-for="(số, vị_trí) in cách_của_cột_số(d, i)!.số" :key="vị_trí">
                      <span
                        :style="
                          cách_của_cột_số(d, i)!.trúng.some((t) => t.số === số)
                            ? {
                                color: d.ngày === ngày_bảng_được_chọn ? '#fecaca' : '#dc2626',
                                fontWeight: 'bold',
                              }
                            : {}
                        "
                        >{{ số }}</span
                      >{{ vị_trí < 3 ? ' ' : '' }}
                    </template>
                  </template>
                  <template v-else>{{ ô }}</template>
                </td>
                <!-- các cột dự đoán từ hôm qua, mỗi đài 1 dòng; ngày không có thì để trống -->
                <template v-if="dòng">
                  <td
                    :style="{
                      padding: '2px 8px',
                      borderBottom: '1px solid rgba(128, 128, 128, 0.2)',
                      whiteSpace: 'nowrap',
                      verticalAlign: 'top',
                    }"
                  >
                    <div v-for="đài in dòng.các_đài" :key="đài.đài">
                      <span :style="{ display: 'inline-block', minWidth: '190px' }">{{
                        tên_đài(đài.đài)
                      }}</span>
                      <template v-for="(số, j) in đài.số" :key="j">
                        {{ số }}{{ j < đài.số.length - 1 ? ' / ' : '' }}
                      </template>
                    </div>
                  </td>
                  <!-- mỗi đài 1 dòng, cùng hàng với kết quả của đài đó -->
                  <td
                    :style="{
                      padding: '2px 8px',
                      borderBottom: '1px solid rgba(128, 128, 128, 0.2)',
                      whiteSpace: 'nowrap',
                      verticalAlign: 'top',
                    }"
                  >
                    <div v-for="đài in dòng.các_đài" :key="đài.đài">
                      <template v-if="đài.hiệu">
                        <b
                          :style="{ textDecoration: đài.hiệu_ra_hôm_sau ? 'underline' : 'none' }"
                          >{{ đài.hiệu.giá_trị }}</b
                        >
                        <span
                          v-if="đài.hiệu.chi_tiết.includes('+')"
                          :style="{ fontSize: '16px', opacity: 0.6 }"
                        >
                          ({{ đài.hiệu.chi_tiết }})</span
                        >
                      </template>
                      <template v-else>&nbsp;</template>
                    </div>
                  </td>
                  <template v-if="dòng.giải_8_hôm_qua">
                    <td
                      :style="{
                        padding: '2px 8px',
                        borderBottom: '1px solid rgba(128, 128, 128, 0.2)',
                        whiteSpace: 'nowrap',
                        verticalAlign: 'top',
                      }"
                    >
                      <!-- mỗi số 1 dòng: số (đài hôm qua) → số lô và các đài hôm sau có ra; số trúng (có ra) tô cam, số đang lọc gạch dưới -->
                      <div v-for="mục in dòng.giải_8_hôm_qua.các_số" :key="mục.số">
                        <b
                          :style="{
                            ...(mục.lần ? { color: màu_trong_dòng(d.ngày, '#f97316') } : {}),
                            ...(các_số_lọc_giải_8.includes(mục.số)
                              ? { textDecoration: 'underline', textUnderlineOffset: '3px' }
                              : {}),
                          }"
                          >{{ mục.số }}</b
                        >
                        <span :style="{ fontSize: '16px', opacity: 0.6 }">
                          ({{ mục.các_đài.map(tên_đài).join(', ') }})
                        </span>
                        <template v-if="dòng.giải_8_hôm_qua.có_kết_quả">
                          →
                          <b :style="{ opacity: mục.lần ? 1 : 0.5 }">{{ mục.lần }} lô</b>
                          <template v-if="mục.lần"
                            >:
                            {{ mục.theo_đài.map((x) => `${tên_đài(x.đài)} ×${x.lần}`).join(', ') }}
                          </template>
                        </template>
                      </div>
                    </td>
                    <td
                      :style="{
                        padding: '2px 8px',
                        borderBottom: '1px solid rgba(128, 128, 128, 0.2)',
                        whiteSpace: 'nowrap',
                        verticalAlign: 'top',
                      }"
                    >
                      <b
                        v-if="dòng.giải_8_hôm_qua.có_kết_quả"
                        :style="{
                          color: màu_trong_dòng(d.ngày, màu_xanh_đỏ(dòng.giải_8_hôm_qua.xanh)),
                        }"
                        >{{ dòng.giải_8_hôm_qua.tổng_lô }} lô</b
                      >
                    </td>
                    <!-- các số ra nhiều lô nhất của ngày dự đoán; số nào trùng giải 8 hôm qua thì tô cam -->
                    <td
                      :style="{
                        padding: '2px 8px',
                        borderBottom: '1px solid rgba(128, 128, 128, 0.2)',
                        minWidth: '220px',
                        verticalAlign: 'top',
                      }"
                    >
                      <template v-if="dòng.giải_8_hôm_qua.có_kết_quả">
                        <b>{{ dòng.giải_8_hôm_qua.nhiều_nhất.lần }} lô:</b>
                        <template v-for="số in dòng.giải_8_hôm_qua.nhiều_nhất.các_số" :key="số">
                          {{ ' '
                          }}<b
                            :style="
                              dòng.giải_8_hôm_qua.các_số.some((mục) => mục.số === số)
                                ? { color: màu_trong_dòng(d.ngày, '#f97316') }
                                : {}
                            "
                            >{{ số }}</b
                          >
                        </template>
                      </template>
                    </td>
                  </template>
                  <td
                    v-else
                    colspan="3"
                    :style="{ borderBottom: '1px solid rgba(128, 128, 128, 0.2)' }"
                  ></td>
                </template>
                <td
                  v-else
                  :colspan="CỘT_DỰ_ĐOÁN.length"
                  :style="{ borderBottom: '1px solid rgba(128, 128, 128, 0.2)' }"
                ></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'số_lô'">
        <div :style="{ marginTop: '6px' }">
          Số
          <select v-model="số_lô_chọn">
            <option v-for="mục in danh_sách_số_lô" :key="mục.số" :value="mục.số">
              {{ mục.số }} –
              {{
                mục.số_ngày === Infinity
                  ? 'chưa từng ra'
                  : mục.số_ngày === 0
                    ? 'vừa ra ngày mới nhất'
                    : `chưa ra ${mục.số_ngày} ngày`
              }}
            </option>
          </select>
          (xếp từ 00 đến 99) : số lô (2 số cuối của mọi giải, mọi đài) mỗi ngày. Mỗi dòng là 1 tuần,
          mới nhất ở trên.
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['Ngày', ...THỨ_TỪ_CHỦ_NHẬT]"
                  :key="tên"
                  :style="{
                    textAlign: tên === 'Ngày' ? 'left' : 'right',
                    padding: '2px 12px',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
              <!-- tổng số lô theo từng thứ trong phạm vi đang xem -->
              <tr :style="{ fontWeight: 'bold' }">
                <td :style="{ padding: '2px 12px' }">Tổng</td>
                <td
                  v-for="(mục, i) in bảng_số_lô.tổng_theo_thứ"
                  :key="i"
                  :style="{ padding: '2px 12px', textAlign: 'right', whiteSpace: 'nowrap' }"
                >
                  {{ mục.lô }}
                  <span :style="{ fontWeight: 'normal', opacity: 0.6 }">/ {{ mục.ngày }} ngày</span>
                </td>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in bảng_số_lô.các_tuần"
                :key="dòng.tuần"
                :style="{ borderTop: '1px solid rgba(128, 128, 128, 0.3)' }"
              >
                <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                  {{ dòng.các_ô[0].ngày.slice(0, 5) }} → {{ dòng.các_ô[6].ngày.slice(0, 5) }}
                </td>
                <td
                  v-for="ô in dòng.các_ô"
                  :key="ô.ngày"
                  :title="ô.ngày"
                  :style="{ padding: '2px 12px', textAlign: 'right', whiteSpace: 'nowrap' }"
                >
                  <template v-if="ô.lần !== undefined">
                    <!-- tổng lô (cam) : lô từng đài | ... ngày -->
                    <b v-if="ô.lần > 0" :style="{ color: '#f97316' }">{{ ô.lần }}</b>
                    <span v-else :style="{ opacity: 0.35 }">0</span>
                    <span
                      :title="ô.theo_đài.map((đài) => `${tên_đài(đài.đài)}: ${đài.lần}`).join(', ')"
                      :style="{ fontSize: '16px' }"
                      >:
                      <template v-for="(đài, k) in ô.theo_đài" :key="đài.đài"
                        ><template v-if="k"> | </template
                        ><b v-if="đài.lần > 0" :style="{ color: MÀU_KẾT_QUẢ }">{{ đài.lần }}</b
                        ><span v-else :style="{ opacity: 0.5 }">{{ đài.lần }}</span></template
                      ></span
                    >
                    <span :style="{ fontSize: '14px', opacity: 0.55 }">
                      - {{ ô.ngày.slice(0, 5) }}</span
                    >
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'lô_âm_lịch'">
        <div :style="{ marginTop: '6px' }">
          đánh sao các số thuộc
          <select v-model="số_lượng_top_lô">
            <option v-for="n in CÁC_TOP_LÔ" :key="n" :value="n">top {{ n }}</option>
          </select>
          , chọn ngày âm lịch
          <select v-model="ngày_âm_tìm">
            <option value="">tất cả các ngày</option>
            <option v-for="mục in các_ngày_gần" :key="mục.ngày" :value="mục.âm_lịch.slice(0, 10)">
              {{ mục.âm_lịch }} âm – {{ mục.nhãn }} ({{ mục.ngày }})
            </option>
          </select>
          <span v-if="ngày_âm_đã_chọn" :style="{ marginLeft: '6px' }">
            ngày {{ hai_chữ_số(ngày_âm_đã_chọn.ngày) }}/{{ hai_chữ_số(ngày_âm_đã_chọn.tháng) }} âm
            của tất cả các năm: {{ bảng_lô_âm_lịch.length }} dòng
          </span>
        </div>
        <div v-if="ngày_âm_đã_chọn" :style="{ marginTop: '6px' }">
          xem các số có ra vào ngày {{ ngày_đang_lọc?.âm_lịch }} âm không, chọn các số (số có ra thì
          <b :style="{ color: MÀU_SỐ_CÓ_RA }">màu đỏ</b>)
          <label
            v-for="lần in các_nhóm_lô"
            :key="lần"
            :style="{ marginLeft: '8px', whiteSpace: 'nowrap' }"
          >
            <input v-model="nhóm_lô_được_chọn" type="checkbox" :value="lần" />
            {{ lần }} lô
          </label>
        </div>
        <div :style="{ marginTop: '6px' }">
          Mỗi dòng là 1 ngày (chữ mờ là ngày dương), mới nhất ở trên. Số lô = 2 số cuối của mọi
          giải, mọi đài. Số không có lô nào thì không hiện.
          <template v-if="ngày_âm_đã_chọn">
            <div>
              <u>gạch dưới</u> = số có lô ở ít nhất 2 năm khác nhau (không tính ngày đang lọc)
            </div>
            <div v-if="giải_8_trước_ngày_lọc">
              <span :style="KIỂU_GẠCH_GIẢI_8">gạch xanh trên đầu</span>
              = số thuộc giải 8 ngày {{ giải_8_trước_ngày_lọc.ngày }}, là ngày trước ngày đang lọc
              ({{ giải_8_trước_ngày_lọc.các_số.join(', ') || 'chưa có kết quả' }})
            </div>
            <div>
              <span :style="{ color: MÀU_1_SAO }">★</span> = thuộc top {{ số_lượng_top_lô }} số ra
              nhiều lô nhất trong {{ SỐ_THÁNG_TOP_LÔ }} tháng gần nhất (tới hết
              {{ top_lô_ngày_âm.tới_ngày }})
            </div>
            <div>
              <span :style="{ color: MÀU_3_SAO }">★★★</span> = thuộc top {{ số_lượng_top_lô }} của
              năm {{ top_lô_ngày_âm.năm.năm }} (năm chưa đủ {{ SỐ_THÁNG_TỐI_THIỂU_CỦA_NĂM }}
              tháng thì tính toàn bộ năm trước)
            </div>
          </template>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <!-- tiêu đề cột số được xuống dòng để bảng vừa màn hình điện thoại -->
                <th
                  v-for="(tên, i) in ['Ngày âm lịch', 'Các số có lô (từ ít tới nhiều)']"
                  :key="tên"
                  :style="{
                    textAlign: 'left',
                    padding: '2px 12px',
                    whiteSpace: i === 0 ? 'nowrap' : 'normal',
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in bảng_lô_âm_lịch"
                :key="dòng.ngày"
                :style="{ borderTop: '1px solid rgba(128, 128, 128, 0.3)' }"
              >
                <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  <!-- chỉ hôm nay và 30 ngày trước đó bấm được -->
                  <b
                    v-if="bấm_được_ngày_âm(dòng.thời_điểm)"
                    title="bấm để tìm ngày âm này ở tất cả các năm"
                    :style="KIỂU_LIÊN_KẾT"
                    @click="tìm_theo_dòng(dòng.âm_lịch)"
                    >{{ dòng.âm_lịch }}</b
                  >
                  <b v-else>{{ dòng.âm_lịch }}</b>
                  <div :style="{ fontSize: '16px', opacity: 0.6 }">
                    {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                  </div>
                </td>
                <td :style="{ padding: '4px 12px' }">
                  <!-- chỉ dòng hôm nay mới có thể chưa có kết quả -->
                  <span v-if="dòng.các_nhóm.length === 0" :style="{ opacity: 0.6 }">
                    hôm nay chưa có kết quả
                  </span>
                  <!-- mỗi nhóm: số lô (cam) rồi các số có đúng số lô đó; đang lọc 1 ngày âm thì mỗi nhóm 1 hàng -->
                  <span
                    v-for="[lần, các_số] in dòng.các_nhóm"
                    :key="lần"
                    :style="{
                      display: ngày_âm_đã_chọn ? 'block' : 'inline-block',
                      marginRight: '20px',
                    }"
                  >
                    <b :style="{ color: '#f97316' }">{{ lần }} lô:</b>
                    <template v-for="số in các_số" :key="số">
                      {{ ' '
                      }}<span :style="{ whiteSpace: 'nowrap' }"
                        ><span :style="kiểu_số_lô_âm_lịch(dòng, lần, số)">{{ số }}</span
                        ><span
                          v-if="ngày_âm_đã_chọn && top_lô_ngày_âm.bốn_tháng.includes(số)"
                          :style="{ color: MÀU_1_SAO, fontSize: '14px' }"
                          >★</span
                        ><span
                          v-if="ngày_âm_đã_chọn && top_lô_ngày_âm.năm.các_số.includes(số)"
                          :style="{ color: MÀU_3_SAO, fontSize: '14px' }"
                          >★★★</span
                        ></span
                      >
                    </template>
                  </span>
                  <!-- các số của nhóm đang chọn vào ngày âm đang lọc: số có ra thì tô nền kèm số lô, không ra thì mờ -->
                  <div
                    v-for="mục in [so_với_ngày_lọc?.get(dòng.ngày)].filter((m) => m !== undefined)"
                    :key="mục.ngày_lọc.ngày"
                    :style="{
                      marginTop: '4px',
                      paddingLeft: '10px',
                      borderLeft: `3px solid ${MÀU_KẾT_QUẢ}`,
                    }"
                  >
                    <template v-if="mục.số_ra === 0">
                      so với {{ mục.ngày_lọc.âm_lịch }} âm ({{ mục.ngày_lọc.ngày }}): chưa có kết
                      quả
                    </template>
                    <template v-else>
                      so với {{ mục.ngày_lọc.âm_lịch }} âm ({{ mục.ngày_lọc.ngày }}):
                      <span :style="{ fontSize: '16px', opacity: 0.6 }"
                        >cả ngày ra {{ mục.số_ra }} / 100 số, {{ mục.số_lô }} lô</span
                      >
                      <div v-for="nhóm in mục.các_nhóm" :key="nhóm.lần">
                        <b :style="{ color: '#f97316' }">{{ nhóm.lần }} lô:</b>
                        <b :style="{ color: nhóm.có_ra ? MÀU_KẾT_QUẢ : '#dc2626' }">
                          ra {{ nhóm.có_ra }} / {{ nhóm.kết_quả.length }} số ({{
                            ((nhóm.có_ra / nhóm.kết_quả.length) * 100).toFixed(0)
                          }}%), {{ nhóm.số_lô }} lô:</b
                        >
                        <template v-for="số in nhóm.kết_quả" :key="số.số">
                          {{ ' '
                          }}<span
                            :style="
                              số.lần
                                ? {
                                    background: NỀN_LÔ_KỲ_SAU,
                                    color: '#111827',
                                    padding: '0 3px',
                                    borderRadius: '3px',
                                  }
                                : { opacity: 0.45 }
                            "
                            >{{ số.số }}{{ số.lần ? `×${số.lần}` : '' }}</span
                          >
                        </template>
                      </div>
                      <div v-if="mục.các_nhóm.length === 0">
                        ngày {{ dòng.âm_lịch }} không có số nào thuộc nhóm đang chọn
                      </div>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'lô_nhiều_nhất'">
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['STT', 'Số', 'Tổng số lô']"
                  :key="tên"
                  :style="{
                    textAlign: tên === 'Số' ? 'left' : 'right',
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
                v-for="(dòng, i) in bảng_lô_nhiều_nhất"
                :key="dòng.số"
                :style="{ borderTop: '1px solid rgba(128, 128, 128, 0.3)' }"
              >
                <td :style="{ padding: '2px 12px', textAlign: 'right', opacity: 0.6 }">
                  {{ i + 1 }}
                </td>
                <td :style="{ padding: '2px 12px', fontWeight: 'bold' }">{{ dòng.số }}</td>
                <td :style="{ padding: '2px 12px', textAlign: 'right' }">
                  {{ dòng.lần.toLocaleString('vi-VN') }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'tổng_giải'">
        <!-- đưa ra body để không bị bảng cuộn ngang cắt mất và không lệch vị trí theo cỡ chữ (zoom) -->
        <Teleport to="body">
          <div
            v-if="chú_thích_thần_số"
            :style="{
              position: 'fixed',
              left: `${chú_thích_thần_số.x}px`,
              top: `${chú_thích_thần_số.y}px`,
              zIndex: 1000,
              pointerEvents: 'none',
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid #6b7280',
              background: '#1f2937',
              color: '#e5e7eb',
              fontSize: '16px',
              whiteSpace: 'nowrap',
            }"
          >
            <div v-for="nội_dung in chú_thích_thần_số.dòng" :key="nội_dung">{{ nội_dung }}</div>
          </div>
        </Teleport>
        <div :style="{ marginTop: '6px' }">
          Lọc theo thứ
          <select v-model="thứ_lọc_tổng">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          , cùng ngày
          <select v-model="ngày_lọc_tổng">
            <option value="">tất cả</option>
            <option v-for="n in 31" :key="n" :value="n">{{ n }}</option>
          </select>
          của các tháng, cách nhau
          <select v-model="cách_ngày_lọc_tổng">
            <option value="">tất cả</option>
            <option v-for="n in SỐ_NGÀY_CÁCH_LỌC" :key="n" :value="n">{{ n }} ngày</option>
          </select>
          , thần số học
          <select v-model="thần_số_lọc_tổng">
            <option value="">tất cả</option>
            <option v-for="mục in các_thần_số_có_ngày" :key="mục.số" :value="mục.số">
              {{ hai_chữ_số(mục.số) }} – {{ mục.ý_nghĩa }}
            </option>
          </select>
          ({{ bảng_tổng_giải.length }} ngày)
        </div>
        <!-- tổng hợp dự đoán G8 (chỉ hiện khi đang lọc) -->
        <div
          v-if="
            thứ_lọc_tổng !== '' ||
            ngày_lọc_tổng !== '' ||
            cách_ngày_lọc_tổng !== '' ||
            thần_số_lọc_tổng !== ''
          "
          :style="{ marginTop: '6px' }"
        >
          <div
            v-for="mục in [
              { nhãn: 'tổng (gồm cả tổng G8 < 100)', giá_trị: tổng_hợp_g8_kỳ_sau.tất_cả },
              { nhãn: 'tổng G8 < 100', giá_trị: tổng_hợp_g8_kỳ_sau.nhỏ_hơn_100 },
            ]"
            :key="mục.nhãn"
          >
            G8 {{ mục.nhãn }}: <b :style="{ color: '#dc2626' }">{{ mục.giá_trị.lô }} lô</b> /
            <b>{{ mục.giá_trị.dự_đoán }} dự đoán</b> ({{ mục.giá_trị.có_ra }} dự đoán có lô)
          </div>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'Ngày',
                    'Ngày × tháng',
                    'Thần số học',
                    'Đài',
                    ...TÊN_CÁC_CỘT_SỐ,
                    'Cộng các tổng',
                    'Lô ra nhiều',
                    'G8 2 số cuối → kỳ sau',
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
              <!-- mỗi ngày: mỗi đài 1 dòng số, cuối cùng là dòng tổng theo chiều dọc -->
              <template v-for="dòng in bảng_tổng_giải" :key="dòng.ngày">
                <tr
                  v-for="(đài, vị_trí) in dòng.các_đài"
                  :key="đài.đài"
                  :style="{
                    borderTop:
                      vị_trí === 0
                        ? '1px solid currentColor'
                        : '1px dashed rgba(128, 128, 128, 0.5)',
                  }"
                >
                  <td
                    v-if="vị_trí === 0"
                    :rowspan="dòng.các_đài.length + 1"
                    :style="{ padding: '2px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                  >
                    {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                  </td>
                  <!-- ngày × tháng lấy 2 số cuối, kèm số lô đó ra trong ngày; ra từ 1 lần thì tô đỏ -->
                  <td
                    v-if="vị_trí === 0"
                    :rowspan="dòng.các_đài.length + 1"
                    :style="{ padding: '2px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                  >
                    <b :style="dòng.lần_ngày_nhân_tháng ? { color: '#dc2626' } : {}">{{
                      dòng.số_ngày_nhân_tháng
                    }}</b>
                    <span :style="{ opacity: dòng.lần_ngày_nhân_tháng ? 1 : 0.5 }">
                      ({{ dòng.lần_ngày_nhân_tháng }} lô)</span
                    >
                  </td>
                  <!-- thần số học: cộng các chữ số của ngày/tháng/năm rồi rút gọn (giữ 11, 22, 33);
                       lô của số đó (8 → 08) ra trong ngày từ 1 lần thì tô đỏ -->
                  <td
                    v-if="vị_trí === 0"
                    :rowspan="dòng.các_đài.length + 1"
                    :style="{
                      padding: '2px 12px',
                      whiteSpace: 'nowrap',
                      verticalAlign: 'top',
                      cursor: 'help',
                    }"
                    @mousemove="hiện_chú_thích_thần_số($event, dòng)"
                    @mouseleave="chú_thích_thần_số = null"
                  >
                    <b :style="dòng.lần_thần_số ? { color: '#dc2626' } : {}">{{
                      dòng.lô_thần_số
                    }}</b>
                    <span :style="{ opacity: dòng.lần_thần_số ? 1 : 0.5 }">
                      ({{ dòng.lần_thần_số }} lô)</span
                    >
                    <div :style="{ fontSize: '16px', opacity: 0.6 }">
                      {{ dòng.thần_số.ý_nghĩa }}
                    </div>
                  </td>
                  <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                    {{ tên_đài(đài.đài) }}
                  </td>
                  <td
                    v-for="(_, i) in TÊN_CÁC_CỘT_SỐ"
                    :key="i"
                    :style="{ padding: '2px 12px', textAlign: 'right', whiteSpace: 'nowrap' }"
                  >
                    {{ đài.các_số[i] ?? '' }}
                  </td>
                  <td />
                  <td />
                  <td />
                </tr>
                <tr
                  :style="{ borderTop: '1px dashed rgba(128, 128, 128, 0.5)', fontWeight: 'bold' }"
                >
                  <td :style="{ padding: '2px 12px' }">Tổng</td>
                  <td
                    v-for="(tổng, i) in dòng.tổng"
                    :key="i"
                    :style="{ padding: '2px 12px', textAlign: 'right', whiteSpace: 'nowrap' }"
                  >
                    <!-- G5, G6.1–G6.3: hiện 4 số cuối không dấu chấm (7.563 → 7563), rê chuột xem tổng đầy đủ -->
                    <span
                      v-if="CHỈ_SỐ_CỘT_BỐN_SỐ.includes(i)"
                      :title="`tổng ${tổng.toLocaleString('vi-VN')}`"
                      >{{ bốn_số_cuối(tổng) }}</span
                    >
                    <template v-else>{{ tổng.toLocaleString('vi-VN') }}</template>
                  </td>
                  <!-- cộng tất cả các tổng cột lại -->
                  <td :style="{ padding: '2px 12px', textAlign: 'right', whiteSpace: 'nowrap' }">
                    {{ dòng.tổng.reduce((t, số) => t + số, 0).toLocaleString('vi-VN') }}
                  </td>
                  <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                    <template v-if="dòng.lô_nhiều.length">
                      <span
                        v-for="lô in dòng.lô_nhiều"
                        :key="lô.số"
                        :title="
                          lô.các_kỳ_sau
                            .filter((kỳ) => kỳ.lần !== undefined)
                            .map((kỳ) => `${kỳ.nhãn} ra ${kỳ.lần} lần`)
                            .join(', ') || undefined
                        "
                        :style="{
                          marginRight: '10px',
                          ...(lô.các_kỳ_sau.some((kỳ) => kỳ.lần)
                            ? {
                                background: NỀN_LÔ_KỲ_SAU,
                                color: '#111827',
                                padding: '0 3px',
                                borderRadius: '3px',
                              }
                            : {}),
                        }"
                      >
                        {{ lô.số }}×{{ lô.lần }}
                        <b v-for="kỳ in lô.các_kỳ_sau.filter((k) => k.lần)" :key="kỳ.nhãn"
                          >→ {{ kỳ.nhãn }} ×{{ kỳ.lần }}
                        </b>
                      </span>
                    </template>
                    <span v-else :style="{ opacity: 0.4 }">-</span>
                  </td>
                  <!-- 2 số cuối tổng G8, đỏ nếu kỳ sau (theo bộ lọc; không lọc: tuần sau và tháng sau) ra từ 1 lô -->
                  <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                    <b :style="dòng.các_kỳ_sau.some((kỳ) => kỳ.lần) ? { color: '#dc2626' } : {}">{{
                      dòng.số_g8
                    }}</b>
                    <span
                      v-if="dòng.tổng[dòng.tổng.length - 1] < 100"
                      :style="{ marginLeft: '6px', fontSize: '16px', color: '#f97316' }"
                      >[tổng G8 {{ dòng.tổng[dòng.tổng.length - 1] }} &lt; 100]</span
                    >
                    <span
                      v-for="kỳ in dòng.các_kỳ_sau"
                      :key="kỳ.nhãn"
                      :style="{ marginLeft: '10px' }"
                    >
                      {{ kỳ.nhãn }} ({{ kỳ.ngày }}):
                      <b v-if="kỳ.lần" :style="{ color: '#dc2626' }">{{ kỳ.lần }} lô</b>
                      <span v-else-if="kỳ.lần === 0" :style="{ opacity: 0.5 }">0</span>
                      <span v-else :style="{ opacity: 0.5 }">chưa có kết quả</span>
                    </span>
                  </td>
                </tr>
              </template>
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

<style scoped>
/* Ô chọn, ô nhập, nút cao hơn mặc định cho dễ bấm trên điện thoại lẫn máy tính. Chữ từ 16px để iPhone không tự phóng to
   trang khi bấm vào ô; đặt nền và viền riêng vì Safari bỏ qua chiều cao của ô chọn kiểu mặc định */
select,
input:not([type='checkbox']),
button {
  box-sizing: border-box;
  min-height: 40px;
  max-width: 100%;
  margin-top: 3px;
  margin-bottom: 3px;
  padding: 4px 10px;
  font-size: 17px;
  color: inherit;
  background-color: #1f2937;
  border: 1px solid #6b7280;
  border-radius: 6px;
  vertical-align: middle;
}
select,
button,
input[type='checkbox'] {
  cursor: pointer;
}
input[type='checkbox'] {
  width: 20px;
  height: 20px;
  vertical-align: middle;
}
</style>
