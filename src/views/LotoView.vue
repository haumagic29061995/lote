<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'

import { TÊN_ĐÀI_XSMN, ĐÀI_CHÍNH_THEO_THỨ, ngày_xuất_hành } from '@/constants/lote'
import { tách_csv, tìm_các_tab_năm } from '@/composables/loto'
import {
  bát_quái_ngày,
  can_của_số,
  ngày_âm_lịch,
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
  | 'dự_đoán_3_số'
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
    nhãn: '2. Tổng mỗi cột kết quả theo chiều dọc (cộng các đài trong ngày)',
    nhãn_ngắn: '2. Tổng mỗi cột',
  },
  {
    giá_trị: 'lô_âm_lịch',
    nhãn: '3. Xem lô theo ngày âm lịch: mỗi ngày kèm cùng ngày âm của các năm trước, xếp từ ít tới nhiều',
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
  {
    giá_trị: 'dự_đoán_3_số',
    nhãn: '6. Dự đoán mỗi ngày 3 số ra nhiều nhất ở cùng thứ các tuần trước',
    nhãn_ngắn: '6. Dự đoán 3 số',
  },
  { giá_trị: 'dữ_liệu_gốc', nhãn: 'Dữ liệu gốc', nhãn_ngắn: 'Dữ liệu gốc' },
]
const NỀN_TRANG = 'rgb(7 4 28)'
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
// Bật ô chọn thì các dòng cùng tuần (chủ nhật → thứ 7, như option 4) cùng 1 màu nền, sang tuần khác thì đổi qua lại 2 màu. Đổi theo các
// dòng đang hiện nên lọc bỏ bớt tuần thì 2 tuần kề nhau vẫn khác màu. Dòng hôm qua (nền xám) giữ nền xám
const tô_theo_tuần = ref(false)
const CÁC_NỀN_TUẦN = ['rgba(59, 130, 246, 0.22)', 'rgba(245, 158, 11, 0.2)']
const nền_tuần_theo_ngày = computed(() => {
  const theo_ngày = new Map<string, string>()
  if (!tô_theo_tuần.value) return theo_ngày
  let [nhóm, tuần_trước] = [-1, NaN]
  for (const { d, là_ngày_trước } of dòng_bảng_hiển_thị.value) {
    if (là_ngày_trước) continue
    const thời_điểm = đổi_ngày_thành_số(d.ngày)
    const chủ_nhật = thời_điểm - new Date(thời_điểm).getUTCDay() * MILI_GIÂY_MỖI_NGÀY
    if (chủ_nhật !== tuần_trước) nhóm++
    tuần_trước = chủ_nhật
    theo_ngày.set(d.ngày, CÁC_NỀN_TUẦN[nhóm % CÁC_NỀN_TUẦN.length])
  }
  return theo_ngày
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
// Số dự đoán từ kỳ trước mà ngày đó có ra thì tô nền này. Kỳ trước: không lọc = hôm qua, lọc thứ = tuần trước, lọc ngày = tháng trước;
// chọn "3 tuần trước" thì luôn là cùng thứ cách đúng 21 ngày, tự nhập thì cách đúng số ngày đã nhập
const NỀN_LÔ_RA_LẠI = '#fca5a5'
const thứ_lọc_tổng = ref<'' | number>(new Date(lấy_hôm_nay()).getUTCDay()) // mặc định thứ của hôm nay; '' = tất cả các thứ
const ngày_lọc_tổng = ref<'' | number>('') // '' = tất cả; còn lại = ngày trong tháng (1–31), vd 14 → 14/10, 14/11...
// Số ngày tự nhập ở Home, option 2 (lấy số của đúng ngày cách đó bao nhiêu ngày) và option 6 (cộng bao nhiêu ngày gần nhất).
// Chỉ tính lại khi nhập xong (Enter hoặc bấm ra ngoài) vì tính cả năm khá nặng; nhập sai thì ô trở về số cũ
const SỐ_NGÀY_TỐI_ĐA = 1000
const số_ngày_tự_nhập = reactive({ home: 1, tổng: 1, dự_đoán: 30 })
const nhập_số_ngày = (nơi: keyof typeof số_ngày_tự_nhập, sự_kiện: Event) => {
  const ô = sự_kiện.target as HTMLInputElement
  const n = Number(ô.value)
  if (Number.isInteger(n) && n >= 1) số_ngày_tự_nhập[nơi] = Math.min(n, SỐ_NGÀY_TỐI_ĐA)
  ô.value = String(số_ngày_tự_nhập[nơi])
}
const KIỂU_Ô_SỐ_NGÀY = { width: '85px', marginLeft: '6px' }
// '' = theo bộ lọc: hôm qua, tuần trước hoặc tháng trước
const cách_dự_đoán_tổng = ref<'' | '3_tuần' | 'tự_nhập'>('')
// Lọc ngày không đi cùng lọc thứ và 3 tuần trước: chọn bên này thì bên kia về mặc định
watch(thứ_lọc_tổng, (thứ) => {
  if (thứ !== '') ngày_lọc_tổng.value = ''
})
watch(ngày_lọc_tổng, (ngày) => {
  if (ngày === '') return
  thứ_lọc_tổng.value = ''
  if (cách_dự_đoán_tổng.value === '3_tuần') cách_dự_đoán_tổng.value = ''
})
watch(cách_dự_đoán_tổng, (cách) => {
  if (cách === '3_tuần') ngày_lọc_tổng.value = ''
})
const nhãn_kỳ_trước_theo_lọc = computed(() =>
  thứ_lọc_tổng.value !== '' ? 'tuần trước' : ngày_lọc_tổng.value !== '' ? 'tháng trước' : 'hôm qua',
)
const nhãn_kỳ_trước = computed(() =>
  cách_dự_đoán_tổng.value === '3_tuần'
    ? '3 tuần trước'
    : cách_dự_đoán_tổng.value === 'tự_nhập'
      ? `${số_ngày_tự_nhập.tổng} ngày trước`
      : nhãn_kỳ_trước_theo_lọc.value,
)
// Lùi / tiến tới tháng gần nhất có ngày đó (vd 31/3 lùi về 31/1 vì tháng 2 không có ngày 31)
const cùng_ngày_tháng_khác = (năm: number, tháng: number, ngày: number, bước: 1 | -1) => {
  let lúc = Date.UTC(năm, tháng, ngày)
  while (new Date(lúc).getUTCDate() !== ngày) {
    tháng += bước
    lúc = Date.UTC(năm, tháng, ngày)
  }
  return lúc
}
const lấy_kỳ_trước = (thời_điểm: number) => {
  if (cách_dự_đoán_tổng.value === '3_tuần') return thời_điểm - 21 * MILI_GIÂY_MỖI_NGÀY
  if (cách_dự_đoán_tổng.value === 'tự_nhập')
    return thời_điểm - số_ngày_tự_nhập.tổng * MILI_GIÂY_MỖI_NGÀY
  if (thứ_lọc_tổng.value !== '') return thời_điểm - 7 * MILI_GIÂY_MỖI_NGÀY
  if (ngày_lọc_tổng.value === '') return thời_điểm - MILI_GIÂY_MỖI_NGÀY
  const d = new Date(thời_điểm)
  return cùng_ngày_tháng_khác(d.getUTCFullYear(), d.getUTCMonth() - 1, d.getUTCDate(), -1)
}
// Tổng từng cột, 2 số cuối của cộng các tổng và lô ra nhiều (từ 2 lần trở lên, mọi đài, nhiều nhất trước) của 1 ngày;
// undefined nếu ngày đó chưa có kết quả
const tính_tổng_của_ngày = (ngày: string) => {
  const lô = lô_2_con_theo_ngày.value.get(ngày)?.lô
  if (!lô?.size) return undefined
  const tổng = Array<number>(TÊN_CÁC_CỘT_SỐ.length).fill(0)
  const các_đài = (hàng_theo_ngày.value.get(ngày) ?? []).map((hàng) => {
    const các_số = hàng[2].split(/\s+/).filter(Boolean)
    các_số.forEach((số, i) => {
      if (i < tổng.length) tổng[i] += Number(số)
    })
    return { đài: hàng[0], các_số }
  })
  const cộng_các_tổng = tổng.reduce((t, số) => t + số, 0)
  const lô_nhiều = [...lô]
    .filter(([, lần]) => lần >= 2)
    .sort(([a, la], [b, lb]) => lb - la || a.localeCompare(b))
    .map(([số, lần]) => ({ số, lần }))
  return {
    lô,
    các_đài,
    tổng,
    cộng_các_tổng,
    lô_cộng_tổng: hai_chữ_số(cộng_các_tổng % 100),
    lô_nhiều,
  }
}
// Thứ tự các số ở cột "Lô ra nhiều" của option 2: số ra nhiều lần hơn luôn đứng trước, ô chọn này chỉ xếp các số có cùng số lần:
// false = mặc định, 00 → 99; true = giải 8 → giải đặc biệt của kỳ trước, như option 3. Home luôn dùng thứ tự mặc định
const xếp_lô_nhiều_từ_giải_8 = ref(false)
const xếp_lô_nhiều = <T extends { số: string; lần: number }>(lô_nhiều: T[], ngày: string) => {
  if (!xếp_lô_nhiều_từ_giải_8.value) return lô_nhiều
  const vị_trí = new Map([...lô_từ_giải_8(ngày)].map((số, i) => [số, i]))
  const lấy_vị_trí = (số: string) => vị_trí.get(số) ?? vị_trí.size
  return [...lô_nhiều].sort((a, b) => b.lần - a.lần || lấy_vị_trí(a.số) - lấy_vị_trí(b.số))
}
// Dự đoán cho 1 ngày từ kỳ trước: 2 số cuối của tổng từng cột (ĐB → G8), của cộng các tổng, và lô ra nhiều của kỳ trước, kèm số lần ra trong ngày
// được dự đoán (ra = undefined khi ngày đó chưa có kết quả). Kỳ trước không có kết quả thì undefined
const dự_đoán_từ_kỳ_trước = (thời_điểm: number) => {
  const ngày_trước = đổi_thời_điểm_thành_ngày(lấy_kỳ_trước(thời_điểm))
  const trước = tính_tổng_của_ngày(ngày_trước)
  if (!trước) return undefined
  const lô = lô_2_con_theo_ngày.value.get(đổi_thời_điểm_thành_ngày(thời_điểm))?.lô
  const ra = (số: string) => (lô?.size ? (lô.get(số) ?? 0) : undefined)
  const các_cột = trước.tổng.map((tổng) => {
    const số = hai_chữ_số(tổng % 100)
    return { số, ra: ra(số) }
  })
  const cộng_tổng = { số: trước.lô_cộng_tổng, ra: ra(trước.lô_cộng_tổng) }
  const các_dự_đoán = [...các_cột, cộng_tổng]
  return {
    ngày_trước,
    các_cột,
    cộng_tổng,
    // cột Đài: tổng số lô ra trên số dự đoán của các cột bên phải (ĐB → G8 và cộng các tổng), cộng theo từng cột
    số_dự_đoán: các_dự_đoán.length,
    tổng_lô_ra: các_dự_đoán.reduce((t, { ra }) => t + (ra ?? 0), 0),
    lô_nhiều: xếp_lô_nhiều(trước.lô_nhiều, ngày_trước).map(({ số, lần }) => ({
      số,
      lần,
      ra: ra(số),
    })),
    // cột Ngày: tổng số lô ra của các số dự đoán ở cột "Lô ra nhiều"
    tổng_lô_nhiều_ra: trước.lô_nhiều.reduce((t, { số }) => t + (ra(số) ?? 0), 0),
  }
}
const bảng_tổng_giải = computed(() =>
  [...hàng_theo_ngày.value.entries()]
    .filter(([ngày]) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .filter(
      ([ngày]) => ngày_lọc_tổng.value === '' || Number(ngày.split('/')[0]) === ngày_lọc_tổng.value,
    )
    .filter(
      ([ngày]) =>
        thứ_lọc_tổng.value === '' ||
        new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === thứ_lọc_tổng.value,
    )
    .flatMap(([ngày]) => {
      const kết_quả = tính_tổng_của_ngày(ngày)
      const thời_điểm = đổi_ngày_thành_số(ngày)
      return kết_quả ? [{ ngày, thời_điểm, kết_quả, dự_đoán: dự_đoán_từ_kỳ_trước(thời_điểm) }] : []
    })
    .sort((a, b) => b.thời_điểm - a.thời_điểm),
)
const KIỂU_NHÃN_DỰ_ĐOÁN = { fontSize: '15px', fontWeight: 'normal', opacity: 0.6 }
// Cột "Ngày" và "Đài": số lô ra trên số dự đoán từ mức này trở lên là lời (xanh), ít hơn là lỗ (đỏ): thứ 7 từ 2 lô trên 3 dự đoán,
// các ngày khác từ 3 lô trên 5 dự đoán. Nhân chéo để không lệch do chia số lẻ. Ngày chưa có kết quả hoặc không có dự đoán thì không tô
const kiểu_lời_lỗ = (
  { thời_điểm, kết_quả }: { thời_điểm: number; kết_quả?: object },
  số_lô: number,
  số_dự_đoán: number,
) => {
  if (!kết_quả || !số_dự_đoán) return {}
  const [lô, dự_đoán] = new Date(thời_điểm).getUTCDay() === 6 ? [2, 3] : [3, 5]
  return { color: màu_xanh_đỏ(số_lô * dự_đoán >= số_dự_đoán * lô) }
}
// Cột "Lô ra nhiều": mỗi hàng ngang 3 số, thẳng cột, tối đa 5 hàng (cột đầu là vị trí 1, 4, 7, 10, 13). Từ số thứ 16 thì xếp dọc xuống
// cột thứ 4, đủ 5 số nữa thì sang cột kế
const KIỂU_LƯỚI_3_SỐ = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, max-content)',
  gridAutoColumns: 'max-content',
  justifyItems: 'start',
  gap: '8px 14px',
  whiteSpace: 'nowrap',
}
const SỐ_HÀNG_TỐI_ĐA = 5
const ô_trong_lưới = (i: number) => {
  const dư = i - 3 * SỐ_HÀNG_TỐI_ĐA
  return dư < 0
    ? { gridRow: Math.floor(i / 3) + 1, gridColumn: (i % 3) + 1 }
    : { gridRow: (dư % SỐ_HÀNG_TỐI_ĐA) + 1, gridColumn: 4 + Math.floor(dư / SỐ_HÀNG_TỐI_ĐA) }
}
const kiểu_số_dự_đoán = (ra: number | undefined) =>
  ra ? { background: NỀN_LÔ_RA_LẠI, color: '#111827', padding: '0 3px', borderRadius: '3px' } : {}
// Dòng đầu bảng: kỳ tới chưa có kết quả, chỉ có dự đoán. Kỳ tới = ngày đầu tiên sau ngày có kết quả mới nhất khớp bộ lọc.
// Chỉ hiện khi đang xem tất cả các năm, năm của kết quả mới nhất hoặc năm của kỳ tới
const dòng_kỳ_tới = computed(() => {
  const mới_nhất = Math.max(
    0,
    ...[...lô_2_con_theo_ngày.value].flatMap(([ngày, { lô }]) =>
      lô.size ? [đổi_ngày_thành_số(ngày)] : [],
    ),
  )
  if (!mới_nhất) return undefined
  const d = new Date(mới_nhất)
  let thời_điểm = mới_nhất + MILI_GIÂY_MỖI_NGÀY
  if (thứ_lọc_tổng.value !== '')
    thời_điểm = mới_nhất + ((thứ_lọc_tổng.value - d.getUTCDay() + 7) % 7 || 7) * MILI_GIÂY_MỖI_NGÀY
  else if (ngày_lọc_tổng.value !== '')
    thời_điểm = cùng_ngày_tháng_khác(
      d.getUTCFullYear(),
      d.getUTCMonth() + (ngày_lọc_tổng.value > d.getUTCDate() ? 0 : 1),
      ngày_lọc_tổng.value,
      1,
    )
  const các_năm_hiện = [mới_nhất, thời_điểm].map((lúc) => String(new Date(lúc).getUTCFullYear()))
  if (năm_lọc.value && !các_năm_hiện.includes(năm_lọc.value)) return undefined
  return {
    ngày: đổi_thời_điểm_thành_ngày(thời_điểm),
    thời_điểm,
    kết_quả: undefined,
    dự_đoán: dự_đoán_từ_kỳ_trước(thời_điểm),
  }
})
const bảng_tổng_giải_hiển_thị = computed(() => [
  ...(dòng_kỳ_tới.value ? [dòng_kỳ_tới.value] : []),
  ...bảng_tổng_giải.value,
])
// Bật ô chọn thì xem các số ở cột "Lô ra nhiều" có ra trong ngày (dương) liền trước ngày được dự đoán không (từ 1 lô, mọi đài, mọi giải),
// số nào có thì ghi nhãn vàng bên dưới. Khóa là ngày được dự đoán; rỗng khi kỳ trước đã chính là ngày liền trước, vì khi đó số nào cũng có
const xem_hôm_trước = ref(false)
const kỳ_trước_là_hôm_trước = computed(
  () => lấy_kỳ_trước(lấy_hôm_nay()) === lấy_hôm_nay() - MILI_GIÂY_MỖI_NGÀY,
)
const lô_hôm_trước = computed(() => {
  const theo_ngày = new Map<string, { hôm_trước: string; lô: Map<string, number>; số_có: number }>()
  if (!xem_hôm_trước.value || kỳ_trước_là_hôm_trước.value) return theo_ngày
  for (const { ngày, thời_điểm, dự_đoán } of bảng_tổng_giải_hiển_thị.value) {
    const hôm_trước = đổi_thời_điểm_thành_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY)
    const lô = lô_2_con_theo_ngày.value.get(hôm_trước)?.lô ?? new Map<string, number>()
    const số_có = dự_đoán?.lô_nhiều.filter(({ số }) => lô.has(số)).length ?? 0
    theo_ngày.set(ngày, { hôm_trước, lô, số_có })
  }
  return theo_ngày
})
// nhãn nằm dưới con số, để vẫn thấy nền hồng của số có ra và không làm cột rộng thêm
const KIỂU_CÓ_Ở_HÔM_TRƯỚC = {
  width: 'fit-content',
  margin: '2px 0',
  background: '#facc15',
  color: '#111827',
  padding: '0 5px',
  borderRadius: '3px',
  fontSize: '15px',
}
// Cột "Lô ra nhiều": số cũng có ở hàng (ngày) ngay trên thì gạch xanh dương phía trên, có ở hàng ngay dưới thì gạch xanh lá phía dưới
const MÀU_GẠCH_TRÙNG_TRÊN = '#3b82f6'
const MÀU_GẠCH_TRÙNG_DƯỚI = '#22c55e'
const các_số_lô_nhiều_theo_hàng = computed(() =>
  bảng_tổng_giải_hiển_thị.value.map(
    ({ dự_đoán }) => new Set(dự_đoán?.lô_nhiều.map(({ số }) => số)),
  ),
)
const kiểu_gạch_trùng = (số: string, hàng: number) => {
  const gạch = (hàng_kề: number, màu: string) =>
    `3px solid ${các_số_lô_nhiều_theo_hàng.value[hàng_kề]?.has(số) ? màu : 'transparent'}`
  return {
    borderTop: gạch(hàng - 1, MÀU_GẠCH_TRÙNG_TRÊN),
    borderBottom: gạch(hàng + 1, MÀU_GẠCH_TRÙNG_DƯỚI),
  }
}
// 2 phần tổng hợp phía trên bảng option 2: từ 50% số lần có ra trở lên thì tô xanh (xét theo số % đã làm tròn đang hiện)
const phần_trăm_ra = ({ có_ra, số_lần }: { có_ra: number; số_lần: number }) =>
  Math.round((có_ra / số_lần) * 100)
