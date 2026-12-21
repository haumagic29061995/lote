<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import {
  LINK_CSV_XSMN_THEO_NĂM,
  TÊN_ĐÀI_XSMN,
  ĐÀI_CHÍNH_THEO_THỨ,
  ngày_xuất_hành,
} from '@/constants/lote'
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
  | 'tổng_giải'
  | 'số_lô'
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
    nhãn: '1. Bảng tổng hợp (giống file CSV), lọc theo nạp âm, thiên can, địa chi, mai hoa, cát hung, bát quái can / chi',
    nhãn_ngắn: '1. Bảng tổng hợp',
  },
  {
    giá_trị: 'dự_đoán_số_chục',
    nhãn: '2. Dự đoán số chục từ ngày hôm qua (giải 8, 2 số cuối giải đặc biệt)',
    nhãn_ngắn: '2. Dự đoán số chục',
  },
  {
    giá_trị: 'tổng_giải',
    nhãn: '3. Tổng mỗi cột kết quả theo chiều dọc (cộng các đài trong ngày)',
    nhãn_ngắn: '3. Tổng mỗi cột',
  },
  {
    giá_trị: 'số_lô',
    nhãn: '4. Chọn số 00–99, xem số đó có bao nhiêu lô mỗi ngày (theo tuần, chủ nhật → thứ 7)',
    nhãn_ngắn: '4. Số lô theo ngày',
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
// ===== Option 1: bảng tổng hợp giống file CSV, lọc theo 7 cột =====
// Các ngày đã có kết quả của năm đang chọn (ô "năm"; "tất cả" = mọi năm đã tải), xếp theo ngày giảm dần (mới nhất ở trên)
const BỘ_LỌC_BẢNG = [
  { khóa: 'nạp_âm', nhãn: 'Nạp âm' },
  { khóa: 'thiên_can', nhãn: 'Thiên can' },
  { khóa: 'địa_chi', nhãn: 'Địa chi' },
  { khóa: 'mai_hoa', nhãn: 'Mai hoa (quẻ)' },
  { khóa: 'cát_hung', nhãn: 'Cát hung' },
  { khóa: 'bát_quái_can', nhãn: 'Bát quái theo can' },
  { khóa: 'bát_quái_chi', nhãn: 'Bát quái theo chi' },
] as const
type Khóa_Lọc = (typeof BỘ_LỌC_BẢNG)[number]['khóa']
// giá trị lọc trùng đúng nội dung ô tương ứng trong bảng / file CSV
const giá_trị_lọc = (d: Dữ_Liệu_Ngày, khóa: Khóa_Lọc) =>
  khóa === 'mai_hoa'
    ? d.mai_hoa.quẻ
    : khóa === 'cát_hung'
      ? d.mai_hoa.cát_hung
      : khóa === 'bát_quái_can' || khóa === 'bát_quái_chi'
        ? d[khóa]
        : `${d[khóa].tên} (${d[khóa].hành})`
const lọc_bảng = ref<Record<Khóa_Lọc, string>>({
  nạp_âm: '',
  thiên_can: '',
  địa_chi: '',
  mai_hoa: '',
  cát_hung: '',
  bát_quái_can: '',
  bát_quái_chi: '',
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
// Thống kê chỉ tính các ngày đã có kết quả
const dữ_liệu_bảng_có_kết_quả = computed(() => dữ_liệu_bảng.value.filter((d) => d.có_kết_quả))
// Thống kê từng quẻ mai hoa trên các ngày của năm đang chọn: số lô mai hoa đã ra / số lần dự đoán (số ngày có quẻ đó);
// quẻ có tỉ lệ từ 3/4 trở lên thì đánh dấu *
const NGƯỠNG_QUẺ_ĐẠT = 3 / 4
const thống_kê_quẻ = computed(() => {
  const theo_quẻ = new Map<string, { lần: number; lô: number }>()
  for (const d of dữ_liệu_bảng_có_kết_quả.value) {
    const mục = theo_quẻ.get(d.mai_hoa.quẻ) ?? { lần: 0, lô: 0 }
    mục.lần++
    mục.lô += d.mai_hoa.ra
    theo_quẻ.set(d.mai_hoa.quẻ, mục)
  }
  return theo_quẻ
})
const quẻ_đạt = (quẻ: string) => {
  const mục = thống_kê_quẻ.value.get(quẻ)
  return !!mục && mục.lô / mục.lần >= NGƯỠNG_QUẺ_ĐẠT
}
const chú_thích_quẻ = (quẻ: string) => {
  const mục = thống_kê_quẻ.value.get(quẻ)
  return mục ? `${mục.lô} lô / ${mục.lần} lần dự đoán` : ''
}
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
const CHỈ_SỐ_CỘT_QUẺ = CỘT_CSV.indexOf('Mai hoa (quẻ)')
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
// khớp mọi bộ lọc đang chọn, trừ bộ lọc bỏ_qua (dùng để tính lựa chọn còn hợp lệ của chính bộ lọc đó)
const thứ_lọc_bảng = ref<'' | number>('') // '' = tất cả các thứ
const bỏ_lọc_bảng = () => {
  thứ_lọc_bảng.value = ''
  BỘ_LỌC_BẢNG.forEach(({ khóa }) => (lọc_bảng.value[khóa] = ''))
}
const khớp_lọc_bảng = (d: Dữ_Liệu_Ngày, bỏ_qua?: Khóa_Lọc) =>
  (thứ_lọc_bảng.value === '' ||
    new Date(đổi_ngày_thành_số(d.ngày)).getUTCDay() === thứ_lọc_bảng.value) &&
  BỘ_LỌC_BẢNG.every(
    ({ khóa }) =>
      khóa === bỏ_qua || !lọc_bảng.value[khóa] || khớp_giá_trị_lọc(d, khóa, lọc_bảng.value[khóa]),
  )
// dòng đang bấm chọn trong bảng (ngày, '' = chưa chọn): tô nền xanh, chữ trắng
const ngày_bảng_được_chọn = ref('')
const NỀN_DÒNG_CHỌN = '#2563eb'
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
        // cát hung xếp theo thứ tự Đại cát, Cát, Hao, Hung; các bộ lọc khác xếp theo bảng chữ cái
        const thứ_tự_cát_hung = (nhãn: string) =>
          CÁC_NHÃN_CÁT_HUNG.indexOf(nhãn as (typeof CÁC_NHÃN_CÁT_HUNG)[number])
        const các_giá_trị = [...đếm].sort(([a], [b]) =>
          khóa === 'cát_hung' ? thứ_tự_cát_hung(a) - thứ_tự_cát_hung(b) : a.localeCompare(b, 'vi'),
        )
        if (!là_bát_quái(khóa)) return [khóa, các_giá_trị]
        // thêm Chẵn / Lẻ lên đầu danh sách (kèm số ngày)
        const số_ngày_chẵn_lẻ = [LỌC_CHẴN, LỌC_LẺ].map(
          (nhãn) =>
            [
              nhãn,
              dữ_liệu_bảng.value.filter(
                (d) => khớp_lọc_bảng(d, khóa) && khớp_giá_trị_lọc(d, khóa, nhãn),
              ).length,
            ] as [string, number],
        )
        return [khóa, [...số_ngày_chẵn_lẻ.filter(([, n]) => n > 0), ...các_giá_trị]]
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
  if (khóa === 'bát_quái_can') return quẻ_số(bát_quái.theo_can)
  if (khóa === 'bát_quái_chi') return quẻ_số(bát_quái.theo_chi)
  // thông_tin_ngày trả các cách theo thứ tự [nạp âm, địa chi, thiên can]
  const [nạp_âm, địa_chi, thiên_can] = thông_tin_ngày(thời_điểm).các_cách
  const cách = { nạp_âm, địa_chi, thiên_can }[khóa]
  return `${cách.tên} (${cách.hành})`
}
const sang_option_1_và_lọc = (khóa: Khóa_Lọc, thời_điểm: number) => {
  for (const { khóa: k } of BỘ_LỌC_BẢNG) lọc_bảng.value[k] = ''
  lọc_bảng.value[khóa] = giá_trị_lọc_của_ngày(thời_điểm, khóa)
  ngày_bảng_được_chọn.value = ''
  lựa_chọn.value = 'bảng_tổng_hợp'
  window.scrollTo({ top: 0 })
}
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
      const số_trúng = các_đài
        .flatMap((đài) => đài.số)
        .filter((số) => dự_đoán?.số_chục.includes(số[0]))
      // cát hung theo quẻ Mai hoa của ngày (Đại cát, Cát, Hao, Hung)
      const mai_hoa = bát_quái_ngày(thời_điểm).mai_hoa
      // cặp cát hung hôm qua → hôm nay (16 loại như option 3) để lọc
      const cặp_cát_hung = `${bát_quái_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY).mai_hoa.cát_hung} → ${mai_hoa.cát_hung}`
      // quẻ mai hoa của ngày (giống cột Mai hoa của option 1) để lọc
      const quẻ_mai_hoa = `${mai_hoa.thượng.tên}/${mai_hoa.hạ.tên} hào ${mai_hoa.hào_động}`
      return { ngày, thời_điểm, dự_đoán, các_đài, số_trúng, mai_hoa, cặp_cát_hung, quẻ_mai_hoa }
    })
})
// Lọc option 2 theo cặp cát hung hôm qua → hôm nay ('' = tất cả) và theo quẻ mai hoa của ngày ('' = tất cả)
const cặp_lọc_dự_đoán = ref('')
const quẻ_lọc_dự_đoán = ref('')
const khớp_lọc_dự_đoán = (dòng: (typeof bảng_dự_đoán.value)[number], bỏ_qua_quẻ = false) =>
  (!cặp_lọc_dự_đoán.value || dòng.cặp_cát_hung === cặp_lọc_dự_đoán.value) &&
  (bỏ_qua_quẻ || !quẻ_lọc_dự_đoán.value || dòng.quẻ_mai_hoa === quẻ_lọc_dự_đoán.value)
