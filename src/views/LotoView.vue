<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { LINK_CSV_XSMN_THEO_NĂM } from '@/constants/lote'
import { tách_csv } from '@/composables/loto'

// Dữ liệu CSV: Tỉnh | Ngày (DD/MM/YYYY) | Kết quả (18 số cách nhau bằng dấu cách)
const tất_cả_hàng = ref<string[][]>([]) // dữ liệu của mọi năm gộp lại
const năm_lọc = ref('') // '' = tất cả các năm
// "Ngày năm trước" (option 0) = lùi 364 ngày (52 tuần) nên cùng thứ trong tuần (lệch 1–2 ngày so với cùng ngày/tháng)
// Chọn 1 năm: chỉ hiện số của 1 năm trước (364 ngày). Chọn 2 năm: hiện cả 1 năm trước và 2 năm trước (728 ngày)
const số_năm_lùi = ref<1 | 2>(1)
const lấy_ngày_năm_trước = (ngày: string, số_năm = 1) =>
  đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(ngày) - 364 * số_năm * MILI_GIÂY_MỖI_NGÀY)
const đang_tải = ref(true)
const lỗi = ref('')

type Lựa_Chọn = 'cần_mua' | 'lọc_nhiều_số' | 'tra_lô' | 'dữ_liệu_gốc'
const lựa_chọn = ref<Lựa_Chọn>('cần_mua')
// nhãn đầy đủ cho ô chọn ở đầu trang, nhãn ngắn cho hộp nhỏ cố định khi cuộn xuống
const CÁC_LỰA_CHỌN: { giá_trị: Lựa_Chọn; nhãn: string; nhãn_ngắn: string }[] = [
  {
    giá_trị: 'cần_mua',
    nhãn: '0. Số cần mua: giải 8, giải 7, giải đặc biệt (hôm nay, ngày mai, ngày mốt)',
    nhãn_ngắn: '0. Số cần mua',
  },
  {
    giá_trị: 'lọc_nhiều_số',
    nhãn: '1. Lọc nhiều số (ngày có 1 trong các số)',
    nhãn_ngắn: '1. Lọc nhiều số',
  },
  {
    giá_trị: 'tra_lô',
    nhãn: '2. Tra lô theo ngày (2 số cuối nào đã ra, nào chưa ra)',
    nhãn_ngắn: '2. Tra lô',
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
// Lựa chọn 0 (mặc định): các số cần mua cho hôm nay, ngày mai và ngày mốt = đủ các giải của từng đài vào cùng ngày
// năm trước (lùi 364 ngày, cùng thứ); giải đặc biệt đủ 6 số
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
// 1 dòng đài trong 1 ngày: số 1 năm trước, số 2 năm trước (chỉ khi chọn 2 năm) và kết quả thật (nếu đã quay)
type Dòng_Đài = {
  đài: string
  năm_trước?: Số_Cần_Mua_Đài
  năm_trước_2?: Số_Cần_Mua_Đài
  kết_quả?: Số_Cần_Mua_Đài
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
      const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
      const ngày_2_năm_trước = số_năm_lùi.value === 2 ? lấy_ngày_năm_trước(ngày, 2) : ''
      const các_đài = tất_cả_hàng.value
        .filter((hàng) => hàng[1] === ngày_năm_trước)
        .map(tách_giải_của_hàng)
      const các_đài_2_năm = ngày_2_năm_trước
        ? tất_cả_hàng.value.filter((hàng) => hàng[1] === ngày_2_năm_trước).map(tách_giải_của_hàng)
        : []
      // kết quả thật của ngày đó (nếu đã có) theo đài, để hiện ngay dưới số năm trước cùng đài, cùng giải
      const kết_quả_theo_đài = new Map(
        tất_cả_hàng.value
          .filter((hàng) => hàng[1] === ngày)
          .map((hàng) => [hàng[0], tách_giải_của_hàng(hàng)] as const),
      )
      // mỗi dòng 1 đài: các đài năm trước, thêm đài chỉ có kết quả ngày đó (năm trước không quay)
      const tên_các_đài = [
        ...new Set([
          ...các_đài.map((đài) => đài.đài),
          ...các_đài_2_năm.map((đài) => đài.đài),
          ...kết_quả_theo_đài.keys(),
        ]),
      ]
      const các_dòng_đài: Dòng_Đài[] = tên_các_đài.map((tên) => ({
        đài: tên,
        năm_trước: các_đài.find((đài) => đài.đài === tên),
        năm_trước_2: các_đài_2_năm.find((đài) => đài.đài === tên),
        kết_quả: kết_quả_theo_đài.get(tên),
      }))
      const duy_nhất = (lấy: (đài: Số_Cần_Mua_Đài) => string | string[]) =>
        [...new Set(các_đài.flatMap((đài) => lấy(đài)).filter((số) => số !== ''))].sort()
      return {
        nhãn,
        cộng,
        ngày,
        thời_điểm,
        ngày_năm_trước,
        ngày_2_năm_trước,
        các_đài,
        các_dòng_đài,
        mua: {
          giải_8: duy_nhất((đài) => đài.giải_8),
          giải_7: duy_nhất((đài) => đài.giải_7),
          giải_6: duy_nhất((đài) => đài.giải_6),
          giải_5: duy_nhất((đài) => đài.giải_5),
          giải_4: duy_nhất((đài) => đài.giải_4),
          giải_3: duy_nhất((đài) => đài.giải_3),
          giải_2: duy_nhất((đài) => đài.giải_2),
          giải_1: duy_nhất((đài) => đài.giải_1),
          đặc_biệt: duy_nhất((đài) => đài.đặc_biệt),
        },
      }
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
// 9 ô giải của 1 dòng đài: số năm trước và (nếu ngày đó đã có kết quả) kết quả thật cùng đài, cùng giải
const các_ô_của_dòng = (dòng: Dòng_Đài) => {
  const năm_trước = dòng.năm_trước ? các_ô_giải_của_đài(dòng.năm_trước) : []
  const năm_trước_2 = dòng.năm_trước_2 ? các_ô_giải_của_đài(dòng.năm_trước_2) : []
  const kết_quả = dòng.kết_quả ? các_ô_giải_của_đài(dòng.kết_quả) : undefined
  return Array.from({ length: 9 }, (_, i) => ({
    năm_trước: năm_trước[i] ?? [],
    năm_trước_2: năm_trước_2[i] ?? [],
    kết_quả: kết_quả?.[i],
  }))
}
// Lọc theo số cuối và giải: chỉ giữ các dòng đài có số (ở giải đang chọn, trong số năm trước và/hoặc kết quả) có
// đuôi trùng số cuối đã nhập; ngày không còn dòng nào thì ẩn. Số khớp được tô nền. Ô số cuối trống = không lọc.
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
const lọc_trong = ref<'cả_hai' | 'năm_trước' | 'kết_quả'>('cả_hai')
const NỀN_SỐ_KHỚP = '#fde68a'
const số_cuối_đã_nhập = computed(() => số_cuối_lọc.value.replace(/\D/g, ''))
const số_khớp = (số: string, i: number) =>
  số_cuối_đã_nhập.value !== '' &&
  (giải_lọc.value === '' || giải_lọc.value === i) &&
  số.endsWith(số_cuối_đã_nhập.value)
const dòng_khớp = (dòng: Dòng_Đài) =>
  các_ô_của_dòng(dòng).some(
    (ô, i) =>
      (lọc_trong.value !== 'kết_quả' &&
        [...ô.năm_trước, ...ô.năm_trước_2].some((số) => số_khớp(số, i))) ||
      (lọc_trong.value !== 'năm_trước' && (ô.kết_quả ?? []).some((số) => số_khớp(số, i))),
  )
const số_cần_mua_đã_lọc = computed(() =>
  số_cuối_đã_nhập.value === ''
    ? số_cần_mua.value
    : số_cần_mua.value
        .map((ngày) => ({ ...ngày, các_dòng_đài: ngày.các_dòng_đài.filter(dòng_khớp) }))
        .filter((ngày) => ngày.các_dòng_đài.length > 0),
)
const kiểu_số = (số: string, i: number, nguồn: 'năm_trước' | 'kết_quả') =>
  lọc_trong.value !== (nguồn === 'năm_trước' ? 'kết_quả' : 'năm_trước') && số_khớp(số, i)
    ? { background: NỀN_SỐ_KHỚP, color: '#111827', padding: '0 3px', borderRadius: '3px' }
    : {}
// Ngày đã có kết quả: dưới số năm trước hiện kết quả thật của cùng đài, cùng giải (màu này)
const MÀU_KẾT_QUẢ = '#16a34a'
// Số của 2 năm trước (khi chọn xem cả 2 năm) hiện dưới số 1 năm trước (màu này)
const MÀU_2_NĂM_TRƯỚC = '#2563eb'

// Lựa chọn 1: nhập từng số rồi Enter để thêm vào danh sách (lưu localStorage, mở lại trang vẫn còn, bấm × để xóa); giữ
// các ngày mà ít nhất 1 số của 1 đài nào đó (ở giải đang chọn) có đuôi trùng 1 trong các số đã lưu (điều kiện OR);
// số khớp được tô màu theo số đã lưu
const KHÓA_LƯU_SỐ_LỌC = 'loto_các_số_lọc'
const đọc_số_lọc_đã_lưu = (): string[] => {
  try {
    const giá_trị: unknown = JSON.parse(localStorage.getItem(KHÓA_LƯU_SỐ_LỌC) ?? '[]')
    return Array.isArray(giá_trị) ? giá_trị.filter((số) => typeof số === 'string') : []
  } catch {
    return []
  }
}
const các_số_lọc = ref<string[]>(đọc_số_lọc_đã_lưu())
watch(các_số_lọc, (danh_sách) => localStorage.setItem(KHÓA_LƯU_SỐ_LỌC, JSON.stringify(danh_sách)), {
  deep: true,
})
const ô_nhập_số_lọc = ref('')
// Enter: thêm số đang nhập (dán nhiều số cách nhau bằng dấu cách / dấu phẩy cũng được), bỏ số đã có
const thêm_số_lọc = () => {
  for (const số of ô_nhập_số_lọc.value.split(/\D+/).filter((số) => số !== ''))
    if (!các_số_lọc.value.includes(số)) các_số_lọc.value.push(số)
  ô_nhập_số_lọc.value = ''
}
const xóa_số_lọc = (k: number) => các_số_lọc.value.splice(k, 1)
const giải_lọc_nhiều_số = ref<'' | number>('') // '' = mọi giải, còn lại = vị trí trong TÊN_CÁC_GIẢI
const thứ_lọc_nhiều_số = ref<'' | number>('')
// mỗi số đã nhập 1 màu nền (nhạt, chữ đậm màu tối để đọc rõ), quá số màu thì lặp lại
const CÁC_NỀN_SỐ_LỌC = ['#fde68a', '#a5f3fc', '#fbcfe8', '#bbf7d0', '#ddd6fe', '#fed7aa', '#e5e7eb']
// vị trí số đã nhập mà số này khớp (đuôi trùng), -1 = không khớp; số nhập dài hơn được ưu tiên (03 và 103 → 103)
const vị_trí_số_lọc_khớp = (số: string, i: number) => {
  if (giải_lọc_nhiều_số.value !== '' && giải_lọc_nhiều_số.value !== i) return -1
  let tốt_nhất = -1
  các_số_lọc.value.forEach((số_lọc, k) => {
    if (số.endsWith(số_lọc) && (tốt_nhất < 0 || số_lọc.length > các_số_lọc.value[tốt_nhất].length))
      tốt_nhất = k
  })
  return tốt_nhất
}
const kiểu_số_lọc = (số: string, i: number) => {
  const k = vị_trí_số_lọc_khớp(số, i)
  return k < 0
    ? {}
    : {
        background: CÁC_NỀN_SỐ_LỌC[k % CÁC_NỀN_SỐ_LỌC.length],
        color: '#111827',
        padding: '0 3px',
        borderRadius: '3px',
      }
}
const ngày_lọc_nhiều_số = computed(() => {
  if (các_số_lọc.value.length === 0) return []
  const theo_ngày = new Map<string, Số_Cần_Mua_Đài[]>()
  for (const hàng of tất_cả_hàng.value) {
    if (năm_lọc.value && lấy_năm(hàng) !== năm_lọc.value) continue
    if (
      thứ_lọc_nhiều_số.value !== '' &&
      new Date(đổi_ngày_thành_số(hàng[1])).getUTCDay() !== thứ_lọc_nhiều_số.value
    )
      continue
    const danh_sách = theo_ngày.get(hàng[1]) ?? []
    danh_sách.push(tách_giải_của_hàng(hàng))
    theo_ngày.set(hàng[1], danh_sách)
  }
  return [...theo_ngày.entries()]
    .map(([ngày, các_đài]) => {
      // các số đã nhập có khớp trong ngày này (để hiện tóm tắt), theo thứ tự đã nhập
      const khớp = new Set<number>()
      for (const đài of các_đài)
        các_ô_giải_của_đài(đài).forEach((các_số, i) =>
          các_số.forEach((số) => {
            const k = vị_trí_số_lọc_khớp(số, i)
            if (k >= 0) khớp.add(k)
          }),
        )
      return {
        ngày,
        thời_điểm: đổi_ngày_thành_số(ngày),
        các_đài,
        khớp: [...khớp].sort((a, b) => a - b),
      }
    })
    .filter((dòng) => dòng.khớp.length > 0)
    .sort((a, b) => b.thời_điểm - a.thời_điểm)
})
// số ngày khớp của từng số đã nhập
const số_ngày_khớp_theo_số = computed(() =>
  các_số_lọc.value.map(
    (_, k) => ngày_lọc_nhiều_số.value.filter((dòng) => dòng.khớp.includes(k)).length,
  ),
)

// Lựa chọn 2: chọn 1 hoặc nhiều ngày (lưu localStorage), lấy 2 số cuối của mọi giải ở mọi đài trong các ngày đó (lô).
// Điều kiện OR: lô đã ra = có ra ở ít nhất 1 ngày đã chọn; chưa ra = không ra ở ngày nào. Dùng dữ liệu của mọi năm.
const KHÓA_LƯU_NGÀY_TRA_LÔ = 'loto_các_ngày_tra_lô'
const đọc_ngày_tra_lô_đã_lưu = (): string[] => {
  try {
    const giá_trị: unknown = JSON.parse(localStorage.getItem(KHÓA_LƯU_NGÀY_TRA_LÔ) ?? '[]')
    return Array.isArray(giá_trị)
      ? giá_trị.filter((ngày) => typeof ngày === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ngày))
      : []
  } catch {
    return []
  }
}
const các_ngày_tra_lô = ref<string[]>(đọc_ngày_tra_lô_đã_lưu()) // dạng YYYY-MM-DD (giá trị của ô chọn ngày)
watch(
  các_ngày_tra_lô,
  (danh_sách) => localStorage.setItem(KHÓA_LƯU_NGÀY_TRA_LÔ, JSON.stringify(danh_sách)),
  { deep: true },
)
const ô_chọn_ngày = ref('')
const đổi_iso_thành_số = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
const thêm_ngày_tra_lô = () => {
  if (ô_chọn_ngày.value && !các_ngày_tra_lô.value.includes(ô_chọn_ngày.value)) {
    các_ngày_tra_lô.value.push(ô_chọn_ngày.value)
    các_ngày_tra_lô.value.sort().reverse() // ngày mới nhất ở đầu
  }
  ô_chọn_ngày.value = ''
}
const xóa_ngày_tra_lô = (k: number) => các_ngày_tra_lô.value.splice(k, 1)
const kết_quả_tra_lô = computed(() => {
  const đếm = new Map<string, number>() // lô -> số lần ra trong các ngày đã chọn
  const theo_ngày = các_ngày_tra_lô.value.map((iso) => {
    const thời_điểm = đổi_iso_thành_số(iso)
    const các_hàng_của_ngày = tất_cả_hàng.value.filter(
      (hàng) => đổi_ngày_thành_số(hàng[1]) === thời_điểm,
    )
    const ra = new Set<string>()
    for (const hàng of các_hàng_của_ngày)
      for (const giải of hàng[2].split(/\s+/))
        if (/^\d{2,}$/.test(giải)) {
          const lô = giải.slice(-2)
          ra.add(lô)
          đếm.set(lô, (đếm.get(lô) ?? 0) + 1)
        }
    return {
      iso,
      thời_điểm,
      ngày: đổi_thời_điểm_thành_ngày(thời_điểm),
      số_đài: các_hàng_của_ngày.length,
      số_lô_ra: ra.size,
    }
  })
  const tất_cả_lô = Array.from({ length: 100 }, (_, n) => hai_chữ_số(n))
  return {
    theo_ngày,
    đã_ra: tất_cả_lô.filter((lô) => đếm.has(lô)).map((lô) => ({ lô, lần: đếm.get(lô) ?? 0 })),
    chưa_ra: tất_cả_lô.filter((lô) => !đếm.has(lô)),
  }
})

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
    tất_cả_hàng.value = các_phần.flat()
    // mặc định năm hiện tại; nếu chưa có dữ liệu năm này thì lấy năm mới nhất có dữ liệu
    const năm_hiện_tại = String(new Date().getFullYear())
    năm_lọc.value = các_năm.value.includes(năm_hiện_tại) ? năm_hiện_tại : (các_năm.value[0] ?? '')
  } catch (e) {
    lỗi.value = `không tải được: ${(e as Error).message}`
  } finally {
    đang_tải.value = false
  }
})
</script>