const kiểu_tỉ_lệ = (mục: { có_ra: number; số_lần: number }) =>
  phần_trăm_ra(mục) >= 50 ? { fontWeight: 'bold', color: MÀU_KẾT_QUẢ } : {}
// Tổng hợp cột "Lô ra nhiều" theo vị trí (1, 2, 3... đúng thứ tự đang hiển thị) của các ngày đang hiển thị: số dự đoán ở
// vị trí đó (lô ra nhiều của kỳ trước) có ra trong ngày bao nhiêu lần, trên số lần dự đoán
const tổng_hợp_vị_trí_lô_nhiều = computed(() => {
  const các_vị_trí: { vị_trí: number; có_ra: number; số_lần: number; lô: number }[] = []
  for (const dòng of bảng_tổng_giải.value)
    dòng.dự_đoán?.lô_nhiều.forEach(({ ra }, i) => {
      if (ra === undefined) return
      // ngày nào cũng xếp từ vị trí 1 nên gặp vị trí i thì các vị trí trước đã có
      const mục = (các_vị_trí[i] ??= { vị_trí: i + 1, có_ra: 0, số_lần: 0, lô: 0 })
      mục.số_lần++
      mục.lô += ra
      if (ra) mục.có_ra++
    })
  return các_vị_trí
})
// Tổng hợp từng cột giải ĐB → G8 và cột "Cộng các tổng" của các ngày đang hiển thị: 2 số cuối tổng cột đó của kỳ trước có ra trong ngày bao nhiêu lần, trên số
// ngày có dự đoán
const tổng_hợp_cột_giải = computed(() => {
  const các_cột = [...TÊN_CÁC_CỘT_SỐ, 'Cộng các tổng'].map((tên, i) => {
    // vị trí sau G8 là cột "Cộng các tổng"
    const các_ra = bảng_tổng_giải.value.flatMap(
      ({ dự_đoán }) => (dự_đoán && [...dự_đoán.các_cột, dự_đoán.cộng_tổng][i].ra) ?? [],
    )
    return {
      tên,
      có_ra: các_ra.filter((ra) => ra > 0).length,
      số_lần: các_ra.length,
      lô: các_ra.reduce((t, ra) => t + ra, 0),
    }
  })
  return {
    các_cột,
    số_lần: các_cột.reduce((t, cột) => t + cột.số_lần, 0),
  }
})
// Option 4: chọn 1 số 00–99, mỗi dòng 1 tuần (chủ nhật → thứ 7), mỗi ô là số lô của số đó trong ngày
// (2 số cuối của mọi giải, mọi đài; ra nhiều lần tính nhiều lần). Ô không có kết quả (chưa quay) để trống.
const SỐ_00_99 = Array.from({ length: 100 }, (_, i) => hai_chữ_số(i))
const THỨ_TỪ_CHỦ_NHẬT = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
const số_lô_chọn = ref('00')
// Bấm vào số ở option 6 thì sang option 4 và chọn luôn số đó
const xem_số_ở_số_lô = (số: string) => {
  số_lô_chọn.value = số
  lựa_chọn.value = 'số_lô'
  window.scrollTo({ top: 0 })
}
const KIỂU_SỐ_BẤM_ĐƯỢC = { cursor: 'pointer' } // không gạch chân, kẻo nhầm với gạch dưới của option 6
const ngày_tìm_số_lô = ref<'' | number>('') // ngày trong tháng (1–31) cần tô vàng, vd 19 → 19/01, 19/02...
const kiểu_ngày_số_lô = (ngày_trong_tháng: number) => ({
  fontSize: '14px',
  ...(ngày_trong_tháng === ngày_tìm_số_lô.value
    ? {
        background: '#fde047',
        color: '#111827',
        fontWeight: 'bold',
        padding: '0 4px',
        borderRadius: '3px',
      }
    : { opacity: 0.55 }),
})
// Giải 8 của ngày mới nhất đã có kết quả (mọi năm), làm nút chọn nhanh; các đài trùng số thì gộp 1 nút
const giải_8_mới_nhất = computed(() => {
  const ngày = đổi_thời_điểm_thành_ngày(
    Math.max(
      0,
      ...[...lô_2_con_theo_ngày.value].flatMap(([ngày, { lô }]) =>
        lô.size ? [đổi_ngày_thành_số(ngày)] : [],
      ),
    ),
  )
  const đài_của_số = new Map<string, string[]>()
  for (const hàng of hàng_theo_ngày.value.get(ngày) ?? []) {
    const { giải_8 } = tách_giải_của_hàng(hàng)
    if (giải_8) đài_của_số.set(giải_8, [...(đài_của_số.get(giải_8) ?? []), tên_đài(hàng[0])])
  }
  return { ngày, các_số: [...đài_của_số].map(([số, các_đài]) => ({ số, các_đài })) }
})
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
  // đang xem năm mới nhất (hoặc tất cả) thì luôn có tuần chứa hôm nay, dù tuần đó chưa có kết quả nào
  const có_tuần_này =
    !năm_lọc.value ||
    Number(năm_lọc.value) >= new Date(ngày_dữ_liệu_mới_nhất.value).getUTCFullYear()
  const tuần_cuối = có_tuần_này ? Math.max(ngày_cuối, lấy_hôm_nay()) : ngày_cuối
  // lùi về chủ nhật của tuần đầu
  const đầu_tuần = ngày_đầu - new Date(ngày_đầu).getUTCDay() * MILI_GIÂY_MỖI_NGÀY
  const các_tuần = []
  const tổng_theo_thứ = Array.from({ length: 7 }, () => ({ lô: 0, ngày: 0 }))
  for (let tuần = đầu_tuần; tuần <= tuần_cuối; tuần += 7 * MILI_GIÂY_MỖI_NGÀY) {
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
      return {
        ngày,
        lần,
        theo_đài,
        cát_hung: bát_quái_ngày(thời_điểm).mai_hoa.cát_hung,
        ngày_trong_tháng: new Date(thời_điểm).getUTCDate(),
        sắp_tới: có_tuần_này && thời_điểm > ngày_cuối, // chưa có kết quả: chỉ hiện ngày và màu nền
      }
    })
    // tổng lô trong tuần, trên số ngày đã có kết quả của tuần đó
    const các_ngày_có_kết_quả = các_ô.flatMap(({ lần }) => (lần === undefined ? [] : [lần]))
    các_tuần.push({
      tuần,
      các_ô,
      tổng_tuần: các_ngày_có_kết_quả.reduce((t, lần) => t + lần, 0),
      số_ngày: các_ngày_có_kết_quả.length,
    })
  }
  return { các_tuần: các_tuần.reverse(), tổng_theo_thứ }
})
// Option 3: lô theo ngày âm lịch. Mỗi ngày của năm đang chọn (mới nhất ở trên) là 1 cụm: dòng đầu là ngày đó, các dòng dưới là
// cùng ngày âm của các năm trước. Mọi đánh dấu trong cụm lấy ngày của dòng đầu làm mốc.
// Trong 1 dòng, các số có cùng số lô (2 số cuối của mọi giải, mọi đài) gom thành 1 nhóm (xếp 00 → 99 hoặc từ giải 8 tới giải đặc biệt, theo ô chọn), nhóm ít lô đứng trước;
// số không có lô nào thì không hiện. Cuối cụm có 1 hàng các số ngày mốc có ra mà không năm trước nào có.
const ghi_âm_lịch = (thời_điểm: number) => {
  const âm = ngày_âm_lịch(thời_điểm)
  return `${hai_chữ_số(âm.ngày)}/${hai_chữ_số(âm.tháng)}/${âm.năm}${âm.nhuận ? ' (tháng nhuận)' : ''}`
}
type Dòng_Âm_Lịch = {
  ngày: string
  thời_điểm: number
  năm_âm: number
  âm_lịch: string
  lô: Map<string, number>
  các_nhóm: [number, string[]][]
}
// 'ngày/tháng' âm (gồm cả tháng nhuận) → các dòng của mọi năm, mới nhất trước
// Vị trí các cột số theo thứ tự giải 8 → giải đặc biệt; trong cùng 1 giải thì từ trái sang phải (G6.1, G6.2, G6.3)
const số_giải = (tên: string) => (tên === 'ĐB' ? 0 : Number(tên[1]))
const CỘT_TỪ_GIẢI_8 = TÊN_CÁC_CỘT_SỐ.map((_, i) => i).sort(
  (a, b) => số_giải(TÊN_CÁC_CỘT_SỐ[b]) - số_giải(TÊN_CÁC_CỘT_SỐ[a]) || a - b,
)
// Các lô khác nhau của 1 ngày theo thứ tự đó, cùng giải thì theo thứ tự đài; số ra nhiều lần lấy lần gặp đầu tiên (gần giải 8 nhất)
const lô_từ_giải_8 = (ngày: string) => {
  const các_đài = (hàng_theo_ngày.value.get(ngày) ?? []).map((hàng) =>
    hàng[2].split(/\s+/).filter(Boolean),
  )
  return new Set(
    CỘT_TỪ_GIẢI_8.flatMap((cột) => các_đài.flatMap((các_số) => các_số[cột]?.slice(-2) ?? [])),
  )
}
const xếp_từ_giải_8 = ref(false) // false = mặc định, xếp 00 → 99
const dòng_theo_ngày_âm = computed(() => {
  // hôm nay và ngày mai luôn có 1 dòng, kể cả khi chưa có kết quả (các_nhóm rỗng)
  const hôm_nay = lấy_hôm_nay()
  const lô_theo_lúc = new Map(
    [hôm_nay, hôm_nay + MILI_GIÂY_MỖI_NGÀY].map((lúc) => [lúc, new Map<string, number>()]),
  )
  for (const [ngày, { lô }] of lô_2_con_theo_ngày.value)
    if (lô.size) lô_theo_lúc.set(đổi_ngày_thành_số(ngày), lô)
  const theo_ngày_âm = new Map<string, Dòng_Âm_Lịch[]>()
  for (const [thời_điểm, lô] of [...lô_theo_lúc].sort(([a], [b]) => b - a)) {
    const các_nhóm = new Map<number, string[]>() // số lô → các số có đúng số lô đó
    // nối thêm lô.keys() để không sót số nào nếu dòng dữ liệu có nhiều cột hơn bình thường
    const các_số = xếp_từ_giải_8.value
      ? new Set([...lô_từ_giải_8(đổi_thời_điểm_thành_ngày(thời_điểm)), ...lô.keys()])
      : SỐ_00_99
    for (const số of các_số) {
      const lần = lô.get(số)
      if (lần) các_nhóm.set(lần, [...(các_nhóm.get(lần) ?? []), số])
    }
    const âm = ngày_âm_lịch(thời_điểm)
    const khóa = `${âm.ngày}/${âm.tháng}`
    const dòng = {
      ngày: đổi_thời_điểm_thành_ngày(thời_điểm),
      thời_điểm,
      năm_âm: âm.năm,
      âm_lịch: ghi_âm_lịch(thời_điểm),
      lô,
      các_nhóm: [...các_nhóm].sort(([a], [b]) => a - b),
    }
    theo_ngày_âm.set(khóa, [...(theo_ngày_âm.get(khóa) ?? []), dòng])
  }
  return theo_ngày_âm
})
// lọc theo thứ của dòng đầu cụm, các dòng năm trước rơi vào thứ nào cũng hiện
const thứ_lọc_âm_lịch = ref<'' | number>('')
// Bấm vào ngày ở Home hoặc option 6 thì sang option 3 và chỉ hiện cụm của ngày đó ('' = không lọc). Đổi năm, chọn thứ hoặc sang option khác
// thì tự bỏ lọc ngày
const ngày_lọc_âm_lịch = ref('')
const xem_ngày_ở_lô_âm_lịch = (ngày: string) => {
  thứ_lọc_âm_lịch.value = ''
  ngày_lọc_âm_lịch.value = ngày
  lựa_chọn.value = 'lô_âm_lịch'
  window.scrollTo({ top: 0 })
}
watch(năm_lọc, () => (ngày_lọc_âm_lịch.value = ''))
watch(thứ_lọc_âm_lịch, (thứ) => {
  if (thứ !== '') ngày_lọc_âm_lịch.value = ''
})
watch(lựa_chọn, (mới) => {
  if (mới !== 'lô_âm_lịch') ngày_lọc_âm_lịch.value = ''
})
// Ngày mai hiện cả khi đang xem năm của hôm nay (31/12 → 1/1)
const thuộc_năm_lọc_âm_lịch = ({ ngày, thời_điểm }: Dòng_Âm_Lịch) =>
  !năm_lọc.value ||
  ngày.slice(-4) === năm_lọc.value ||
  (thời_điểm > lấy_hôm_nay() && đổi_thời_điểm_thành_ngày(lấy_hôm_nay()).slice(-4) === năm_lọc.value)