// các quẻ còn ngày khớp với lọc cát hung (kèm số ngày), nên chọn cặp thì danh sách quẻ tự thu hẹp
const lựa_chọn_quẻ_dự_đoán = computed(() => {
  const đếm = new Map<string, number>()
  for (const dòng of bảng_dự_đoán.value)
    if (khớp_lọc_dự_đoán(dòng, true))
      đếm.set(dòng.quẻ_mai_hoa, (đếm.get(dòng.quẻ_mai_hoa) ?? 0) + 1)
  return [...đếm].sort(([a], [b]) => a.localeCompare(b, 'vi'))
})
// quẻ đang chọn không còn ngày nào (đổi năm hoặc đổi cặp) thì về tất cả
watch(lựa_chọn_quẻ_dự_đoán, (các_quẻ) => {
  if (quẻ_lọc_dự_đoán.value && !các_quẻ.some(([quẻ]) => quẻ === quẻ_lọc_dự_đoán.value))
    quẻ_lọc_dự_đoán.value = ''
})
// đủ 16 cặp theo thứ tự nhãn, kèm số ngày của mỗi cặp trong năm đang chọn
const lựa_chọn_cặp_dự_đoán = computed(() =>
  CÁC_NHÃN_CÁT_HUNG.flatMap((a) => CÁC_NHÃN_CÁT_HUNG.map((b) => `${a} → ${b}`)).map((cặp) => ({
    cặp,
    số_ngày: bảng_dự_đoán.value.filter((dòng) => dòng.cặp_cát_hung === cặp).length,
  })),
)
const bảng_dự_đoán_đã_lọc = computed(() =>
  cặp_lọc_dự_đoán.value || quẻ_lọc_dự_đoán.value
    ? bảng_dự_đoán.value.filter((dòng) => khớp_lọc_dự_đoán(dòng))
    : bảng_dự_đoán.value,
)
// Bảng hiển thị: khi lọc 1 cặp thì thêm ngày trước đó (hôm qua) của mỗi ngày khớp, đánh dấu để tô nền khác;
// ngày trước đó cũng khớp thì hiện như ngày khớp. Không lọc thì giống bảng đầy đủ.
const NỀN_NGÀY_TRƯỚC = 'rgba(128, 128, 128, 0.18)'
const bảng_dự_đoán_hiển_thị = computed(() => {
  if (!cặp_lọc_dự_đoán.value && !quẻ_lọc_dự_đoán.value)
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
// Khi đang lọc (cát hung hoặc quẻ): đếm các số trong cột "Kết quả giải 8 / 2 số cuối giải đặc biệt" của các ngày khớp lọc
// (không tính ngày trước nền xám) theo số chục 0x … 9x
const tổng_hợp_số_chục = computed(() => {
  const đếm = Array<number>(10).fill(0)
  for (const dòng of bảng_dự_đoán_đã_lọc.value)
    for (const đài of dòng.các_đài) for (const số of đài.số) đếm[Number(số[0])]++
  const tổng = đếm.reduce((t, n) => t + n, 0)
  return { đếm, tổng, nhiều_nhất: Math.max(...đếm) }
})
// Option 3: mỗi ngày cộng theo chiều dọc từng cột của file CSV (18 cột): cột nào cộng số ở cột đó của tất cả các đài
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
// Dự đoán từ tổng cột ĐB: lấy 3 số cuối của tổng (vd 1.953.260 → 260), xem trong N ngày tiếp theo có số nào (3 chữ số trở lên)
// của đài nào có 3 số cuối trùng không. Tính trên toàn bộ dữ liệu, không phụ thuộc các ô lọc.
const SỐ_NGÀY_XEM_TIẾP = [3, 5, 7, 10, 14, 21, 30]
const số_ngày_xem_tiếp = ref(7)
const ngày_dữ_liệu_mới_nhất = computed(() =>
  Math.max(0, ...[...hàng_theo_ngày.value.keys()].map(đổi_ngày_thành_số)),
)
// các đài của 1 ngày có số dài bằng hậu tố trở lên (3 số cuối → số 3 chữ số trở lên, 4 số cuối → số 4 chữ số trở lên) trùng hậu tố
const đài_có_hậu_tố = (ngày: string, hậu_tố: string) =>
  (hàng_theo_ngày.value.get(ngày) ?? [])
    .filter((hàng) =>
      hàng[2]
        .split(/\s+/)
        .some(
          (giải) => /^\d+$/.test(giải) && giải.length >= hậu_tố.length && giải.endsWith(hậu_tố),
        ),
    )
    .map((hàng) => hàng[0])
const tìm_ra_sau = (thời_điểm: number, hậu_tố: string) => {
  for (let cách = 1; cách <= số_ngày_xem_tiếp.value; cách++) {
    const ngày = đổi_thời_điểm_thành_ngày(thời_điểm + cách * MILI_GIÂY_MỖI_NGÀY)
    const các_đài = đài_có_hậu_tố(ngày, hậu_tố)
    if (các_đài.length) return { ngày, cách, các_đài }
  }
  return undefined
}
// Các cột 4 chữ số: G5, G6.1, G6.2, G6.3 (vị trí trong TÊN_CÁC_CỘT_SỐ). Giá trị tổng hiện dạng 4 số cuối (vd 7.563 → 7563)
const CHỈ_SỐ_CỘT_BỐN_SỐ = ['G5', 'G6.1', 'G6.2', 'G6.3'].map((tên) => TÊN_CÁC_CỘT_SỐ.indexOf(tên))
const bốn_số_cuối = (tổng: number) => String(tổng % 10000).padStart(4, '0')
// Lọc theo thứ (tuần sau, +7 ngày) hoặc theo ngày (tháng sau, cùng ngày): lô ra nhiều của ngày mà kỳ sau cũng ra thì tô nền này
const NỀN_LÔ_KỲ_SAU = '#fca5a5'
const thứ_lọc_tổng = ref<'' | number>('') // '' = tất cả các thứ
const ngày_lọc_tổng = ref<'' | number>('') // '' = tất cả; còn lại = ngày trong tháng (1–31), vd 14 → 14/10, 14/11...
// Lọc 3 số cuối của tổng cột ĐB: '' = tất cả, 'lặp' = các số 000, 111, ..., 999, hoặc 1 số lặp cụ thể
const SỐ_BA_CHỮ_SỐ_LẶP = Array.from({ length: 10 }, (_, i) => String(i).repeat(3))
const ba_số_lọc_tổng = ref('')
// Lọc cột "4 số cuối → ra sau": giữ các ngày có ít nhất 1 trong 4 số (G5, G6.1–G6.3) "ra sau N ngày" (không tính đã ra cùng ngày).
// '' = tất cả, 1–7 = ra sau đúng N ngày, 'hơn_7' = ra sau hơn 7 ngày (cần khoảng xem lớn hơn 7 ngày)
const CÁC_NGÀY_RA_SAU_LỌC = [1, 2, 3, 4, 5, 6, 7]
const ra_sau_lọc_bốn_số = ref<'' | number | 'hơn_7'>('')
const khớp_ra_sau_bốn_số = (mục: { ra_cùng_ngày: string[]; ra_sau?: { cách: number } }) =>
  ra_sau_lọc_bốn_số.value !== '' &&
  mục.ra_cùng_ngày.length === 0 &&
  !!mục.ra_sau &&
  (ra_sau_lọc_bốn_số.value === 'hơn_7'
    ? mục.ra_sau.cách > 7
    : mục.ra_sau.cách === ra_sau_lọc_bốn_số.value)
// Lọc cách nhau N ngày: chỉ giữ các ngày cách ngày có dữ liệu mới nhất N, 2N, 3N... ngày; kỳ sau = +N ngày
const SỐ_NGÀY_CÁCH_LỌC = [2, 8]
const cách_ngày_lọc_tổng = ref<'' | number>('')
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
      const ba_số = String(tổng[0] % 1000).padStart(3, '0')
      const ra_sau = tìm_ra_sau(thời_điểm, ba_số)
      // chưa đủ số ngày để kết luận (dữ liệu mới nhất chưa tới hết khoảng xem)
      const chưa_đủ_ngày =
        !ra_sau &&
        ngày_dữ_liệu_mới_nhất.value < thời_điểm + số_ngày_xem_tiếp.value * MILI_GIÂY_MỖI_NGÀY
      const ra_cùng_ngày = đài_có_hậu_tố(ngày, ba_số)
      // 4 số cuối của tổng G5, G6.1, G6.2, G6.3: đã ra cùng ngày / ra sau N ngày / chưa ra (số 4 chữ số trở lên)
      const bốn_số = CHỈ_SỐ_CỘT_BỐN_SỐ.map((vị_trí) => {
        const số = bốn_số_cuối(tổng[vị_trí])
        return {
          cột: TÊN_CÁC_CỘT_SỐ[vị_trí],
          số,
          ra_cùng_ngày: đài_có_hậu_tố(ngày, số),
          ra_sau: tìm_ra_sau(thời_điểm, số),
        }
      })
      // 2 số cuối của tổng cột G8 dự đoán cho tuần sau (lọc theo thứ: cùng thứ tuần sau) và tháng sau
      // (lọc theo ngày: cùng ngày tháng sau, bỏ qua nếu tháng sau không có ngày đó); từ 1 lô 2 con trở lên thì tô đỏ
      const số_g8 = String(tổng[tổng.length - 1] % 100).padStart(2, '0')
      const các_kỳ_sau = [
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
      ].map(({ nhãn, thời_điểm: lúc }) => {
        const ngày_sau = đổi_thời_điểm_thành_ngày(lúc)
        const lô = lô_2_con_theo_ngày.value.get(ngày_sau)?.lô
        return { nhãn, ngày: ngày_sau, lần: lô ? (lô.get(số_g8) ?? 0) : undefined }
      })
      return {
        ngày,
        thời_điểm,
        các_đài,
        tổng,
        lô_nhiều,
        ba_số,
        ra_sau,
        ra_cùng_ngày,
        bốn_số,
        chưa_đủ_ngày,
        số_g8,
        các_kỳ_sau,
      }
    })
    .filter(
      (dòng) =>
        ba_số_lọc_tổng.value === '' ||
        (ba_số_lọc_tổng.value === 'lặp'
          ? SỐ_BA_CHỮ_SỐ_LẶP.includes(dòng.ba_số)
          : dòng.ba_số === ba_số_lọc_tổng.value),
    )
    .filter(
      (dòng) =>
        ra_sau_lọc_bốn_số.value === '' || dòng.bốn_số.some((mục) => khớp_ra_sau_bốn_số(mục)),
    )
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
// Tổng hợp các ngày đang hiển thị: số ngày dự đoán ra trong khoảng xem (không tính ngày chưa đủ dữ liệu), khoảng cách trung bình
const tổng_hợp_đb_ba_số = computed(() => {
  const các_ngày = bảng_tổng_giải.value.filter((dòng) => !dòng.chưa_đủ_ngày)
  const các_ngày_ra = các_ngày.filter((dòng) => dòng.ra_sau)
  return {
    số_ngày: các_ngày.length,
    ngày_ra: các_ngày_ra.length,
    cách_trung_bình: các_ngày_ra.length
      ? các_ngày_ra.reduce((t, dòng) => t + dòng.ra_sau!.cách, 0) / các_ngày_ra.length
      : 0,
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
                      xuất hành:
                      <b
                        v-for="xh in [ngày_xuất_hành(âm.ngày, âm.tháng)]"
                        :key="xh.tên"
                        :style="{ color: xh.tốt ? MÀU_KẾT_QUẢ : '#dc2626' }"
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
          <span :style="{ marginRight: '12px', whiteSpace: 'nowrap', display: 'inline-block' }">
            Thứ
            <select v-model="thứ_lọc_bảng">
              <option value="">tất cả</option>
              <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
                {{ mục.nhãn }}
              </option>
            </select>
          </span>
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
                {{ giá_trị }} ({{ số_ngày }} ngày){{
                  bộ_lọc.khóa === 'mai_hoa' && quẻ_đạt(giá_trị) ? ' *' : ''
                }}
              </option>
            </select>
          </span>
          <button
            v-if="thứ_lọc_bảng !== '' || BỘ_LỌC_BẢNG.some(({ khóa }) => lọc_bảng[khóa])"
            @click="bỏ_lọc_bảng"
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
                v-for="d in dòng_bảng"
                :key="d.ngày"
                :style="{
                  cursor: 'pointer',
                  background: d.ngày === ngày_bảng_được_chọn ? NỀN_DÒNG_CHỌN : 'transparent',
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
                  <b
                    v-if="i === CHỈ_SỐ_CỘT_QUẺ && quẻ_đạt(d.mai_hoa.quẻ)"
                    :title="chú_thích_quẻ(d.mai_hoa.quẻ)"
                    :style="{ color: d.ngày === ngày_bảng_được_chọn ? '#fecaca' : '#dc2626' }"
                    >*</b
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'dự_đoán_số_chục'">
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
          , lọc mai hoa (quẻ)
          <select v-model="quẻ_lọc_dự_đoán">
            <option value="">tất cả</option>
            <option v-for="[quẻ, số_ngày] in lựa_chọn_quẻ_dự_đoán" :key="quẻ" :value="quẻ">
              {{ quẻ }} ({{ số_ngày }} ngày){{ quẻ_đạt(quẻ) ? ' *' : '' }}
            </option>
          </select>
          <button
            v-if="cặp_lọc_dự_đoán || quẻ_lọc_dự_đoán"
            :style="{ marginLeft: '6px' }"
            @click="((cặp_lọc_dự_đoán = ''), (quẻ_lọc_dự_đoán = ''))"
          >
            bỏ lọc
          </button>
          <span v-if="cặp_lọc_dự_đoán || quẻ_lọc_dự_đoán" :style="{ marginLeft: '6px' }">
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
        <!-- đang lọc: tổng hợp số chục 0x … 9x của cột kết quả các ngày khớp lọc -->
        <div
          v-if="(cặp_lọc_dự_đoán || quẻ_lọc_dự_đoán) && tổng_hợp_số_chục.tổng"
          :style="{ marginTop: '4px' }"
        >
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
                      <b :style="{ textDecoration: đài.hiệu_ra_hôm_sau ? 'underline' : 'none' }">{{
                        đài.hiệu.giá_trị
                      }}</b>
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
                <!-- bấm vào ô để lọc theo quẻ mai hoa của dòng này, bấm lại để bỏ lọc -->
                <td
                  :title="`bấm để lọc quẻ ${dòng.quẻ_mai_hoa}`"
                  :style="{
                    padding: '4px 12px',
                    whiteSpace: 'nowrap',
                    verticalAlign: 'top',
                    cursor: 'pointer',
                  }"
                  @click="
                    quẻ_lọc_dự_đoán = quẻ_lọc_dự_đoán === dòng.quẻ_mai_hoa ? '' : dòng.quẻ_mai_hoa
                  "
                >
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
          của các tháng, cách nhau
          <select v-model="cách_ngày_lọc_tổng">
            <option value="">tất cả</option>
            <option v-for="n in SỐ_NGÀY_CÁCH_LỌC" :key="n" :value="n">{{ n }} ngày</option>
          </select>
          ({{ bảng_tổng_giải.length }} ngày)
        </div>
        <!-- tổng hợp dự đoán G8 (hiện khi lọc theo thứ hoặc theo ngày) -->
        <div
          v-if="thứ_lọc_tổng !== '' || ngày_lọc_tổng !== '' || cách_ngày_lọc_tổng !== ''"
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
        <div :style="{ marginTop: '6px' }">
          ĐB 3 số cuối, xem trong
          <select v-model="số_ngày_xem_tiếp">
            <option v-for="n in SỐ_NGÀY_XEM_TIẾP" :key="n" :value="n">{{ n }}</option>
          </select>
          ngày tiếp theo. Lọc 3 số cuối
          <select v-model="ba_số_lọc_tổng">
            <option value="">tất cả</option>
            <option value="lặp">các số 000, 111, ... 999</option>
            <option v-for="số in SỐ_BA_CHỮ_SỐ_LẶP" :key="số" :value="số">{{ số }}</option>
          </select>
          , lọc 4 số cuối ra sau
          <select v-model="ra_sau_lọc_bốn_số">
            <option value="">tất cả</option>
            <option
              v-for="n in CÁC_NGÀY_RA_SAU_LỌC"
              :key="n"
              :value="n"
              :disabled="n > số_ngày_xem_tiếp"
            >
              {{ n }} ngày
            </option>
            <option value="hơn_7" :disabled="số_ngày_xem_tiếp <= 7">hơn 7 ngày</option>
          </select>
          :
          <b>{{ tổng_hợp_đb_ba_số.ngày_ra }} / {{ tổng_hợp_đb_ba_số.số_ngày }}</b> ngày đã
          ra<template v-if="tổng_hợp_đb_ba_số.ngày_ra"
            >, trung bình sau
            {{ tổng_hợp_đb_ba_số.cách_trung_bình.toFixed(1).replace('.', ',') }} ngày</template
          >
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '19px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'Ngày',
                    'Đài',
                    ...TÊN_CÁC_CỘT_SỐ,
                    'Cộng các tổng',
                    'Lô ra nhiều',
                    'ĐB 3 số cuối → ra sau',
                    '4 số cuối → ra sau',
                    ...(thứ_lọc_tổng !== '' || ngày_lọc_tổng !== '' || cách_ngày_lọc_tổng !== ''
                      ? ['G8 2 số cuối → kỳ sau']
                      : []),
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
                  <td />
                  <td
                    v-if="thứ_lọc_tổng !== '' || ngày_lọc_tổng !== '' || cách_ngày_lọc_tổng !== ''"
                  />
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
                  <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }">
                    <!-- 3 trường hợp: đã ra cùng ngày / ra sau N ngày / chưa ra -->
                    <b>{{ dòng.ba_số }}</b>
                    <template v-if="dòng.ra_cùng_ngày.length">
                      <span :style="{ color: '#f97316' }"> đã ra cùng ngày</span>
                      ({{ dòng.ra_cùng_ngày.map(tên_đài).join(', ') }})
                    </template>
                    <template v-else-if="dòng.ra_sau">
                      <span :style="{ color: MÀU_KẾT_QUẢ }">
                        ra sau {{ dòng.ra_sau.cách }} ngày</span
                      >
                      ({{ dòng.ra_sau.ngày }}, {{ dòng.ra_sau.các_đài.map(tên_đài).join(', ') }})
                    </template>
                    <span v-else :style="{ opacity: 0.5 }"> chưa ra</span>
                  </td>
                  <!-- 4 số cuối của tổng G5, G6.1, G6.2, G6.3: mỗi số 1 dòng, 3 trường hợp như cột bên cạnh -->
                  <td :style="{ padding: '2px 12px', whiteSpace: 'nowrap', fontWeight: 'normal' }">
                    <div v-for="mục in dòng.bốn_số" :key="mục.cột">
                      <span :style="{ opacity: 0.6 }">{{ mục.cột }}</span> <b>{{ mục.số }}</b>
                      <template v-if="mục.ra_cùng_ngày.length">
                        <span :style="{ color: '#f97316' }"> đã ra cùng ngày</span>
                        ({{ mục.ra_cùng_ngày.map(tên_đài).join(', ') }})
                      </template>
                      <template v-else-if="mục.ra_sau">
                        <span
                          :style="{
                            color: MÀU_KẾT_QUẢ,
                            ...(khớp_ra_sau_bốn_số(mục)
                              ? { background: NỀN_SỐ_KHỚP, color: '#111827', borderRadius: '3px' }
                              : {}),
                          }"
                        >
                          ra sau {{ mục.ra_sau.cách }} ngày</span
                        >
                        ({{ mục.ra_sau.ngày }}, {{ mục.ra_sau.các_đài.map(tên_đài).join(', ') }})
                      </template>
                      <span v-else :style="{ opacity: 0.5 }"> chưa ra</span>
                    </div>
                  </td>
                  <!-- khi lọc theo thứ (tuần sau) hoặc theo ngày (tháng sau): 2 số cuối tổng G8, đỏ nếu kỳ sau ra từ 1 lô -->
                  <td
                    v-if="thứ_lọc_tổng !== '' || ngày_lọc_tổng !== '' || cách_ngày_lọc_tổng !== ''"
                    :style="{ padding: '2px 12px', whiteSpace: 'nowrap' }"
                  >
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