<template>
  <div :style="{ padding: '12px', fontSize: '17px' }">
    <h3>Loto</h3>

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
          fontSize: '15px',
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
          , lấy số từ
          <select v-model="số_năm_lùi">
            <option :value="1">1 năm trước</option>
            <option :value="2">1 năm + 2 năm trước</option>
          </select>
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
          , trong
          <select v-model="lọc_trong">
            <option value="cả_hai">số năm trước + kết quả</option>
            <option value="năm_trước">số năm trước</option>
            <option value="kết_quả">kết quả</option>
          </select>
          <button v-if="số_cuối_lọc" :style="{ marginLeft: '6px' }" @click="số_cuối_lọc = ''">
            bỏ lọc
          </button>
          <template v-if="số_cuối_đã_nhập">
            ({{ số_cần_mua_đã_lọc.length }} ngày,
            {{ số_cần_mua_đã_lọc.reduce((t, ngày) => t + ngày.các_dòng_đài.length, 0) }} dòng đài)
          </template>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '18px' }">
            <thead>
              <tr>
                <th
                  v-for="tên in ['Ngày', 'Số lấy từ (năm trước)', 'Đài', ...TÊN_CÁC_GIẢI]"
                  :key="tên"
                  :style="{ textAlign: 'left', padding: '2px 12px', whiteSpace: 'nowrap' }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <!-- mỗi ngày chia theo đài: mỗi đài 1 dòng, cột Ngày và Số lấy từ gộp chung; mỗi ô giải hiện số năm
                   trước, ngày đã có kết quả thì ngay dưới là kết quả thật của cùng đài, cùng giải -->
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
                    <template v-if="ngày.nhãn"
                      ><b>{{ ngày.nhãn }}</b
                      ><br /></template
                    >{{ ngày.ngày }} ({{ tên_thứ(ngày.thời_điểm) }})
                    <div v-if="ngày.các_dòng_đài.some((dòng) => dòng.kết_quả)">
                      <span :style="{ color: MÀU_KẾT_QUẢ }">kết quả</span> dưới số năm trước
                    </div>
                  </td>
                  <td
                    v-if="vị_trí_đài === 0"
                    :rowspan="Math.max(1, ngày.các_dòng_đài.length)"
                    :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                  >
                    {{ ngày.ngày_năm_trước }}
                    ({{ tên_thứ(đổi_ngày_thành_số(ngày.ngày_năm_trước)) }})
                    <div v-if="ngày.ngày_2_năm_trước" :style="{ color: MÀU_2_NĂM_TRƯỚC }">
                      {{ ngày.ngày_2_năm_trước }}
                      ({{ tên_thứ(đổi_ngày_thành_số(ngày.ngày_2_năm_trước)) }})
                    </div>
                  </td>
                  <td
                    v-if="!đài"
                    colspan="10"
                    :style="{ padding: '4px 12px', verticalAlign: 'top' }"
                  >
                    Chưa có dữ liệu ngày {{ ngày.ngày_năm_trước }}
                    <template v-if="ngày.ngày_2_năm_trước">và {{ ngày.ngày_2_năm_trước }}</template>
                  </td>
                  <template v-else>
                    <td
                      :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                    >
                      {{ đài.đài }}
                    </td>
                    <td
                      v-for="(ô, i) in các_ô_của_dòng(đài)"
                      :key="i"
                      :style="{ padding: '4px 12px', fontWeight: 'bold', verticalAlign: 'top' }"
                    >
                      <!-- mỗi số 1 dòng để bảng không quá rộng -->
                      <div v-for="(số, j) in ô.năm_trước" :key="j">
                        <span :style="kiểu_số(số, i, 'năm_trước')">{{ số }}</span>
                      </div>
                      <template v-if="ô.năm_trước.length === 0 && ô.năm_trước_2.length === 0"
                        >—</template
                      >
                      <div
                        v-if="ô.năm_trước_2.length"
                        :style="{ color: MÀU_2_NĂM_TRƯỚC, marginTop: ô.năm_trước.length ? '2px' : '0' }"
                      >
                        <div v-for="(số, j) in ô.năm_trước_2" :key="j">
                          <span :style="kiểu_số(số, i, 'năm_trước')">{{ số }}</span>
                        </div>
                      </div>
                      <div v-if="ô.kết_quả" :style="{ color: MÀU_KẾT_QUẢ, marginTop: '2px' }">
                        <div v-for="(số, j) in ô.kết_quả" :key="j">
                          <span :style="kiểu_số(số, i, 'kết_quả')">{{ số }}</span>
                        </div>
                      </div>
                    </td>
                  </template>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'lọc_nhiều_số'">
        <div :style="{ marginTop: '6px' }">
          thêm số
          <input
            v-model="ô_nhập_số_lọc"
            inputmode="numeric"
            placeholder="nhập số rồi Enter"
            :style="{ width: '150px' }"
            @keydown.enter="thêm_số_lọc"
          />
          , giải
          <select v-model="giải_lọc_nhiều_số">
            <option value="">tất cả</option>
            <option v-for="(tên, i) in TÊN_CÁC_GIẢI" :key="i" :value="i">{{ tên }}</option>
          </select>
          , lọc thứ
          <select v-model="thứ_lọc_nhiều_số">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          {{ năm_lọc ? `(năm ${năm_lọc})` : '(tất cả các năm)' }}
        </div>
        <!-- các số đã lưu (localStorage), mỗi số đúng màu tô trong bảng, bấm × để xóa -->
        <div v-if="các_số_lọc.length" :style="{ marginTop: '6px' }">
          đã lưu:
          <span
            v-for="(số_lọc, k) in các_số_lọc"
            :key="số_lọc"
            :style="{
              display: 'inline-block',
              margin: '2px 6px 2px 0',
              background: CÁC_NỀN_SỐ_LỌC[k % CÁC_NỀN_SỐ_LỌC.length],
              color: '#111827',
              padding: '0 2px 0 6px',
              borderRadius: '4px',
              fontWeight: 'bold',
            }"
          >
            {{ số_lọc }}
            <button
              :title="`xóa ${số_lọc}`"
              :style="{
                border: 'none',
                background: 'transparent',
                color: '#111827',
                cursor: 'pointer',
                fontWeight: 'bold',
                padding: '0 4px',
              }"
              @click="xóa_số_lọc(k)"
            >
              ×
            </button>
          </span>
          <button :style="{ marginLeft: '4px' }" @click="các_số_lọc = []">xóa hết</button>
        </div>
        <div v-if="các_số_lọc.length === 0" :style="{ marginTop: '8px' }">
          Nhập các số cần tìm (so theo số cuối: 03 khớp 103, 25603...)
        </div>
        <template v-else>
          <!-- tóm tắt: mỗi số đã nhập (màu của nó) xuất hiện trong bao nhiêu ngày -->
          <div :style="{ marginTop: '6px' }">
            {{ ngày_lọc_nhiều_số.length }} ngày có ít nhất 1 số:
            <span
              v-for="(số_lọc, k) in các_số_lọc"
              :key="số_lọc"
              :style="{ marginRight: '10px', whiteSpace: 'nowrap' }"
            >
              <b
                :style="{
                  background: CÁC_NỀN_SỐ_LỌC[k % CÁC_NỀN_SỐ_LỌC.length],
                  color: '#111827',
                  padding: '0 3px',
                  borderRadius: '3px',
                }"
                >{{ số_lọc }}</b
              >
              {{ số_ngày_khớp_theo_số[k] }} ngày
            </span>
          </div>
          <div :style="{ overflowX: 'auto', marginTop: '8px' }">
            <table
              :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '18px' }"
            >
              <thead>
                <tr>
                  <th
                    v-for="tên in ['Ngày', 'Số khớp', 'Đài', ...TÊN_CÁC_GIẢI]"
                    :key="tên"
                    :style="{ textAlign: 'left', padding: '2px 12px', whiteSpace: 'nowrap' }"
                  >
                    {{ tên }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <template v-for="ngày in ngày_lọc_nhiều_số" :key="ngày.ngày">
                  <tr
                    v-for="(đài, vị_trí_đài) in ngày.các_đài"
                    :key="đài.đài"
                    :style="{
                      borderTop:
                        vị_trí_đài === 0
                          ? '1px solid currentColor'
                          : '1px dashed rgba(128, 128, 128, 0.5)',
                    }"
                  >
                    <td
                      v-if="vị_trí_đài === 0"
                      :rowspan="ngày.các_đài.length"
                      :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                    >
                      {{ ngày.ngày }}<br />({{ tên_thứ(ngày.thời_điểm) }})
                    </td>
                    <td
                      v-if="vị_trí_đài === 0"
                      :rowspan="ngày.các_đài.length"
                      :style="{ padding: '4px 12px', verticalAlign: 'top', fontWeight: 'bold' }"
                    >
                      <div v-for="k in ngày.khớp" :key="k">
                        <span
                          :style="{
                            background: CÁC_NỀN_SỐ_LỌC[k % CÁC_NỀN_SỐ_LỌC.length],
                            color: '#111827',
                            padding: '0 3px',
                            borderRadius: '3px',
                          }"
                          >{{ các_số_lọc[k] }}</span
                        >
                      </div>
                    </td>
                    <td
                      :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                    >
                      {{ đài.đài }}
                    </td>
                    <td
                      v-for="(các_số, i) in các_ô_giải_của_đài(đài)"
                      :key="i"
                      :style="{ padding: '4px 12px', fontWeight: 'bold', verticalAlign: 'top' }"
                    >
                      <div v-for="(số, j) in các_số" :key="j">
                        <span :style="kiểu_số_lọc(số, i)">{{ số }}</span>
                      </div>
                      <template v-if="các_số.length === 0">—</template>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </template>
      </template>

      <template v-else-if="lựa_chọn === 'tra_lô'">
        <div :style="{ marginTop: '6px' }">
          chọn ngày
          <input v-model="ô_chọn_ngày" type="date" @keydown.enter="thêm_ngày_tra_lô" />
          <button :style="{ marginLeft: '6px' }" :disabled="!ô_chọn_ngày" @click="thêm_ngày_tra_lô">
            thêm
          </button>
          (chọn được nhiều ngày, tính theo điều kiện OR, dùng dữ liệu của mọi năm)
        </div>
        <!-- các ngày đã lưu (localStorage), bấm × để xóa -->
        <div v-if="các_ngày_tra_lô.length" :style="{ marginTop: '6px' }">
          đã lưu:
          <span
            v-for="(kq, k) in kết_quả_tra_lô.theo_ngày"
            :key="kq.iso"
            :style="{
              display: 'inline-block',
              margin: '2px 6px 2px 0',
              background: kq.số_đài ? '#e5e7eb' : '#fecaca',
              color: '#111827',
              padding: '0 2px 0 6px',
              borderRadius: '4px',
              fontWeight: 'bold',
            }"
          >
            {{ kq.ngày }} ({{ tên_thứ(kq.thời_điểm) }})
            <span v-if="kq.số_đài" :style="{ fontWeight: 'normal' }">
              · {{ kq.số_đài }} đài, {{ kq.số_lô_ra }} lô
            </span>
            <span v-else :style="{ fontWeight: 'normal' }">· chưa có dữ liệu</span>
            <button
              :title="`xóa ${kq.ngày}`"
              :style="{
                border: 'none',
                background: 'transparent',
                color: '#111827',
                cursor: 'pointer',
                fontWeight: 'bold',
                padding: '0 4px',
              }"
              @click="xóa_ngày_tra_lô(k)"
            >
              ×
            </button>
          </span>
          <button :style="{ marginLeft: '4px' }" @click="các_ngày_tra_lô = []">xóa hết</button>
        </div>
        <div v-if="các_ngày_tra_lô.length === 0" :style="{ marginTop: '8px' }">
          Chọn ngày cần tra để xem 2 số cuối (lô) nào đã ra, nào chưa ra
        </div>
        <template v-else>
          <div :style="{ marginTop: '10px' }">
            <b :style="{ color: MÀU_KẾT_QUẢ }">Đã ra ({{ kết_quả_tra_lô.đã_ra.length }}/100)</b>
            <span :style="{ opacity: 0.7 }"> (số nhỏ = số lần ra)</span>
          </div>
          <div :style="{ fontFamily: 'monospace', fontSize: '20px', fontWeight: 'bold' }">
            <span
              v-for="mục in kết_quả_tra_lô.đã_ra"
              :key="mục.lô"
              :style="{ display: 'inline-block', margin: '3px 10px 3px 0', color: MÀU_KẾT_QUẢ }"
            >
              {{ mục.lô }}<sub :style="{ fontSize: '12px', opacity: 0.8 }">{{ mục.lần }}</sub>
            </span>
            <template v-if="kết_quả_tra_lô.đã_ra.length === 0">—</template>
          </div>
          <div :style="{ marginTop: '10px' }">
            <b :style="{ color: '#dc2626' }">Chưa ra ({{ kết_quả_tra_lô.chưa_ra.length }}/100)</b>
          </div>
          <div :style="{ fontFamily: 'monospace', fontSize: '20px', fontWeight: 'bold' }">
            <span
              v-for="lô in kết_quả_tra_lô.chưa_ra"
              :key="lô"
              :style="{ display: 'inline-block', margin: '3px 10px 3px 0', color: '#dc2626' }"
            >
              {{ lô }}
            </span>
            <template v-if="kết_quả_tra_lô.chưa_ra.length === 0">—</template>
          </div>
        </template>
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
            fontSize: '17px',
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
              <td :style="{ padding: '2px 12px 2px 0' }">{{ hàng[0] }}</td>
              <td :style="{ padding: '2px 12px' }">{{ hàng[1] }}</td>
              <td :style="{ padding: '2px 0 2px 12px' }">{{ hàng[2] }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </template>
  </div>
</template>