// Các ngày có cụm ở option 3 khi không lọc thứ. Option 6 dùng để biết ngày nào bấm được: ngày kế tiếp khi lọc thứ có thể còn xa,
// option 3 chưa có ngày đó
const các_ngày_ở_lô_âm_lịch = computed(
  () =>
    new Set(
      [...dòng_theo_ngày_âm.value.values()]
        .flat()
        .filter(thuộc_năm_lọc_âm_lịch)
        .map(({ ngày }) => ngày),
    ),
)
const bảng_lô_âm_lịch = computed(() =>
  [...dòng_theo_ngày_âm.value.values()]
    .flatMap((các_dòng) =>
      các_dòng.flatMap((mốc, i) => {
        if (!thuộc_năm_lọc_âm_lịch(mốc)) return []
        if (ngày_lọc_âm_lịch.value && mốc.ngày !== ngày_lọc_âm_lịch.value) return []
        if (
          thứ_lọc_âm_lịch.value !== '' &&
          new Date(mốc.thời_điểm).getUTCDay() !== thứ_lọc_âm_lịch.value
        )
          return []
        const các_dòng_trước = các_dòng.slice(i + 1)
        // số có lô ở ít nhất 2 năm âm khác nhau trong các dòng trước (tháng nhuận cùng năm chỉ tính 1 năm)
        const các_năm_của_số = new Map<string, Set<number>>()
        for (const { lô, năm_âm } of các_dòng_trước)
          for (const số of lô.keys())
            các_năm_của_số.set(số, (các_năm_của_số.get(số) ?? new Set<number>()).add(năm_âm))
        // giải 8 của các đài vào ngày (dương) liền trước mốc
        const hôm_trước = đổi_thời_điểm_thành_ngày(mốc.thời_điểm - MILI_GIÂY_MỖI_NGÀY)
        const giải_8 = (hàng_theo_ngày.value.get(hôm_trước) ?? [])
          .map((hàng) => tách_giải_của_hàng(hàng).giải_8)
          .filter(Boolean)
        return [
          {
            mốc,
            cát_hung: bát_quái_ngày(mốc.thời_điểm).mai_hoa.cát_hung,
            các_dòng: [mốc, ...các_dòng_trước],
            // các số ngày mốc có ra mà không dòng năm trước nào có, vẫn gom theo số lô; undefined = không so được
            // (ngày mốc chưa có kết quả hoặc không có năm trước)
            số_mới:
              mốc.lô.size && các_dòng_trước.length
                ? mốc.các_nhóm
                    .map(([lần, các_số]): [number, string[]] => [
                      lần,
                      các_số.filter((số) => !các_năm_của_số.has(số)),
                    ])
                    .filter(([, các_số]) => các_số.length)
                : undefined,
            gạch_dưới: new Set(
              [...các_năm_của_số].filter(([, năm]) => năm.size >= 2).map(([số]) => số),
            ),
            giải_8: new Set(giải_8),
            // top tính từ dữ liệu trước ngày mốc; dòng năm cũ trong cụm cũng xét theo top này
            một_sao: new Set(top_lô_4_tháng(mốc.thời_điểm)),
            ba_sao: new Set(top_lô_năm(mốc.thời_điểm).các_số),
          },
        ]
      }),
    )
    .sort((a, b) => b.mốc.thời_điểm - a.mốc.thời_điểm),
)
// Nền dòng đầu cụm theo cát hung (mai hoa) của ngày: hung đỏ đậm, hao đỏ, cát xanh lá nhạt, đại cát xanh lá đậm
const NỀN_CÁT_HUNG: Record<(typeof CÁC_NHÃN_CÁT_HUNG)[number], string> = {
  Hung: 'rgba(220, 38, 38, 0.5)',
  Hao: 'rgba(220, 38, 38, 0.22)',
  Cát: 'rgba(34, 197, 94, 0.2)',
  'Đại cát': 'rgba(22, 163, 74, 0.5)',
}
type Cụm_Âm_Lịch = (typeof bảng_lô_âm_lịch.value)[number]
// Chọn nhóm số (1 lô, 2 lô...) để xem các số trong nhóm của từng dòng năm trước có ra vào ngày mốc của cụm không
const nhóm_lô_được_chọn = ref<number[]>([])
const các_nhóm_lô = computed(() =>
  [
    ...new Set(
      bảng_lô_âm_lịch.value.flatMap(({ các_dòng }) =>
        các_dòng.flatMap((dòng) => dòng.các_nhóm.map(([lần]) => lần)),
      ),
    ),
  ].sort((a, b) => a - b),
)
// So các số của nhóm đang chọn ở 1 dòng năm trước với kết quả của ngày mốc; [] = không so (chính dòng mốc, chưa chọn nhóm)
const so_với_mốc = ({ mốc }: Cụm_Âm_Lịch, dòng: Dòng_Âm_Lịch) => {
  if (dòng === mốc || !nhóm_lô_được_chọn.value.length) return []
  return [
    {
      số_ra: mốc.lô.size, // số khác nhau ra trong ngày mốc (trên 100 số), để so với tỉ lệ của nhóm
      số_lô: [...mốc.lô.values()].reduce((t, lần) => t + lần, 0), // tổng số lô của cả ngày
      các_nhóm: dòng.các_nhóm
        .filter(([lần]) => nhóm_lô_được_chọn.value.includes(lần))
        .map(([lần, các_số]) => {
          const kết_quả = các_số.map((số) => ({ số, lần: mốc.lô.get(số) ?? 0 }))
          return {
            lần,
            kết_quả,
            có_ra: kết_quả.filter((mục) => mục.lần > 0).length,
            số_lô: kết_quả.reduce((t, mục) => t + mục.lần, 0),
          }
        }),
    },
  ]
}
const MÀU_SỐ_CÓ_RA = '#ef4444'
// Số thuộc giải 8 của ngày trước ngày mốc thì gạch xanh trên đầu, ở mọi dòng của cụm
// (inline-block + marginTop để vạch sát đầu số và cách hàng trên, không bị nhìn nhầm là gạch dưới của hàng trên)
const KIỂU_GẠCH_GIẢI_8 = {
  display: 'inline-block',
  lineHeight: 1,
  marginTop: '6px',
  borderTop: '3px solid #38bdf8',
}
// Số của nhóm đang chọn ở dòng năm trước mà ngày mốc có ra thì chữ đỏ; gạch dưới chỉ ở các dòng năm trước;
// số gạch xanh thuộc nhóm đang chọn thì tô nền xanh nhạt, ở mọi dòng (chữ tối, số có ra thì đỏ đậm cho dễ thấy)
const NỀN_GẠCH_XANH = '#e0f2fe'
const kiểu_số_lô_âm_lịch = (cụm: Cụm_Âm_Lịch, dòng: Dòng_Âm_Lịch, lần: number, số: string) => {
  const đang_chọn = nhóm_lô_được_chọn.value.includes(lần)
  const có_ra = đang_chọn && dòng !== cụm.mốc && cụm.mốc.lô.has(số)
  const gạch_xanh = cụm.giải_8.has(số)
  return {
    ...(có_ra ? { color: MÀU_SỐ_CÓ_RA, fontWeight: 'bold' } : {}),
    ...(dòng !== cụm.mốc && cụm.gạch_dưới.has(số)
      ? { textDecoration: 'underline', textUnderlineOffset: '3px' }
      : {}),
    ...(gạch_xanh ? KIỂU_GẠCH_GIẢI_8 : {}),
    ...(gạch_xanh && đang_chọn
      ? { background: NỀN_GẠCH_XANH, color: có_ra ? '#dc2626' : '#111827', padding: '1px 3px' }
      : {}),
  }
}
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
// Số nên tránh, dùng ở Home và option 6. Ở hàng đơn vị và hàng chục của 1 đài, chữ số nào bình thường cũng ra khoảng 10%.
// Trong 52 kỳ gần nhất, chữ số ra ít hơn mức đó từ 4 độ lệch chuẩn là ít bất thường: quay công bằng thì hầu như không có chữ số nào
// tới mức này. Vd năm 2026 Bến Tre ra hàng chục 4 chỉ khoảng 4%
const SỐ_KỲ_TÍNH_LỆCH = 52
const NGƯỠNG_LỆCH = 4
// Số lần ra của từng chữ số hàng chục, hàng đơn vị trong mỗi kỳ quay của đài, kỳ mới nhất trước
type Đếm_Chữ_Số = { lúc: number; chục: number[]; đơn_vị: number[] }
const chữ_số_các_kỳ_của_đài = computed(() => {
  const theo_đài = new Map<string, Đếm_Chữ_Số[]>()
  for (const [đài, ngày, kết_quả] of tất_cả_hàng.value) {
    const các_giải = kết_quả.split(/\s+/).filter((giải) => /^\d{2,}$/.test(giải))
    if (!các_giải.length) continue
    const kỳ: Đếm_Chữ_Số = {
      lúc: đổi_ngày_thành_số(ngày),
      chục: Array(10).fill(0),
      đơn_vị: Array(10).fill(0),
    }
    for (const giải of các_giải) {
      kỳ.chục[Number(giải[giải.length - 2])]++
      kỳ.đơn_vị[Number(giải[giải.length - 1])]++
    }
    theo_đài.set(đài, [...(theo_đài.get(đài) ?? []), kỳ])
  }
  for (const các_kỳ of theo_đài.values()) các_kỳ.sort((a, b) => b.lúc - a.lúc)
  return theo_đài
})
// Các chữ số đài này đang ra ít bất thường, chỉ tính các kỳ trước đến_lúc
const tính_chữ_số_ra_ít = (đài: string, đến_lúc: number) => {
  const các_kỳ = (chữ_số_các_kỳ_của_đài.value.get(đài) ?? [])
    .filter(({ lúc }) => lúc < đến_lúc)
    .slice(0, SỐ_KỲ_TÍNH_LỆCH)
  const lấy_ra_ít = (hàng: 'chục' | 'đơn_vị') => {
    const các_lần = Array.from({ length: 10 }, (_, chữ_số) =>
      các_kỳ.reduce((t, kỳ) => t + kỳ[hàng][chữ_số], 0),
    )
    const tổng = các_lần.reduce((t, lần) => t + lần, 0)
    const tối_đa = tổng * 0.1 - NGƯỠNG_LỆCH * Math.sqrt(tổng * 0.1 * 0.9)
    return new Set(các_lần.flatMap((lần, chữ_số) => (tổng && lần <= tối_đa ? [`${chữ_số}`] : [])))
  }
  return { chục: lấy_ra_ít('chục'), đơn_vị: lấy_ra_ít('đơn_vị') }
}
// Các đài quay ngày đó; ngày chưa có kết quả thì lấy các đài cùng thứ của tuần gần nhất đã có
const các_đài_của_ngày = (thời_điểm: number) => {
  for (const tuần of [0, 1, 2, 3]) {
    const ngày = đổi_thời_điểm_thành_ngày(thời_điểm - tuần * 7 * MILI_GIÂY_MỖI_NGÀY)
    const kết_quả = hàng_theo_ngày.value.get(ngày)
    if (kết_quả) return kết_quả.map((hàng) => hàng[0])
  }
  return []
}
// Hàm trả nhãn "tránh <đài>" cho từng số của 1 ngày: đài quay ngày đó đang ra ít bất thường chữ số hàng chục hoặc đơn vị của số này.
// Chỉ tính các kỳ trước ngày đó, như các dự đoán khác; '' = không có đài nào
const tạo_nhãn_nên_tránh = (thời_điểm: number) => {
  const các_đài = các_đài_của_ngày(thời_điểm).map((đài) => ({
    đài,
    ...tính_chữ_số_ra_ít(đài, thời_điểm),
  }))
  return (số: string) => {
    const nên_tránh = các_đài.filter(({ chục, đơn_vị }) => chục.has(số[0]) || đơn_vị.has(số[1]))
    return nên_tránh.length ? `tránh ${nên_tránh.map(({ đài }) => tên_đài(đài)).join(', ')}` : ''
  }
}
// nằm dưới con số để không làm cột rộng thêm
const KIỂU_NÊN_TRÁNH = {
  display: 'block',
  width: 'fit-content',
  marginTop: '2px',
  padding: '1px 6px',
  borderRadius: '4px',
  background: '#9a3412',
  color: '#ffedd5',
  fontSize: '14px',
  whiteSpace: 'nowrap',
}
const CHÚ_THÍCH_NÊN_TRÁNH = 'đài này đang rất ít ra chữ số hàng chục hoặc đơn vị của số này'
// Option 6: mỗi ngày 3 số ra nhiều lô nhất ở cùng thứ của các tuần liền trước (không tính chính ngày đó), kèm số lô thật sự ra.
const SỐ_LƯỢNG_DỰ_ĐOÁN = 3
const SỐ_LƯỢNG_TOP_XÉT = 10
const LỰA_CHỌN_SỐ_TUẦN = [3, 8, 14, 17, 26, 52]
// số tuần; 'tự_nhập' = cộng mọi ngày liền trước (không chỉ cùng thứ), số ngày do người dùng nhập
const lựa_chọn_số_tuần = ref<number | 'tự_nhập'>(52)
const theo_ngày_tự_nhập = computed(() => lựa_chọn_số_tuần.value === 'tự_nhập')
type Cách_Dự_Đoán = { mốc: number; theo_ngày: boolean } // mốc = số tuần, hoặc số ngày nếu theo_ngày
const cách_dự_đoán_chính = computed<Cách_Dự_Đoán>(() =>
  lựa_chọn_số_tuần.value === 'tự_nhập'
    ? { mốc: số_ngày_tự_nhập.dự_đoán, theo_ngày: true }
    : { mốc: lựa_chọn_số_tuần.value, theo_ngày: false },
)
// So sánh với 1 cách dự đoán khác (vd 52 tuần và 26 tuần): thêm 3 cột số và cột lô ra của cách đó. '' = không so sánh
const lựa_chọn_so_sánh = ref<'' | number>('')
const cách_so_sánh = computed<Cách_Dự_Đoán | undefined>(() =>
  lựa_chọn_so_sánh.value === '' ? undefined : { mốc: lựa_chọn_so_sánh.value, theo_ngày: false },
)
const các_cách_dự_đoán = computed(() => [
  cách_dự_đoán_chính.value,
  ...(cách_so_sánh.value ? [cách_so_sánh.value] : []),
])
const nhãn_cách = (cách: Cách_Dự_Đoán) => `${cách.mốc} ${cách.theo_ngày ? 'ngày' : 'tuần'}`
const số_ngày_cần_có = (cách: Cách_Dự_Đoán) => cách.mốc * (cách.theo_ngày ? 1 : 7)
// cách cần nhiều dữ liệu nhất: cả 2 cách cùng tính trên các ngày như nhau thì so mới đúng
const cách_cần_nhiều_nhất = computed(() =>
  các_cách_dự_đoán.value.reduce((a, b) => (số_ngày_cần_có(b) > số_ngày_cần_có(a) ? b : a)),
)
const TÊN_CỘT_GỘP = 'Lô / dự đoán'
const NỀN_SO_SÁNH = 'rgba(59, 130, 246, 0.12)'
// Số ra nhiều lô nhất của ngày liền trước thì gạch dưới: cao nhất là 3 lô có 11, 12, 13 thì cả 3 số; cao nhất là 4 lô chỉ có 22 thì chỉ 22
const KIỂU_GẠCH_HÔM_QUA = {
  textDecoration: 'underline',
  textDecorationColor: '#3b82f6',
  textDecorationThickness: '3px',
  textUnderlineOffset: '3px',
}
// tự xuống dòng để không làm cột rộng thêm
const KIỂU_BẰNG_ĐIỂM = {
  maxWidth: '150px',
  fontSize: '15px',
  lineHeight: 1.3,
  whiteSpace: 'normal',
  opacity: 0.8,
}
// Bỏ các số có nhãn "tránh <đài>" trước khi chọn, số đứng sau được đẩy lên
const bỏ_số_nên_tránh = ref(true)
const dự_đoán_3_số = (thời_điểm: number, cách: Cách_Dự_Đoán) => {
  const nhãn_nên_tránh = tạo_nhãn_nên_tránh(thời_điểm)
  const các_số_xét = SỐ_00_99.filter((số) => !bỏ_số_nên_tránh.value || !nhãn_nên_tránh(số))
  const tần_suất = cách.theo_ngày
    ? tổng_lô_các_ngày_gần_nhất(thời_điểm, cách.mốc)
    : new Map(SỐ_00_99.map((số) => [số, 0]))
  for (let tuần = 1; !cách.theo_ngày && tuần <= cách.mốc; tuần++) {
    const ngày = đổi_thời_điểm_thành_ngày(thời_điểm - tuần * 7 * MILI_GIÂY_MỖI_NGÀY)
    for (const [số, lần] of lô_2_con_theo_ngày.value.get(ngày)?.lô ?? [])
      tần_suất.set(số, (tần_suất.get(số) ?? 0) + lần)
  }
  const lô = lô_2_con_theo_ngày.value.get(đổi_thời_điểm_thành_ngày(thời_điểm))?.lô
  const lô_hôm_qua = lô_2_con_theo_ngày.value.get(
    đổi_thời_điểm_thành_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY),
  )?.lô
  const cao_nhất_hôm_qua = Math.max(0, ...(lô_hôm_qua?.values() ?? []))
  const tính_số = (số: string) => ({
    số,
    nên_tránh: nhãn_nên_tránh(số),
    hôm_qua_nhiều_nhất: !!lô_hôm_qua?.has(số) && lô_hôm_qua.get(số) === cao_nhất_hôm_qua,
    tần_suất: tần_suất.get(số) ?? 0,
    ra: lô?.size ? (lô.get(số) ?? 0) : undefined, // undefined = ngày đó chưa có kết quả
  })
  const top = các_số_xét
    .map(tính_số)
    .sort((a, b) => b.tần_suất - a.tần_suất || a.số.localeCompare(b.số))
    .slice(0, SỐ_LƯỢNG_TOP_XÉT)
  const các_số = top.slice(0, SỐ_LƯỢNG_DỰ_ĐOÁN)
  // số trong top 10 không được chọn dù bằng điểm với số cuối, chỉ vì đứng sau theo thứ tự 00-99
  const bằng_điểm = top
    .slice(SỐ_LƯỢNG_DỰ_ĐOÁN)
    .filter((mục) => mục.tần_suất === các_số[các_số.length - 1].tần_suất)
  return { các_số, bằng_điểm }
}
// Ngày có lời (xanh): cả 3 số ra từ 2 lô, riêng thứ 7 từ 3 lô (thứ 7 có 4 đài); ít hơn là đỏ
const số_lô_để_lời = (thời_điểm: number) => (new Date(thời_điểm).getUTCDay() === 6 ? 3 : 2)
const tính_dòng_3_số = (thời_điểm: number, cách = cách_dự_đoán_chính.value) => {
  const { các_số, bằng_điểm } = dự_đoán_3_số(thời_điểm, cách)
  const lô = lô_2_con_theo_ngày.value.get(đổi_thời_điểm_thành_ngày(thời_điểm))?.lô
  const lô_ra = các_số.reduce((t, { ra }) => t + (ra ?? 0), 0)
  return {
    ngày: đổi_thời_điểm_thành_ngày(thời_điểm),
    thời_điểm,
    các_số,
    bằng_điểm, // chỉ để xem, không tính vào lô_ra và xanh / đỏ
    có_kết_quả: !!lô?.size,
    lô_ra,
    xanh: lô_ra >= số_lô_để_lời(thời_điểm),
    tổng_lô_của_ngày: [...(lô?.values() ?? [])].reduce((t, lần) => t + lần, 0),
  }
}
// Mọi ngày của năm đang chọn, mới nhất ở trên; trên cùng là ngày kế tiếp chưa có kết quả (lọc thứ thì là ngày kế tiếp của thứ đó).
// Bỏ các ngày chưa đủ số tuần dữ liệu trước đó
const thứ_lọc_dự_đoán = ref<'' | number>('')
const bảng_dự_đoán_3_số = computed(() => {
  const các_ngày_có = [...lô_2_con_theo_ngày.value]
    .filter(([, { lô }]) => lô.size)
    .map(([ngày]) => đổi_ngày_thành_số(ngày))
    .sort((a, b) => b - a)
  if (!các_ngày_có.length) return { các_dòng: [], số_ngày_bỏ: 0, sớm_nhất: Infinity }
  const thứ = thứ_lọc_dự_đoán.value
  const còn_mấy_ngày = thứ === '' ? 1 : (thứ - new Date(các_ngày_có[0]).getUTCDay() + 7) % 7 || 7
  const kế_tiếp = các_ngày_có[0] + còn_mấy_ngày * MILI_GIÂY_MỖI_NGÀY
  const lấy_năm_của = (thời_điểm: number) => String(new Date(thời_điểm).getUTCFullYear())
  const các_ngày = các_ngày_có.filter(
    (t) =>
      (!năm_lọc.value || lấy_năm_của(t) === năm_lọc.value) &&
      (thứ === '' || new Date(t).getUTCDay() === thứ),
  )
  // ngày kế tiếp hiện cả khi đang xem năm của kết quả mới nhất lẫn năm của chính nó (31/12 → 1/1)
  if (
    !năm_lọc.value ||
    [các_ngày_có[0], kế_tiếp].some((thời_điểm) => lấy_năm_của(thời_điểm) === năm_lọc.value)
  )
    các_ngày.unshift(kế_tiếp)
  const sớm_nhất =
    các_ngày_có[các_ngày_có.length - 1] +
    số_ngày_cần_có(cách_cần_nhiều_nhất.value) * MILI_GIÂY_MỖI_NGÀY
  const đủ_dữ_liệu = các_ngày.filter((thời_điểm) => thời_điểm >= sớm_nhất)
  return {
    số_ngày_bỏ: các_ngày.length - đủ_dữ_liệu.length,
    các_dòng: đủ_dữ_liệu.map((thời_điểm) => tính_dòng_3_số(thời_điểm)),
    sớm_nhất, // ngày đầu tiên có đủ số tuần (hoặc số ngày) dữ liệu trước đó
  }
})
// Cùng các ngày đó, tính theo cách so sánh; khóa là thời điểm
const dòng_so_sánh = computed(() => {
  const cách = cách_so_sánh.value
  const các_dòng = cách ? bảng_dự_đoán_3_số.value.các_dòng : []
  return new Map(
    các_dòng.map(({ thời_điểm }) => [thời_điểm, tính_dòng_3_số(thời_điểm, cách)] as const),
  )
})
type Dòng_3_Số = ReturnType<typeof tính_dòng_3_số>
// dòng của cách chính, kèm dòng của cách so sánh nếu có
const các_nhóm_số = (dòng: Dòng_3_Số) => {
  const so_sánh = dòng_so_sánh.value.get(dòng.thời_điểm)
  return so_sánh ? [dòng, so_sánh] : [dòng]
}
// các số dự đoán của cả 2 cách, số trùng chỉ tính 1 lần
const các_số_không_trùng = (dòng: Dòng_3_Số) => [
  ...new Map(
    các_nhóm_số(dòng).flatMap(({ các_số }) => các_số.map((mục) => [mục.số, mục] as const)),
  ).values(),
]
// Cột cuối khi so sánh: gộp số của cả 2 cách thì ra mấy lô / mấy số dự đoán
const gộp_2_cách = (dòng: Dòng_3_Số) => {
  const các_số = các_số_không_trùng(dòng)
  return { số_lô: các_số.reduce((t, { ra }) => t + (ra ?? 0), 0), số_dự_đoán: các_số.length }
}
// Tìm số ở option 6: nhập 1 hoặc nhiều số như ở Home, chỉ hiện các ngày có số đó trong các số dự đoán (của cả 2 cách nếu đang so sánh) hoặc ở phần "bằng". Số thứ tự và phần xanh / đỏ phía trên bảng
// vẫn tính theo mọi ngày
const số_tìm_dự_đoán = ref('')
const các_số_tìm_dự_đoán = computed(() => new Set(số_tìm_dự_đoán.value.match(/\d\d/g) ?? []))
const các_dòng_tìm_dự_đoán = computed(() => {
  const { các_dòng } = bảng_dự_đoán_3_số.value
  const tìm = các_số_tìm_dự_đoán.value
  return các_dòng
    .map((dòng, i) => ({ dòng, stt: i + (các_dòng[0].có_kết_quả ? 1 : 0) }))
    .filter(
      ({ dòng }) =>
        !tìm.size ||
        các_nhóm_số(dòng).some(({ các_số, bằng_điểm }) =>
          [...các_số, ...bằng_điểm].some(({ số }) => tìm.has(số)),
        ),
    )
})
// Chỉ hiện các ngày đã có kết quả mà mọi số dự đoán (cả 2 cách nếu đang so sánh) không ra lô nào (không tính phần "bằng"). Lọc sau khi tìm số, nên phần đếm của ô tìm số
// và phần xanh / đỏ không đổi
const chỉ_ngày_không_ra = ref(false)
const các_dòng_không_ra = computed(() =>
  các_dòng_tìm_dự_đoán.value.filter(
    ({ dòng }) => dòng.có_kết_quả && các_nhóm_số(dòng).every(({ lô_ra }) => lô_ra === 0),
  ),
)
const các_dòng_dự_đoán_hiển_thị = computed(() =>
  chỉ_ngày_không_ra.value ? các_dòng_không_ra.value : các_dòng_tìm_dự_đoán.value,
)
// Các số đang tìm: được dự đoán bao nhiêu lần (đã có kết quả), ra bao nhiêu lần, tổng mấy lô. Không tính phần "bằng", như cột Lô ra
const kết_quả_tìm_dự_đoán = computed(() => {
  const các_lần = các_dòng_tìm_dự_đoán.value.flatMap(({ dòng }) =>
    các_số_không_trùng(dòng).flatMap(({ số, ra }) =>
      ra !== undefined && các_số_tìm_dự_đoán.value.has(số) ? [ra] : [],
    ),
  )
  return {
    ngày_chỉ_bằng: các_dòng_tìm_dự_đoán.value.filter(
      ({ dòng }) => !các_số_không_trùng(dòng).some(({ số }) => các_số_tìm_dự_đoán.value.has(số)),
    ).length,
    số_lần: các_lần.length,
    có_ra: các_lần.filter((ra) => ra > 0).length,
    lô: các_lần.reduce((t, ra) => t + ra, 0),
  }
})
// So với cùng ngày dương năm trước (29/12/2026 → 29/12/2025): dự đoán và kết quả của ngày đó, tính y như năm nay.
// Khóa là thời điểm của ngày năm nay; không có khi năm trước không có ngày đó (29/2), không có kết quả hoặc chưa đủ số tuần dữ liệu
const so_với_năm_trước = ref(false)
const dòng_năm_trước = computed(() => {
  const theo_ngày = new Map<number, ReturnType<typeof tính_dòng_3_số>>()
  if (!so_với_năm_trước.value) return theo_ngày
  const { các_dòng, sớm_nhất } = bảng_dự_đoán_3_số.value
  for (const { thời_điểm } of các_dòng) {
    const d = new Date(thời_điểm)
    const trước = Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate())
    if (new Date(trước).getUTCDate() !== d.getUTCDate() || trước < sớm_nhất) continue
    const dòng = tính_dòng_3_số(trước)
    if (dòng.có_kết_quả) theo_ngày.set(thời_điểm, dòng)
  }
  return theo_ngày
})
// Ngày năm trước xanh / đỏ thì cùng ngày năm nay xanh bao nhiêu
const tổng_hợp_so_năm_trước = computed(() =>
  [true, false]
    .map((xanh) => {
      const các_ngày = bảng_dự_đoán_3_số.value.các_dòng.filter(
        (dòng) => dòng.có_kết_quả && dòng_năm_trước.value.get(dòng.thời_điểm)?.xanh === xanh,
      )
      return {
        xanh,
        năm_nay_xanh: các_ngày.filter((dòng) => dòng.xanh).length,
        số_ngày: các_ngày.length,
      }
    })
    .filter((nhóm) => nhóm.số_ngày),
)
// 3 số dự đoán của cùng ngày năm trước có ra lại vào ngày năm nay không
const lô_năm_nay_của_số = (ngày: string, số: string) =>
  lô_2_con_theo_ngày.value.get(ngày)?.lô.get(số) ?? 0
const tổng_hợp_ra_lại_năm_nay = computed(() => {
  const các_ngày = bảng_dự_đoán_3_số.value.các_dòng.flatMap((dòng) => {
    const trước = dòng_năm_trước.value.get(dòng.thời_điểm)
    if (!trước || !dòng.có_kết_quả) return []
    const lô_ra = trước.các_số.reduce((t, { số }) => t + lô_năm_nay_của_số(dòng.ngày, số), 0)
    return [{ lô_ra, chọn_bừa: (dòng.tổng_lô_của_ngày * SỐ_LƯỢNG_DỰ_ĐOÁN) / 100 }]
  })
  return {
    số_ngày: các_ngày.length,
    ngày_có_ra: các_ngày.filter(({ lô_ra }) => lô_ra > 0).length,
    lô_ra: các_ngày.reduce((t, { lô_ra }) => t + lô_ra, 0),
    chọn_bừa: các_ngày.reduce((t, { chọn_bừa }) => t + chọn_bừa, 0),
  }
})
const KIỂU_NĂM_NAY = { marginTop: '2px', fontSize: '15px' }
// Cộng các ngày đã có kết quả, kèm mức chọn bừa 3 số (mỗi lô có 1/100 khả năng là số đó) để biết cách này có hơn không
const tổng_hợp_3_số = (nhãn: string, mọi_dòng: Dòng_3_Số[]) => {
  const các_dòng = mọi_dòng.filter((dòng) => dòng.có_kết_quả)
  const cộng = (lấy: (dòng: (typeof các_dòng)[number]) => number) =>
    các_dòng.reduce((t, dòng) => t + lấy(dòng), 0)
  const đếm_xanh_đỏ = (nhãn: string, các_ngày: typeof các_dòng) => {
    const xanh = các_ngày.filter((dòng) => dòng.xanh).length
    return { nhãn, xanh, đỏ: các_ngày.length - xanh, số_ngày: các_ngày.length }
  }
  const là_thứ_7 = (dòng: (typeof các_dòng)[number]) => new Date(dòng.thời_điểm).getUTCDay() === 6
  return {
    nhãn,
    xanh_đỏ: [
      đếm_xanh_đỏ('tất cả', các_dòng),
      đếm_xanh_đỏ('thứ 7 (từ 3 lô)', các_dòng.filter(là_thứ_7)),
      đếm_xanh_đỏ(
        'các ngày khác (từ 2 lô)',
        các_dòng.filter((dòng) => !là_thứ_7(dòng)),
      ),
    ].filter((nhóm) => nhóm.số_ngày),
    số_ngày: các_dòng.length,
    ngày_có_ra: các_dòng.filter((dòng) => dòng.lô_ra > 0).length,
    lô_ra: cộng((dòng) => dòng.lô_ra),
    chọn_bừa: cộng((dòng) => (dòng.tổng_lô_của_ngày * SỐ_LƯỢNG_DỰ_ĐOÁN) / 100),
  }
}
const các_tổng_hợp_3_số = computed(() =>
  [
    tổng_hợp_3_số(nhãn_cách(cách_dự_đoán_chính.value), bảng_dự_đoán_3_số.value.các_dòng),
    ...(cách_so_sánh.value
      ? [tổng_hợp_3_số(nhãn_cách(cách_so_sánh.value), [...dòng_so_sánh.value.values()])]
      : []),
  ].filter((mục) => mục.số_ngày),
)
// Đánh sao các số ở option 3. 1 sao: số thuộc top (mặc định 20) nhiều lô nhất trong 4 tháng liền trước ngày đó. 3 sao: thuộc top của năm đó tính từ 1/1
// nếu năm đã qua đủ 6 tháng (từ 1/7), chưa đủ thì của toàn bộ năm trước. Không tính chính ngày đó, để kết quả của ngày
// không tự đẩy số lên top; bằng nhau thì xếp theo số như option 5. Không phụ thuộc ô "năm"
const SỐ_THÁNG_TOP_LÔ = 4
const SỐ_THÁNG_TỐI_THIỂU_CỦA_NĂM = 6
// Chọn top bao nhiêu số thì được sao
const CÁC_TOP_LÔ = [3, 5, 7, 10, 15, 17, 20]
const số_lượng_top_lô = ref(20)
// Tổng lô cộng dồn của 100 số tới hết từng ngày (xếp theo ngày), để tính top của mỗi dòng nhanh: lấy hiệu 2 mốc
const lô_cộng_dồn = computed(() => {
  const các_ngày = [...lô_2_con_theo_ngày.value]
    .filter(([, { lô }]) => lô.size)
    .map(([ngày, { lô }]) => ({ lúc: đổi_ngày_thành_số(ngày), lô }))
    .sort((a, b) => a.lúc - b.lúc)
  const cộng_dồn = [new Int32Array(100)] // cộng_dồn[i] = tổng của i ngày đầu
  for (const { lô } of các_ngày) {
    const tổng = cộng_dồn[cộng_dồn.length - 1].slice()
    for (const [số, lần] of lô) tổng[Number(số)] += lần
    cộng_dồn.push(tổng)
  }
  return { các_lúc: các_ngày.map(({ lúc }) => lúc), cộng_dồn }
})
// Có bao nhiêu ngày đã có kết quả trước mốc (tìm nhị phân)
const đếm_ngày_trước = (mốc: number) => {
  const { các_lúc } = lô_cộng_dồn.value
  let [thấp, cao] = [0, các_lúc.length]
  while (thấp < cao) {
    const giữa = (thấp + cao) >> 1
    if (các_lúc[giữa] < mốc) thấp = giữa + 1
    else cao = giữa
  }
  return thấp
}
// Tổng lô của từng số trong số_ngày ngày có kết quả gần nhất trước thời_điểm
const tổng_lô_các_ngày_gần_nhất = (thời_điểm: number, số_ngày: number) => {
  const { cộng_dồn } = lô_cộng_dồn.value
  const đến = đếm_ngày_trước(thời_điểm)
  const [đầu, cuối] = [cộng_dồn[Math.max(0, đến - số_ngày)], cộng_dồn[đến]]
  return new Map(SỐ_00_99.map((số, i) => [số, cuối[i] - đầu[i]]))
}
// top số nhiều lô nhất từ từ_lúc tới trước đến_lúc
const top_lô = (từ_lúc: number, đến_lúc: number) => {
  const { cộng_dồn } = lô_cộng_dồn.value
  const [đầu, cuối] = [cộng_dồn[đếm_ngày_trước(từ_lúc)], cộng_dồn[đếm_ngày_trước(đến_lúc)]]
  return SỐ_00_99.map((số, i) => ({ số, lần: cuối[i] - đầu[i] }))
    .filter(({ lần }) => lần > 0)
    .sort((a, b) => b.lần - a.lần || a.số.localeCompare(b.số))
    .slice(0, số_lượng_top_lô.value)
    .map(({ số }) => số)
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
const MÀU_1_SAO = '#facc15'
const MÀU_3_SAO = '#f472b6'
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
// Home: mỗi ngày của năm đang chọn 1 bảng, mới nhất ở trên. Lấy lô ra nhiều của cùng thứ tuần trước, 3 tuần trước hoặc 14 tuần trước (như option 2 lọc theo thứ) đem so với số lô của từng số đó
// ở cùng ngày âm các năm trước (như option 3). Không phụ thuộc các bộ lọc của option 2, 3
// Các tuần lấy số: 1 tuần thì chỉ xem tuần đó, nhiều tuần thì đặt cạnh nhau để so sánh, số có ở nhiều tuần hơn lên đầu
const LỰA_CHỌN_TUẦN_HOME = [
  { nhãn: 'tuần trước', các_tuần: [1] },
  { nhãn: '3 tuần trước', các_tuần: [3] },
  { nhãn: '14 tuần trước', các_tuần: [14] },
  { nhãn: 'so sánh tuần trước và 3 tuần trước', các_tuần: [1, 3] },
  { nhãn: 'so sánh tuần trước, 3 tuần trước và 14 tuần trước', các_tuần: [1, 3, 14] },
]
// vị trí trong LỰA_CHỌN_TUẦN_HOME; 'tự_nhập' = lấy số của đúng ngày cách đó bao nhiêu ngày, do người dùng nhập
const lựa_chọn_tuần_home = ref<number | 'tự_nhập'>(0)
const các_nguồn_home = computed(() =>
  lựa_chọn_tuần_home.value === 'tự_nhập'
    ? [{ nhãn: `${số_ngày_tự_nhập.home} ngày trước`, số_ngày: số_ngày_tự_nhập.home }]
    : LỰA_CHỌN_TUẦN_HOME[lựa_chọn_tuần_home.value].các_tuần.map((tuần) => ({
        nhãn: tuần === 1 ? 'tuần trước' : `${tuần} tuần trước`,
        số_ngày: tuần * 7,
      })),
)
const tính_home_của_ngày = (thời_điểm: number) => {
  const ngày = đổi_thời_điểm_thành_ngày(thời_điểm)
  const các_nguồn = các_nguồn_home.value.map(({ nhãn, số_ngày }) => {
    const ngày = đổi_thời_điểm_thành_ngày(thời_điểm - số_ngày * MILI_GIÂY_MỖI_NGÀY)
    const lô_nhiều = tính_tổng_của_ngày(ngày)?.lô_nhiều ?? []
    return {
      nhãn,
      ngày,
      theo_số: new Map(lô_nhiều.map(({ số, lần }, i) => [số, { vị_trí: i + 1, lần }])),
    }
  })
  const âm = ngày_âm_lịch(thời_điểm)
  const các_năm_trước = (dòng_theo_ngày_âm.value.get(`${âm.ngày}/${âm.tháng}`) ?? []).filter(
    (dòng) => dòng.thời_điểm < thời_điểm,
  )
  const lô_trong_ngày = lô_2_con_theo_ngày.value.get(ngày)?.lô
  const nhãn_nên_tránh = tạo_nhãn_nên_tránh(thời_điểm)
  const các_số = [...new Set(các_nguồn.flatMap(({ theo_số }) => [...theo_số.keys()]))]
    .map((số) => {
      const theo_nguồn = các_nguồn.map(({ theo_số }) => theo_số.get(số))
      const có_ở = theo_nguồn.flatMap((mục) => (mục ? [mục] : []))
      const lô_các_năm = các_năm_trước.map((dòng) => dòng.lô.get(số) ?? 0)
      return {
        số,
        nên_tránh: nhãn_nên_tránh(số),
        theo_nguồn,
        số_nguồn: có_ở.length,
        vị_trí: Math.min(...có_ở.map((mục) => mục.vị_trí)),
        lô_các_năm,
        số_năm: lô_các_năm.filter((n) => n > 0).length,
        tổng_lô: lô_các_năm.reduce((t, n) => t + n, 0),
        lô_ra: lô_trong_ngày?.size ? (lô_trong_ngày.get(số) ?? 0) : undefined,
      }
    })
    // số có ở nhiều tuần hơn lên trên (khi so sánh), rồi số ra ở nhiều năm nhất, nhiều lô hơn, rồi theo vị trí ở option 2
    .sort(
      (a, b) =>
        b.số_nguồn - a.số_nguồn ||
        b.số_năm - a.số_năm ||
        b.tổng_lô - a.tổng_lô ||
        a.vị_trí - b.vị_trí,
    )
  return {
    ngày,
    thời_điểm,
    là_hôm_nay: thời_điểm === lấy_hôm_nay(),
    âm_lịch: ghi_âm_lịch(thời_điểm),
    cát_hung: bát_quái_ngày(thời_điểm).mai_hoa.cát_hung,
    các_nguồn,
    các_năm_trước,
    các_số,
    // khi so sánh: các số có ở mọi tuần, rồi các số có ở ít tuần hơn (tới 2 tuần)
    các_nhóm_trùng: Array.from({ length: các_nguồn.length - 1 }, (_, i) => {
      const số_tuần = các_nguồn.length - i
      return {
        nhãn: i === 0 ? `có ở cả ${số_tuần} tuần` : `có ở ${số_tuần} tuần`,
        các_số: các_số.filter((mục) => mục.số_nguồn === số_tuần),
      }
    }),
    có_kết_quả: !!lô_trong_ngày?.size,
  }
}
const thứ_lọc_home = ref<'' | number>('')
const các_ngày_home = computed(() => {
  const hôm_nay = lấy_hôm_nay()
  const năm_mới_nhất = new Date(ngày_dữ_liệu_mới_nhất.value).getUTCFullYear()
  const các_ngày = [...lô_2_con_theo_ngày.value]
    .filter(([ngày, { lô }]) => lô.size && (!năm_lọc.value || ngày.slice(-4) === năm_lọc.value))
    .map(([ngày]) => đổi_ngày_thành_số(ngày))
  // hôm nay luôn có mặt dù chưa có kết quả, kể cả đầu năm khi sheet chưa có năm mới
  if (!năm_lọc.value || Number(năm_lọc.value) >= năm_mới_nhất) các_ngày.push(hôm_nay)
  return [...new Set(các_ngày)]
    .filter(
      (thời_điểm) =>
        thứ_lọc_home.value === '' || new Date(thời_điểm).getUTCDay() === thứ_lọc_home.value,
    )
    .sort((a, b) => b - a)
    .map(tính_home_của_ngày)
})
// Tìm số ở Home: nhập 1 hoặc nhiều số 2 chữ số (40, "40 44" hoặc 4044), số nào có trong bảng thì tô nền
const số_tìm_home = ref('')
const các_số_tìm_home = computed(() => new Set(số_tìm_home.value.match(/\d\d/g) ?? []))
const số_ngày_có_số_tìm = computed(
  () =>
    các_ngày_home.value.filter(({ các_số }) =>
      các_số.some(({ số }) => các_số_tìm_home.value.has(số)),
    ).length,
)
const KIỂU_SỐ_TÌM = {
  background: '#22d3ee',
  color: '#111827',
  padding: '1px 5px',
  borderRadius: '4px',
}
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

      <!-- Home: trang mặc định, mỗi ngày của năm đang chọn 1 bảng -->
      <template v-if="lựa_chọn === 'home'">
        <div :style="{ marginTop: '10px' }">
          lấy số từ
          <select v-model="lựa_chọn_tuần_home">
            <option v-for="(mục, i) in LỰA_CHỌN_TUẦN_HOME" :key="i" :value="i">
              {{ mục.nhãn }}
            </option>
            <option value="tự_nhập">tự nhập số ngày</option>
          </select>
          <template v-if="lựa_chọn_tuần_home === 'tự_nhập'">
            <input
              :value="số_ngày_tự_nhập.home"
              type="number"
              inputmode="numeric"
              min="1"
              :max="SỐ_NGÀY_TỐI_ĐA"
              :style="KIỂU_Ô_SỐ_NGÀY"
              @change="nhập_số_ngày('home', $event)"
            />
            ngày trước
          </template>
          , lọc thứ
          <select v-model="thứ_lọc_home">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          ({{ các_ngày_home.length }} ngày), tìm số
          <input
            v-model="số_tìm_home"
            inputmode="numeric"
            placeholder="vd 03"
            :style="{ width: '85px' }"
          />
          <button v-if="số_tìm_home" :style="{ marginLeft: '6px' }" @click="số_tìm_home = ''">
            bỏ tìm
          </button>
          <template v-if="các_số_tìm_home.size"> có ở {{ số_ngày_có_số_tìm }} ngày</template>
        </div>
        <!-- contentVisibility: ngày nằm ngoài màn hình thì trình duyệt chưa vẽ, để trang dài vẫn nhanh -->
        <div
          v-for="khối in các_ngày_home"
          :key="khối.ngày"
          :style="{
            marginTop: '14px',
            paddingTop: '10px',
            borderTop: '2px solid rgba(128, 128, 128, 0.6)',
            contentVisibility: 'auto',
            containIntrinsicSize: 'auto 480px',
          }"
        >
          <div>
            <span
              :style="KIỂU_LIÊN_KẾT"
              title="xem ngày này ở option 3 (lô theo ngày âm lịch)"
              @click="xem_ngày_ở_lô_âm_lịch(khối.ngày)"
              ><b
                >{{ khối.là_hôm_nay ? 'Hôm nay ' : '' }}{{ khối.ngày }} ({{
                  tên_thứ(khối.thời_điểm)
                }})</b
              >, âm lịch <b>{{ khối.âm_lịch }}</b></span
            >, mai hoa:
            <b
              :style="{
                background: NỀN_CÁT_HUNG[khối.cát_hung],
                padding: '1px 8px',
                borderRadius: '4px',
              }"
              >{{ khối.cát_hung }}</b
            >
          </div>
          <div :style="{ marginTop: '6px' }">
            <!-- tự nhập số ngày thì ngày lấy số có thể khác thứ -->
            <template v-if="lựa_chọn_tuần_home !== 'tự_nhập'">{{
              tên_thứ(khối.thời_điểm)
            }}</template>
            {{ khối.các_nguồn.map((nguồn) => nguồn.nhãn).join(', ') }}
            ({{ khối.các_nguồn.map((nguồn) => nguồn.ngày).join(', ') }})
            <template v-if="khối.có_kết_quả">
              – {{ khối.là_hôm_nay ? 'hôm nay ra' : 'ra' }}
              <b :style="{ color: MÀU_KẾT_QUẢ }"
                >{{ khối.các_số.filter((mục) => mục.lô_ra).length }} /
                {{ khối.các_số.length }} số</b
              >
              – tổng
              <b :style="{ color: MÀU_KẾT_QUẢ }"
                >{{ khối.các_số.reduce((t, mục) => t + (mục.lô_ra ?? 0), 0) }} lô</b
              >
            </template>
          </div>
          <div v-for="nhóm in khối.các_nhóm_trùng" :key="nhóm.nhãn" :style="{ marginTop: '6px' }">
            {{ nhóm.nhãn }}:
            <b v-if="!nhóm.các_số.length">không có số nào</b>
            <b v-else
              ><template v-for="(mục, i) in nhóm.các_số" :key="mục.số"
                >{{ i ? ', ' : ''
                }}<span :style="các_số_tìm_home.has(mục.số) ? KIỂU_SỐ_TÌM : {}">{{
                  mục.số
                }}</span></template
              ></b
            >
            <template v-if="khối.có_kết_quả && nhóm.các_số.length">
              – {{ khối.là_hôm_nay ? 'hôm nay ra' : 'ra' }}
              <b :style="{ color: MÀU_KẾT_QUẢ }"
                >{{ nhóm.các_số.filter((mục) => mục.lô_ra).length }} /
                {{ nhóm.các_số.length }} số</b
              >
            </template>
          </div>
          <div v-if="!khối.các_số.length" :style="{ marginTop: '8px', opacity: 0.6 }">
            {{ khối.các_nguồn.map((nguồn) => nguồn.nhãn).join(', ') }} không có kết quả
          </div>
          <div v-else :style="{ overflowX: 'auto', marginTop: '8px' }">
            <table
              :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }"
            >
              <thead>
                <tr>
                  <th
                    v-for="(tên, i) in [
                      'STT',
                      ...khối.các_nguồn.map((nguồn) => `Số ${nguồn.nhãn}`),
                      ...khối.các_năm_trước.map((dòng) => dòng.âm_lịch),
                      'Số năm có ra',
                      khối.là_hôm_nay ? 'Hôm nay' : 'Kết quả',
                    ]"
                    :key="tên"
                    :style="{
                      textAlign: 'left',
                      padding: '2px 12px',
                      whiteSpace: 'nowrap',
                      verticalAlign: 'top',
                      borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                    }"
                  >
                    {{ tên }}
                    <!-- ngày dương của từng năm trước -->
                    <div
                      v-if="khối.các_năm_trước[i - 1 - khối.các_nguồn.length]"
                      :style="{ fontSize: '15px', fontWeight: 'normal', opacity: 0.6 }"
                    >
                      {{ khối.các_năm_trước[i - 1 - khối.các_nguồn.length].ngày }}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <!-- số nào các năm trước đều ra thì tô nền xanh lá nhạt -->
                <tr
                  v-for="(mục, thứ_tự) in khối.các_số"
                  :key="mục.số"
                  :style="{
                    // vạch trắng ngăn các nhóm số có ở 3 tuần, 2 tuần, 1 tuần
                    borderTop:
                      thứ_tự > 0 && mục.số_nguồn !== khối.các_số[thứ_tự - 1].số_nguồn
                        ? '1px solid currentColor'
                        : '1px solid rgba(128, 128, 128, 0.3)',
                    background:
                      mục.số_năm && mục.số_năm === khối.các_năm_trước.length
                        ? NỀN_CÁT_HUNG['Cát']
                        : 'transparent',
                  }"
                >
                  <td :style="{ padding: '3px 12px', textAlign: 'right' }">{{ thứ_tự + 1 }}</td>
                  <td
                    v-for="(nguồn, i) in mục.theo_nguồn"
                    :key="`nguồn ${i}`"
                    :style="{
                      padding: '3px 12px',
                      whiteSpace: 'nowrap',
                      // khi so sánh: số chỉ có ở 1 tuần thì tô vàng ô của tuần đó
                      ...(nguồn && khối.các_nguồn.length > 1 && mục.số_nguồn === 1
                        ? { background: '#fef08a', color: '#111827' }
                        : {}),
                    }"
                  >
                    <template v-if="nguồn">
                      <span :style="{ fontSize: '15px', opacity: 0.6 }">[{{ nguồn.vị_trí }}]</span>
                      {{ ' '
                      }}<b :style="các_số_tìm_home.has(mục.số) ? KIỂU_SỐ_TÌM : {}">{{ mục.số }}</b
                      >×{{ nguồn.lần }}
                      <!-- khi so sánh nhiều tuần: chỉ ghi ở ô đầu tiên có số này -->
                      <span
                        v-if="mục.nên_tránh && i === mục.theo_nguồn.findIndex(Boolean)"
                        :title="CHÚ_THÍCH_NÊN_TRÁNH"
                        :style="KIỂU_NÊN_TRÁNH"
                        >{{ mục.nên_tránh }}</span
                      >
                    </template>
                    <span v-else :style="{ opacity: 0.35 }">-</span>
                  </td>
                  <td
                    v-for="(n, i) in mục.lô_các_năm"
                    :key="i"
                    :style="{ padding: '3px 12px', whiteSpace: 'nowrap' }"
                  >
                    <b v-if="n" :style="{ color: '#f97316' }">{{ n }}</b>
                    <span v-else :style="{ opacity: 0.35 }">-</span>
                  </td>
                  <td :style="{ padding: '3px 12px' }">
                    {{ mục.số_năm }} / {{ khối.các_năm_trước.length }}
                  </td>
                  <td :style="{ padding: '3px 12px', whiteSpace: 'nowrap' }">
                    <span v-if="mục.lô_ra === undefined" :style="{ opacity: 0.6 }"
                      >chưa có kết quả</span
                    >
                    <span v-else-if="mục.lô_ra" :style="kiểu_số_dự_đoán(mục.lô_ra)"
                      >ra ×{{ mục.lô_ra }}</span
                    >
                    <span v-else :style="{ opacity: 0.35 }">-</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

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
        <div :style="{ marginTop: '6px' }">
          <label>
            <input
              v-model="tô_theo_tuần"
              type="checkbox"
              :style="{ width: '40px', height: '40px' }"
            />
            tô màu các dòng theo tuần (chủ nhật → thứ 7)
          </label>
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
                        : (nền_tuần_theo_ngày.get(d.ngày) ?? 'transparent'),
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
          <!-- chọn nhanh: giải 8 của ngày mới nhất, số đang xem thì tô xanh -->
          <div v-if="giải_8_mới_nhất.các_số.length" :style="{ marginTop: '4px' }">
            giải 8 mới nhất ({{ giải_8_mới_nhất.ngày }}):
            <button
              v-for="mục in giải_8_mới_nhất.các_số"
              :key="mục.số"
              :title="mục.các_đài.join(', ')"
              :style="{
                marginLeft: '6px',
                fontWeight: 'bold',
                ...(mục.số === số_lô_chọn ? { background: '#22c55e', color: '#111827' } : {}),
              }"
              @click="số_lô_chọn = mục.số"
            >
              {{ mục.số }}
            </button>
          </div>
          <div :style="{ marginTop: '4px' }">
            tìm ngày
            <input
              v-model.number="ngày_tìm_số_lô"
              type="number"
              min="1"
              max="31"
              placeholder="vd 19"
              :style="{ width: '90px' }"
            />
            của các tháng (tô vàng)
            <button
              v-if="ngày_tìm_số_lô !== ''"
              :style="{ marginLeft: '6px' }"
              @click="ngày_tìm_số_lô = ''"
            >
              bỏ tìm
            </button>
          </div>
          <!-- chú thích màu nền theo cát hung (mai hoa) của ngày -->
          <div :style="{ marginTop: '4px' }">
            nền ô theo mai hoa của ngày:
            <span
              v-for="nhãn in CÁC_NHÃN_CÁT_HUNG"
              :key="nhãn"
              :style="{
                marginLeft: '8px',
                padding: '1px 8px',
                borderRadius: '4px',
                background: NỀN_CÁT_HUNG[nhãn],
              }"
              >{{ nhãn }}</span
            >
          </div>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['Ngày', ...THỨ_TỪ_CHỦ_NHẬT, 'Tổng tuần']"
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
                <td :style="{ padding: '2px 12px', textAlign: 'right', whiteSpace: 'nowrap' }">
                  {{ bảng_số_lô.tổng_theo_thứ.reduce((t, mục) => t + mục.lô, 0) }}
                  <span :style="{ fontWeight: 'normal', opacity: 0.6 }"
                    >/ {{ bảng_số_lô.tổng_theo_thứ.reduce((t, mục) => t + mục.ngày, 0) }} ngày</span
                  >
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
                  :title="`${ô.ngày}, mai hoa: ${ô.cát_hung}`"
                  :style="{
                    padding: '2px 12px',
                    textAlign: 'right',
                    whiteSpace: 'nowrap',
                    background:
                      ô.lần === undefined && !ô.sắp_tới ? 'transparent' : NỀN_CÁT_HUNG[ô.cát_hung],
                  }"
                >
                  <template v-if="ô.lần !== undefined">
                    <!-- tổng lô (cam) : lô từng đài | ... ngày -->
                    <b
                      v-if="ô.lần > 0"
                      :style="{
                        color: '#f97316',
                      }"
                      >{{ ô.lần }}</b
                    >
                    <span v-else :style="{ opacity: 0.35 }">0</span>
                    <span
                      :title="ô.theo_đài.map((đài) => `${tên_đài(đài.đài)}: ${đài.lần}`).join(', ')"
                      :style="{ fontSize: '16px' }"
                      >:
                      <template v-for="(đài, k) in ô.theo_đài" :key="đài.đài"
                        ><template v-if="k"> | </template
                        ><b
                          v-if="đài.lần > 0"
                          :style="{
                            color: '#4ade80',
                          }"
                          >{{ đài.lần }}</b
                        ><span v-else :style="{ opacity: 0.5 }">{{ đài.lần }}</span></template
                      ></span
                    >
                    <span :style="{ fontSize: '14px', opacity: 0.55 }"> - </span
                    ><span :style="kiểu_ngày_số_lô(ô.ngày_trong_tháng)">{{
                      ô.ngày.slice(0, 5)
                    }}</span>
                  </template>
                  <span v-else-if="ô.sắp_tới" :style="kiểu_ngày_số_lô(ô.ngày_trong_tháng)">{{
                    ô.ngày.slice(0, 5)
                  }}</span>
                </td>
                <!-- tổng lô trong tuần; tuần chưa đủ 7 ngày có kết quả thì ghi thêm số ngày -->
                <td :style="{ padding: '2px 12px', textAlign: 'right', whiteSpace: 'nowrap' }">
                  <b :style="dòng.tổng_tuần ? { color: '#f97316' } : { opacity: 0.35 }">{{
                    dòng.tổng_tuần
                  }}</b>
                  <span v-if="dòng.số_ngày < 7" :style="{ fontSize: '14px', opacity: 0.55 }">
                    / {{ dòng.số_ngày }} ngày</span
                  >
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
          , thứ tự các số
          <select v-model="xếp_từ_giải_8">
            <option :value="false">mặc định (00 → 99)</option>
            <option :value="true">giải 8 → giải đặc biệt</option>
          </select>
          , lọc thứ
          <select v-model="thứ_lọc_âm_lịch">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          ({{ bảng_lô_âm_lịch.length }} ngày)
          <template v-if="ngày_lọc_âm_lịch">
            , đang lọc ngày <b>{{ ngày_lọc_âm_lịch }}</b>
            <button :style="{ marginLeft: '6px' }" @click="ngày_lọc_âm_lịch = ''">bỏ lọc</button>
          </template>
        </div>
        <div :style="{ marginTop: '6px' }">
          xem các số của năm trước có ra vào ngày đó năm nay không, chọn các số (số có ra thì
          <b :style="{ color: MÀU_SỐ_CÓ_RA }">màu đỏ</b>)
          <!-- flexWrap: màn hình hẹp thì các ô tự xuống dòng -->
          <div :style="{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginTop: '6px' }">
            <label v-for="lần in các_nhóm_lô" :key="lần" :style="{ whiteSpace: 'nowrap' }">
              <!-- to gấp đôi checkbox ở các option khác (20px) -->
              <input
                v-model="nhóm_lô_được_chọn"
                type="checkbox"
                :value="lần"
                :style="{ width: '40px', height: '40px' }"
              />
              {{ lần }} lô
            </label>
          </div>
        </div>
        <div :style="{ marginTop: '6px' }">
          <div><u>gạch dưới</u> = số có lô ở ít nhất 2 năm trước khác nhau</div>
          <div>
            <span :style="KIỂU_GẠCH_GIẢI_8">gạch xanh trên đầu</span> = số thuộc giải 8 của ngày
            liền trước
          </div>
          <div>
            <span :style="{ color: MÀU_1_SAO }">★</span> = thuộc top {{ số_lượng_top_lô }} số ra
            nhiều lô nhất trong {{ SỐ_THÁNG_TOP_LÔ }} tháng trước đó
          </div>
          <div>
            <span :style="{ color: MÀU_3_SAO }">★★★</span> = thuộc top {{ số_lượng_top_lô }} của
            năm, tính tới trước ngày đó (năm chưa đủ {{ SỐ_THÁNG_TỐI_THIỂU_CỦA_NĂM }} tháng thì tính
            toàn bộ năm trước)
          </div>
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
              <template v-for="cụm in bảng_lô_âm_lịch" :key="cụm.mốc.ngày">
                <tr
                  v-for="dòng in cụm.các_dòng"
                  :key="dòng.ngày"
                  :style="
                    dòng === cụm.mốc
                      ? {
                          borderTop: '2px solid currentColor',
                          background: NỀN_CÁT_HUNG[cụm.cát_hung],
                        }
                      : { borderTop: '1px dashed rgba(128, 128, 128, 0.5)' }
                  "
                >
                  <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                    <b>{{ dòng.âm_lịch }}</b>
                    <div :style="{ fontSize: '16px', opacity: 0.6 }">
                      {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                      <div v-if="dòng === cụm.mốc">mai hoa: {{ cụm.cát_hung }}</div>
                    </div>
                    <!-- giải 8 hôm trước: số nào ngày này có lô thì tô nền đỏ (chữ đỏ khó đọc trên nền hung / hao), không có ở dòng nào của cụm (kể cả các năm trước) thì gạch dưới xanh dương -->
                    <div v-if="dòng === cụm.mốc && cụm.giải_8.size" :style="{ fontSize: '16px' }">
                      <span :style="{ opacity: 0.6 }">giải 8 hôm trước:</span>
                      <span
                        v-for="số in cụm.giải_8"
                        :key="số"
                        :style="{
                          marginLeft: '8px',
                          ...(dòng.lô.get(số)
                            ? kiểu_số_dự_đoán(dòng.lô.get(số))
                            : cụm.các_dòng.some(({ lô }) => lô.get(số))
                              ? { opacity: 0.6 }
                              : { borderBottom: '2px solid #38bdf8' }),
                        }"
                        >{{ số }}</span
                      >
                    </div>
                  </td>
                  <td :style="{ padding: '4px 12px' }">
                    <!-- chỉ dòng hôm nay và ngày mai mới có thể chưa có kết quả -->
                    <span v-if="dòng.các_nhóm.length === 0" :style="{ opacity: 0.6 }">
                      {{ dòng.thời_điểm > lấy_hôm_nay() ? 'ngày mai' : 'hôm nay' }} chưa có kết quả
                    </span>
                    <!-- mỗi nhóm: số lô (cam) rồi các số có đúng số lô đó, mỗi nhóm 1 hàng -->
                    <div v-for="[lần, các_số] in dòng.các_nhóm" :key="lần">
                      <b :style="{ color: '#f97316' }">{{ lần }} lô:</b>
                      <!-- key theo vị trí: key theo số thì khi đổi thứ tự, Vue dời số mà bỏ lại khoảng trắng, các số dính nhau -->
                      <template v-for="(số, i) in các_số" :key="i">
                        {{ ' '
                        }}<span :style="{ whiteSpace: 'nowrap' }"
                          ><span :style="kiểu_số_lô_âm_lịch(cụm, dòng, lần, số)">{{ số }}</span
                          ><span
                            v-if="cụm.một_sao.has(số)"
                            :style="{ color: MÀU_1_SAO, fontSize: '14px' }"
                            >★</span
                          ><span
                            v-if="cụm.ba_sao.has(số)"
                            :style="{ color: MÀU_3_SAO, fontSize: '14px' }"
                            >★★★</span
                          ></span
                        >
                      </template>
                    </div>
                    <!-- các số của nhóm đang chọn vào ngày mốc: số có ra thì tô nền kèm số lô, không ra thì mờ -->
                    <div
                      v-for="(mục, k) in so_với_mốc(cụm, dòng)"
                      :key="k"
                      :style="{
                        marginTop: '4px',
                        paddingLeft: '10px',
                        borderLeft: `3px solid ${MÀU_KẾT_QUẢ}`,
                      }"
                    >
                      <template v-if="mục.số_ra === 0">
                        so với {{ cụm.mốc.âm_lịch }} âm ({{ cụm.mốc.ngày }}): chưa có kết quả
                      </template>
                      <template v-else>
                        so với {{ cụm.mốc.âm_lịch }} âm ({{ cụm.mốc.ngày }}):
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
                          <template v-for="(số, i) in nhóm.kết_quả" :key="i">
                            {{ ' '
                            }}<span
                              :style="
                                số.lần
                                  ? {
                                      background: NỀN_LÔ_RA_LẠI,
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
                <!-- hàng cuối cụm: các số ngày mốc (dòng tô nền) có ra mà không năm trước nào có -->
                <tr v-if="cụm.số_mới" :style="{ borderTop: '1px dashed rgba(128, 128, 128, 0.5)' }">
                  <td :style="{ padding: '4px 12px', verticalAlign: 'top' }">
                    <b>Năm trước không có</b>
                    <div :style="{ fontSize: '16px', opacity: 0.6 }">
                      {{ cụm.số_mới.reduce((t, [, các_số]) => t + các_số.length, 0) }} /
                      {{ cụm.mốc.lô.size }} số ra ngày {{ cụm.mốc.ngày }}
                    </div>
                  </td>
                  <td :style="{ padding: '4px 12px' }">
                    <span v-if="!cụm.số_mới.length" :style="{ opacity: 0.6 }">không có số nào</span>
                    <div v-for="[lần, các_số] in cụm.số_mới" :key="lần">
                      <b :style="{ color: '#f97316' }">{{ lần }} lô:</b>
                      <template v-for="(số, i) in các_số" :key="i">
                        {{ ' '
                        }}<span :style="{ whiteSpace: 'nowrap' }"
                          ><span :style="kiểu_số_lô_âm_lịch(cụm, cụm.mốc, lần, số)">{{ số }}</span
                          ><span
                            v-if="cụm.một_sao.has(số)"
                            :style="{ color: MÀU_1_SAO, fontSize: '14px' }"
                            >★</span
                          ><span
                            v-if="cụm.ba_sao.has(số)"
                            :style="{ color: MÀU_3_SAO, fontSize: '14px' }"
                            >★★★</span
                          ></span
                        >
                      </template>
                    </div>
                  </td>
                </tr>
              </template>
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

      <template v-else-if="lựa_chọn === 'dự_đoán_3_số'">
        <div :style="{ marginTop: '6px' }">
          Dự đoán bằng
          <select v-model="lựa_chọn_số_tuần">
            <option v-for="tuần in LỰA_CHỌN_SỐ_TUẦN" :key="tuần" :value="tuần">
              {{ tuần }} tuần
            </option>
            <option value="tự_nhập">tự nhập số ngày</option>
          </select>
          <template v-if="theo_ngày_tự_nhập">
            <input
              :value="số_ngày_tự_nhập.dự_đoán"
              type="number"
              inputmode="numeric"
              min="1"
              :max="SỐ_NGÀY_TỐI_ĐA"
              :style="KIỂU_Ô_SỐ_NGÀY"
              @change="nhập_số_ngày('dự_đoán', $event)"
            />
            ngày gần nhất (mọi thứ)
          </template>
          <template v-else>cùng thứ gần nhất</template>
          , so sánh với
          <select v-model="lựa_chọn_so_sánh">
            <option value="">không so sánh</option>
            <option
              v-for="tuần in LỰA_CHỌN_SỐ_TUẦN"
              :key="tuần"
              :value="tuần"
              :disabled="tuần === lựa_chọn_số_tuần"
            >
              {{ tuần }} tuần
            </option>
          </select>
          , lọc thứ
          <select v-model="thứ_lọc_dự_đoán">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          <label :style="{ display: 'inline-block', marginRight: '12px' }">
            <input
              v-model="so_với_năm_trước"
              type="checkbox"
              :style="{ width: '40px', height: '40px' }"
            />
            so với cùng ngày năm trước
          </label>
          <label :style="{ display: 'inline-block', marginRight: '12px' }">
            <input
              v-model="bỏ_số_nên_tránh"
              type="checkbox"
              :style="{ width: '40px', height: '40px' }"
            />
            bỏ số nên tránh (đài đang rất ít ra)
          </label>
          <label :style="{ display: 'inline-block', marginRight: '12px' }">
            <input
              v-model="chỉ_ngày_không_ra"
              type="checkbox"
              :style="{ width: '40px', height: '40px' }"
            />
            chỉ hiện ngày không ra lô nào ({{ các_dòng_không_ra.length }} ngày)
          </label>
        </div>
        <div :style="{ marginTop: '6px' }">
          tìm số
          <input
            v-model="số_tìm_dự_đoán"
            inputmode="numeric"
            placeholder="vd 03"
            :style="{ width: '85px' }"
          />
          <button v-if="số_tìm_dự_đoán" :style="{ marginLeft: '6px' }" @click="số_tìm_dự_đoán = ''">
            bỏ tìm
          </button>
          <template v-if="các_số_tìm_dự_đoán.size">
            có ở {{ các_dòng_tìm_dự_đoán.length }} ngày<template
              v-if="kết_quả_tìm_dự_đoán.ngày_chỉ_bằng"
            >
              ({{ kết_quả_tìm_dự_đoán.ngày_chỉ_bằng }} ngày chỉ ở phần "bằng")</template
            ><template v-if="kết_quả_tìm_dự_đoán.số_lần"
              >, ra
              <b :style="{ color: MÀU_KẾT_QUẢ }"
                >{{ kết_quả_tìm_dự_đoán.có_ra }} / {{ kết_quả_tìm_dự_đoán.số_lần }} lần</b
              >
              dự đoán, tổng
              <b :style="{ color: '#f97316' }">{{ kết_quả_tìm_dự_đoán.lô }} lô</b></template
            >
          </template>
        </div>
        <div
          v-for="(tổng_hợp, k) in các_tổng_hợp_3_số"
          :key="k"
          :style="k ? { background: NỀN_SO_SÁNH } : {}"
        >
          <div :style="{ marginTop: '6px' }">
            <template v-if="cách_so_sánh"
              ><b>{{ tổng_hợp.nhãn }}</b
              >:
            </template>
            <b>{{ tổng_hợp.ngày_có_ra }} / {{ tổng_hợp.số_ngày }}</b> ngày có ra, tổng
            <b :style="{ color: '#f97316' }">{{ tổng_hợp.lô_ra }} lô</b>
            <span :style="{ opacity: 0.6 }">
              (chọn bừa 3 số: khoảng {{ tổng_hợp.chọn_bừa.toFixed(0) }} lô)</span
            >
          </div>
          <div v-for="nhóm in tổng_hợp.xanh_đỏ" :key="nhóm.nhãn">
            {{ nhóm.nhãn }}: <b :style="{ color: màu_xanh_đỏ(true) }">{{ nhóm.xanh }} xanh</b> /
            <b :style="{ color: màu_xanh_đỏ(false) }">{{ nhóm.đỏ }} đỏ</b>
            <span :style="{ opacity: 0.6 }">
              ({{ ((nhóm.xanh / nhóm.số_ngày) * 100).toFixed(0) }}% xanh)</span
            >
          </div>
        </div>
        <template v-if="so_với_năm_trước">
          <div v-for="nhóm in tổng_hợp_so_năm_trước" :key="String(nhóm.xanh)">
            ngày năm trước
            <b :style="{ color: màu_xanh_đỏ(nhóm.xanh) }">{{ nhóm.xanh ? 'xanh' : 'đỏ' }}</b
            >: năm nay
            <b :style="{ color: màu_xanh_đỏ(true) }"
              >{{ nhóm.năm_nay_xanh }} / {{ nhóm.số_ngày }} xanh</b
            >
            <span :style="{ opacity: 0.6 }">
              ({{ ((nhóm.năm_nay_xanh / nhóm.số_ngày) * 100).toFixed(0) }}%)</span
            >
          </div>
          <div v-if="tổng_hợp_ra_lại_năm_nay.số_ngày">
            3 số của năm trước ra lại năm nay:
            <b>{{ tổng_hợp_ra_lại_năm_nay.ngày_có_ra }} / {{ tổng_hợp_ra_lại_năm_nay.số_ngày }}</b>
            ngày có ra, tổng
            <b :style="{ color: '#f97316' }">{{ tổng_hợp_ra_lại_năm_nay.lô_ra }} lô</b>
            <span :style="{ opacity: 0.6 }">
              (chọn bừa 3 số: khoảng {{ tổng_hợp_ra_lại_năm_nay.chọn_bừa.toFixed(0) }} lô)</span
            >
          </div>
        </template>
        <div>
          <b :style="KIỂU_GẠCH_HÔM_QUA">gạch dưới</b> = số ra nhiều lô nhất của ngày liền trước;
          "bằng" = các số bằng điểm với số 3 (không tính vào lô ra); bấm vào số để xem ở option 4,
          bấm vào ngày để xem ở option 3
        </div>
        <div v-if="bảng_dự_đoán_3_số.số_ngày_bỏ" :style="{ marginTop: '6px', opacity: 0.6 }">
          không hiện {{ bảng_dự_đoán_3_số.số_ngày_bỏ }} ngày vì chưa đủ
          {{ nhãn_cách(cách_cần_nhiều_nhất) }} dữ liệu trước đó
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'STT',
                    'Ngày',
                    ...Array.from({ length: SỐ_LƯỢNG_DỰ_ĐOÁN }, (_, i) => `Số ${i + 1}`),
                    'Lô ra',
                    ...(cách_so_sánh
                      ? [
                          ...Array.from(
                            { length: SỐ_LƯỢNG_DỰ_ĐOÁN },
                            (_, i) => `So sánh: số ${i + 1}`,
                          ),
                          'So sánh: lô ra',
                          TÊN_CỘT_GỘP,
                        ]
                      : []),
                    ...(so_với_năm_trước
                      ? [
                          'Cùng ngày năm trước',
                          ...Array.from(
                            { length: SỐ_LƯỢNG_DỰ_ĐOÁN },
                            (_, i) => `Năm trước: số ${i + 1}`,
                          ),
                          'Năm trước: lô ra',
                        ]
                      : []),
                  ]"
                  :key="tên"
                  :style="{
                    textAlign: [
                      'STT',
                      'Lô ra',
                      'So sánh: lô ra',
                      TÊN_CỘT_GỘP,
                      'Năm trước: lô ra',
                    ].includes(tên)
                      ? 'right'
                      : 'left',
                    padding: '2px 12px',
                    whiteSpace: 'nowrap',
                    background: tên.startsWith('So sánh') ? NỀN_SO_SÁNH : undefined,
                    borderBottom: '1px solid rgba(128, 128, 128, 0.5)',
                  }"
                >
                  {{ tên }}
                  <div
                    v-for="cách in tên.startsWith('Số ')
                      ? [cách_dự_đoán_chính]
                      : cách_so_sánh && tên.startsWith('So sánh: số')
                        ? [cách_so_sánh]
                        : []"
                    :key="nhãn_cách(cách)"
                    :style="{ fontSize: '15px', fontWeight: 'normal', opacity: 0.6 }"
                  >
                    số lô trong {{ nhãn_cách(cách) }}
                  </div>
                  <div
                    v-if="tên === TÊN_CỘT_GỘP"
                    :style="{ fontSize: '15px', fontWeight: 'normal', opacity: 0.6 }"
                  >
                    gộp {{ các_cách_dự_đoán.map(nhãn_cách).join(' và ') }}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <!-- ngày chưa có kết quả là STT 0, các ngày đã có kết quả đếm từ 1 như option 2 -->
              <tr
                v-for="{ dòng, stt } in các_dòng_dự_đoán_hiển_thị"
                :key="dòng.ngày"
                :style="{ borderTop: '1px solid rgba(128, 128, 128, 0.3)', whiteSpace: 'nowrap' }"
              >
                <td :style="{ padding: '4px 12px', textAlign: 'right', opacity: 0.6 }">
                  {{ stt }}
                </td>
                <!-- ngày có lời thì xanh, không thì đỏ; tô cả ở cột Ngày vì cột Lô ra có thể nằm ngoài màn hình -->
                <td
                  :style="{
                    padding: '4px 12px',
                    color: dòng.có_kết_quả ? màu_xanh_đỏ(dòng.xanh) : 'inherit',
                  }"
                >
                  <span
                    v-if="các_ngày_ở_lô_âm_lịch.has(dòng.ngày)"
                    :style="KIỂU_LIÊN_KẾT"
                    @click="xem_ngày_ở_lô_âm_lịch(dòng.ngày)"
                    >{{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})</span
                  >
                  <template v-else>{{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})</template>
                </td>
                <!-- 3 số và lô ra của cách chính, rồi của cách so sánh (có nền) -->
                <template v-for="(nhóm, k) in các_nhóm_số(dòng)" :key="k">
                  <td
                    v-for="(mục, i) in nhóm.các_số"
                    :key="mục.số"
                    :style="{ padding: '4px 12px', background: k ? NỀN_SO_SÁNH : undefined }"
                  >
                    <span
                      :style="{ ...kiểu_số_dự_đoán(mục.ra), ...KIỂU_SỐ_BẤM_ĐƯỢC }"
                      @click="xem_số_ở_số_lô(mục.số)"
                    >
                      <b
                        :style="{
                          ...(các_số_tìm_dự_đoán.has(mục.số) ? KIỂU_SỐ_TÌM : {}),
                          ...(mục.hôm_qua_nhiều_nhất ? KIỂU_GẠCH_HÔM_QUA : {}),
                        }"
                        >{{ mục.số }}</b
                      >
                      <span :style="{ fontSize: '15px', opacity: 0.6 }"> ({{ mục.tần_suất }})</span>
                      <b v-if="mục.ra"> → ra ×{{ mục.ra }}</b>
                    </span>
                    <span
                      v-if="mục.nên_tránh"
                      :title="CHÚ_THÍCH_NÊN_TRÁNH"
                      :style="KIỂU_NÊN_TRÁNH"
                      >{{ mục.nên_tránh }}</span
                    >
                    <div
                      v-if="i === nhóm.các_số.length - 1 && nhóm.bằng_điểm.length"
                      :style="KIỂU_BẰNG_ĐIỂM"
                    >
                      bằng:
                      <template v-for="x in nhóm.bằng_điểm" :key="x.số"
                        >{{ ' '
                        }}<b
                          v-if="x.ra"
                          :style="{
                            ...KIỂU_SỐ_BẤM_ĐƯỢC,
                            ...(các_số_tìm_dự_đoán.has(x.số) ? KIỂU_SỐ_TÌM : { color: '#f97316' }),
                          }"
                          @click="xem_số_ở_số_lô(x.số)"
                          >{{ x.số }}×{{ x.ra }}</b
                        ><span
                          v-else
                          :style="{
                            ...KIỂU_SỐ_BẤM_ĐƯỢC,
                            ...(các_số_tìm_dự_đoán.has(x.số) ? KIỂU_SỐ_TÌM : {}),
                          }"
                          @click="xem_số_ở_số_lô(x.số)"
                          >{{ x.số }}</span
                        ></template
                      >
                    </div>
                  </td>
                  <td
                    :style="{
                      padding: '4px 12px',
                      textAlign: 'right',
                      background: k ? NỀN_SO_SÁNH : undefined,
                    }"
                  >
                    <span v-if="!nhóm.có_kết_quả" :style="{ opacity: 0.6 }">chưa có kết quả</span>
                    <b v-else :style="{ color: màu_xanh_đỏ(nhóm.xanh) }">{{ nhóm.lô_ra }} lô</b>
                  </td>
                </template>
                <!-- gộp cả 2 cách, số trùng chỉ tính 1 lần -->
                <td v-if="cách_so_sánh" :style="{ padding: '4px 12px', textAlign: 'right' }">
                  <!-- lời xanh, lỗ đỏ theo cùng mức với option 2 -->
                  <b
                    v-for="gộp in [gộp_2_cách(dòng)]"
                    :key="gộp.số_dự_đoán"
                    :style="
                      kiểu_lời_lỗ(
                        { thời_điểm: dòng.thời_điểm, kết_quả: dòng.có_kết_quả ? dòng : undefined },
                        gộp.số_lô,
                        gộp.số_dự_đoán,
                      )
                    "
                    ><template v-if="dòng.có_kết_quả">{{ gộp.số_lô }} lô / </template
                    >{{ gộp.số_dự_đoán }} dự đoán</b
                  >
                </td>
                <!-- cùng ngày năm trước: các cột trình bày giống năm nay -->
                <template v-if="so_với_năm_trước">
                  <td
                    v-if="!dòng_năm_trước.has(dòng.thời_điểm)"
                    :colspan="SỐ_LƯỢNG_DỰ_ĐOÁN + 2"
                    :style="{ padding: '4px 12px', opacity: 0.6 }"
                  >
                    không đủ dữ liệu
                  </td>
                  <template
                    v-for="trước in [dòng_năm_trước.get(dòng.thời_điểm)].flatMap((x) => x ?? [])"
                    :key="trước.ngày"
                  >
                    <td :style="{ padding: '4px 12px', color: màu_xanh_đỏ(trước.xanh) }">
                      {{ trước.ngày }} ({{ tên_thứ(trước.thời_điểm) }})
                    </td>
                    <td
                      v-for="(mục, i) in trước.các_số"
                      :key="mục.số"
                      :style="{ padding: '4px 12px' }"
                    >
                      <span
                        :style="{ ...kiểu_số_dự_đoán(mục.ra), ...KIỂU_SỐ_BẤM_ĐƯỢC }"
                        @click="xem_số_ở_số_lô(mục.số)"
                      >
                        <b :style="mục.hôm_qua_nhiều_nhất ? KIỂU_GẠCH_HÔM_QUA : {}">{{ mục.số }}</b>
                        <span :style="{ fontSize: '15px', opacity: 0.6 }">
                          ({{ mục.tần_suất }})</span
                        >
                        <b v-if="mục.ra"> → ra ×{{ mục.ra }}</b>
                      </span>
                      <span
                        v-if="mục.nên_tránh"
                        :title="CHÚ_THÍCH_NÊN_TRÁNH"
                        :style="KIỂU_NÊN_TRÁNH"
                        >{{ mục.nên_tránh }}</span
                      >
                      <!-- số này có ra lại vào ngày của năm nay không -->
                      <div v-if="dòng.có_kết_quả" :style="KIỂU_NĂM_NAY">
                        năm nay:
                        <b
                          v-if="lô_năm_nay_của_số(dòng.ngày, mục.số)"
                          :style="{ color: màu_xanh_đỏ(true) }"
                          >ra ×{{ lô_năm_nay_của_số(dòng.ngày, mục.số) }}</b
                        >
                        <span v-else :style="{ opacity: 0.6 }">không ra</span>
                      </div>

                      <div
                        v-if="i === trước.các_số.length - 1 && trước.bằng_điểm.length"
                        :style="KIỂU_BẰNG_ĐIỂM"
                      >
                        bằng:
                        <template v-for="x in trước.bằng_điểm" :key="x.số"
                          >{{ ' '
                          }}<b
                            v-if="x.ra"
                            :style="{ color: '#f97316', ...KIỂU_SỐ_BẤM_ĐƯỢC }"
                            @click="xem_số_ở_số_lô(x.số)"
                            >{{ x.số }}×{{ x.ra }}</b
                          ><span v-else :style="KIỂU_SỐ_BẤM_ĐƯỢC" @click="xem_số_ở_số_lô(x.số)">{{
                            x.số
                          }}</span></template
                        >
                      </div>
                    </td>
                    <td :style="{ padding: '4px 12px', textAlign: 'right' }">
                      <b :style="{ color: màu_xanh_đỏ(trước.xanh) }">{{ trước.lô_ra }} lô</b>
                    </td>
                  </template>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'tổng_giải'">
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
          của các tháng, dự đoán từ
          <select v-model="cách_dự_đoán_tổng">
            <option value="">{{ nhãn_kỳ_trước_theo_lọc }}</option>
            <option value="3_tuần">3 tuần trước</option>
            <option value="tự_nhập">tự nhập số ngày</option>
          </select>
          <template v-if="cách_dự_đoán_tổng === 'tự_nhập'">
            <input
              :value="số_ngày_tự_nhập.tổng"
              type="number"
              inputmode="numeric"
              min="1"
              :max="SỐ_NGÀY_TỐI_ĐA"
              :style="KIỂU_Ô_SỐ_NGÀY"
              @change="nhập_số_ngày('tổng', $event)"
            />
            ngày trước
          </template>
          , thứ tự các số cùng số lô
          <select v-model="xếp_lô_nhiều_từ_giải_8">
            <option :value="false">mặc định (00 → 99)</option>
            <option :value="true">giải 8 → giải đặc biệt</option>
          </select>
          ({{ bảng_tổng_giải.length }} ngày)
        </div>
        <div :style="{ marginTop: '6px' }">
          <label>
            <input
              v-model="xem_hôm_trước"
              type="checkbox"
              :style="{ width: '40px', height: '40px' }"
            />
            xem các số ở cột "Lô ra nhiều" có ra ngày hôm trước không, có thì ghi
            <span :style="{ ...KIỂU_CÓ_Ở_HÔM_TRƯỚC, display: 'inline-block' }">màu vàng</span> phía
            dưới
          </label>
          <span
            v-if="xem_hôm_trước && kỳ_trước_là_hôm_trước"
            :style="{ marginLeft: '6px', opacity: 0.6 }"
            >(đang lấy số từ hôm trước rồi nên số nào cũng có, không ghi)</span
          >
        </div>
        <!-- vị trí nào trong cột "Lô ra nhiều" của kỳ trước hay ra lại, tính trên các ngày đang hiển thị -->
        <div v-if="tổng_hợp_vị_trí_lô_nhiều.length" :style="{ marginTop: '6px' }">
          <span
            v-for="mục in tổng_hợp_vị_trí_lô_nhiều"
            :key="mục.vị_trí"
            :title="`vị trí ${mục.vị_trí}: ${mục.có_ra} / ${mục.số_lần} lần có ra, tổng ${mục.lô} lô`"
            :style="{
              marginLeft: '12px',
              display: 'inline-block',
              whiteSpace: 'nowrap',
              ...kiểu_tỉ_lệ(mục),
            }"
          >
            [{{ mục.vị_trí }}] {{ mục.có_ra }}/{{ mục.số_lần }}
            <span :style="{ fontSize: '15px', opacity: 0.6 }">({{ phần_trăm_ra(mục) }}%)</span>
          </span>
        </div>
        <!-- 2 số cuối của tổng cột giải nào ở kỳ trước hay ra, tính trên các ngày đang hiển thị -->
        <div v-if="tổng_hợp_cột_giải.số_lần" :style="{ marginTop: '6px' }">
          <span
            v-for="cột in tổng_hợp_cột_giải.các_cột"
            :key="cột.tên"
            :title="`${cột.tên}: ${cột.có_ra} / ${cột.số_lần} ngày có ra, tổng ${cột.lô} lô`"
            :style="{
              marginLeft: '12px',
              display: 'inline-block',
              whiteSpace: 'nowrap',
              ...kiểu_tỉ_lệ(cột),
            }"
          >
            [{{ cột.tên }}] {{ cột.có_ra }}/{{ cột.số_lần }}
            <span :style="{ fontSize: '15px', opacity: 0.6 }">({{ phần_trăm_ra(cột) }}%)</span>
          </span>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'STT',
                    'Ngày',
                    'Lô ra nhiều',
                    'Đài',
                    ...TÊN_CÁC_CỘT_SỐ,
                    'Cộng các tổng',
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
              <!-- mỗi ngày: mỗi đài 1 dòng số, cuối cùng (đài = null) là dòng tổng theo chiều dọc; ô ngày và lô ra nhiều gộp cả ngày -->
              <template v-for="(dòng, stt) in bảng_tổng_giải_hiển_thị" :key="dòng.ngày">
                <tr
                  v-for="(đài, vị_trí) in [...(dòng.kết_quả?.các_đài ?? []), null]"
                  :key="đài?.đài ?? ''"
                  :style="{
                    borderTop:
                      vị_trí === 0
                        ? '1px solid currentColor'
                        : '1px dashed rgba(128, 128, 128, 0.5)',
                    fontWeight: đài ? 'normal' : 'bold',
                  }"
                >
                  <td
                    v-if="vị_trí === 0"
                    :rowspan="(dòng.kết_quả?.các_đài.length ?? 0) + 1"
                    :style="{ padding: '2px 12px', textAlign: 'right', verticalAlign: 'top' }"
                  >
                    {{ stt }}
                  </td>
                  <td
                    v-if="vị_trí === 0"
                    :rowspan="(dòng.kết_quả?.các_đài.length ?? 0) + 1"
                    :style="{ padding: '2px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                  >
                    {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})
                    <!-- cột "Lô ra nhiều": tổng lô ra / số dự đoán từ kỳ trước -->
                    <div v-if="dòng.dự_đoán" :style="{ fontWeight: 'bold' }">
                      <template v-if="dòng.kết_quả">
                        <span :style="{ color: '#f97316' }"
                          >{{ dòng.dự_đoán.tổng_lô_nhiều_ra }} lô</span
                        >
                        /
                      </template>
                      <span
                        :style="
                          kiểu_lời_lỗ(
                            dòng,
                            dòng.dự_đoán.tổng_lô_nhiều_ra,
                            dòng.dự_đoán.lô_nhiều.length,
                          )
                        "
                        >{{ dòng.dự_đoán.lô_nhiều.length }} dự đoán</span
                      >
                    </div>
                  </td>
                  <!-- lô ra nhiều của kỳ trước dạng [vị trí] số×số lần, ngày này có ra thì tô nền;
                       gạch xanh dương trên / xanh lá dưới = số cũng có ở hàng ngay trên / ngay dưới -->
                  <td
                    v-if="vị_trí === 0"
                    :rowspan="(dòng.kết_quả?.các_đài.length ?? 0) + 1"
                    :style="{ padding: '2px 12px', verticalAlign: 'top', fontWeight: 'bold' }"
                  >
                    <div v-if="dòng.dự_đoán">
                      <div :style="{ ...KIỂU_NHÃN_DỰ_ĐOÁN, whiteSpace: 'nowrap' }">
                        từ {{ nhãn_kỳ_trước }} ({{ dòng.dự_đoán.ngày_trước }}):
                        <template
                          v-for="mục in [lô_hôm_trước.get(dòng.ngày)].filter((m) => !!m)"
                          :key="mục.hôm_trước"
                        >
                          <br />hôm trước ({{ mục.hôm_trước }})
                          {{
                            mục.lô.size
                              ? `có ${mục.số_có} / ${dòng.dự_đoán.lô_nhiều.length} số`
                              : 'chưa có kết quả'
                          }}
                        </template>
                      </div>
                      <div :style="KIỂU_LƯỚI_3_SỐ">
                        <span
                          v-for="(lô, i) in dòng.dự_đoán.lô_nhiều"
                          :key="lô.số"
                          :style="{
                            ...ô_trong_lưới(i),
                            ...kiểu_số_dự_đoán(lô.ra),
                            ...kiểu_gạch_trùng(lô.số, stt),
                          }"
                        >
                          <span :style="{ fontSize: '15px', fontWeight: 'normal', opacity: 0.6 }"
                            >[{{ i + 1 }}]</span
                          >
                          {{ lô.số }}×{{ lô.lần }}
                          <template v-if="lô.ra">→ ra ×{{ lô.ra }}</template>
                          <!-- có ra ngày hôm trước: nhãn vàng ở dòng dưới con số -->
                          <div
                            v-if="lô_hôm_trước.get(dòng.ngày)?.lô.has(lô.số)"
                            :style="KIỂU_CÓ_Ở_HÔM_TRƯỚC"
                          >
                            {{ lô_hôm_trước.get(dòng.ngày)?.hôm_trước }} ×{{
                              lô_hôm_trước.get(dòng.ngày)?.lô.get(lô.số)
                            }}
                          </div>
                        </span>
                      </div>
                    </div>
                    <span v-else :style="{ opacity: 0.4 }">-</span>
                  </td>
                  <template v-if="đài">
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
                  </template>
                  <template v-else>
                    <!-- hàng trên: tổng của ngày → 2 số cuối; hàng dưới: 2 số cuối tổng cột đó của kỳ trước, ngày này có ra thì tô nền.
                         Kỳ tới chưa có kết quả thì chỉ có hàng dự đoán -->
                    <td
                      :style="{ padding: '2px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                    >
                      <div>{{ dòng.kết_quả ? 'Tổng' : 'Dự đoán (chưa có kết quả)' }}</div>
                      <div v-if="dòng.kết_quả && dòng.dự_đoán" :style="KIỂU_NHÃN_DỰ_ĐOÁN">
                        từ {{ nhãn_kỳ_trước }}
                      </div>
                      <div v-if="dòng.dự_đoán">
                        <template v-if="dòng.kết_quả">
                          <span :style="{ color: '#f97316' }"
                            >{{ dòng.dự_đoán.tổng_lô_ra }} lô</span
                          >
                          /
                        </template>
                        <span
                          :style="
                            kiểu_lời_lỗ(dòng, dòng.dự_đoán.tổng_lô_ra, dòng.dự_đoán.số_dự_đoán)
                          "
                          >{{ dòng.dự_đoán.số_dự_đoán }} dự đoán</span
                        >
                      </div>
                    </td>
                    <td
                      v-for="(_, i) in TÊN_CÁC_CỘT_SỐ"
                      :key="i"
                      :style="{
                        padding: '2px 12px',
                        textAlign: 'right',
                        whiteSpace: 'nowrap',
                        verticalAlign: 'top',
                      }"
                    >
                      <!-- G5, G6.1–G6.3: hiện 4 số cuối không dấu chấm (7.563 → 7563), rê chuột xem tổng đầy đủ -->
                      <div
                        v-if="dòng.kết_quả"
                        :title="`tổng ${dòng.kết_quả.tổng[i].toLocaleString('vi-VN')}`"
                      >
                        <span :style="{ fontWeight: 'normal', opacity: 0.6 }">{{
                          CHỈ_SỐ_CỘT_BỐN_SỐ.includes(i)
                            ? bốn_số_cuối(dòng.kết_quả.tổng[i])
                            : dòng.kết_quả.tổng[i].toLocaleString('vi-VN')
                        }}</span>
                        → {{ hai_chữ_số(dòng.kết_quả.tổng[i] % 100) }}
                      </div>
                      <div v-if="dòng.dự_đoán">
                        <span :style="kiểu_số_dự_đoán(dòng.dự_đoán.các_cột[i].ra)"
                          >{{ dòng.dự_đoán.các_cột[i].số
                          }}<template v-if="dòng.dự_đoán.các_cột[i].ra">
                            → ra ×{{ dòng.dự_đoán.các_cột[i].ra }}</template
                          ></span
                        >
                      </div>
                    </td>
                    <!-- cộng các tổng của ngày → 2 số cuối; dưới là 2 số cuối của kỳ trước, ngày này có ra thì tô nền -->
                    <td
                      :style="{
                        padding: '2px 12px',
                        textAlign: 'right',
                        whiteSpace: 'nowrap',
                        verticalAlign: 'top',
                      }"
                    >
                      <div v-if="dòng.kết_quả">
                        <span :style="{ fontWeight: 'normal', opacity: 0.6 }">{{
                          dòng.kết_quả.cộng_các_tổng.toLocaleString('vi-VN')
                        }}</span>
                        → {{ dòng.kết_quả.lô_cộng_tổng }}
                      </div>
                      <div v-if="dòng.dự_đoán">
                        <span :style="KIỂU_NHÃN_DỰ_ĐOÁN">từ {{ nhãn_kỳ_trước }}:</span>
                        {{ ' '
                        }}<span :style="kiểu_số_dự_đoán(dòng.dự_đoán.cộng_tổng.ra)"
                          >{{ dòng.dự_đoán.cộng_tổng.số
                          }}<template v-if="dòng.dự_đoán.cộng_tổng.ra">
                            → ra ×{{ dòng.dự_đoán.cộng_tổng.ra }}</template
                          ></span
                        >
                      </div>
                    </td>
                  </template>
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
