<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

import { LINK_CSV_XSMN_THEO_NĂM } from '@/constants/lote'
import { tách_csv } from '@/composables/loto'
import { bát_quái_ngày, can_của_số, ngày_âm_lịch, thông_tin_ngày } from '@/composables/canchi'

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

type Lựa_Chọn = 'cần_mua' | 'dữ_liệu_gốc'
const lựa_chọn = ref<Lựa_Chọn>('cần_mua')
// nhãn đầy đủ cho ô chọn ở đầu trang, nhãn ngắn cho hộp nhỏ cố định khi cuộn xuống
const CÁC_LỰA_CHỌN: { giá_trị: Lựa_Chọn; nhãn: string; nhãn_ngắn: string }[] = [
  {
    giá_trị: 'cần_mua',
    nhãn: '0. Số cần mua: giải 8, giải 7, giải đặc biệt (hôm nay, ngày mai, ngày mốt)',
    nhãn_ngắn: '0. Số cần mua',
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
const kiểu_số = (số: string, i: number, nguồn: 'năm_trước' | 'kết_quả') =>
  lọc_trong.value !== (nguồn === 'năm_trước' ? 'kết_quả' : 'năm_trước') && số_khớp(số, i)
    ? { background: NỀN_SỐ_KHỚP, color: '#111827', padding: '0 3px', borderRadius: '3px' }
    : {}
// Ngày đã có kết quả: dưới số năm trước hiện kết quả thật của cùng đài, cùng giải (màu này)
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
// Chỉ xét các giải đang mua (giải 8, giải 7, giải đặc biệt = vị trí 0, 1, 8 trong TÊN_CÁC_GIẢI) khi quyết định mua; nếu xét mọi
// giải thì mỗi ngày có hàng chục lô 2 con nên gần như ngày nào cũng có số trùng và luôn "MUA"
const CÁC_GIẢI_QUYẾT_ĐỊNH = [0, 1, 8]
// Quyết định mua theo ngày dựa trên số năm trước: nếu lô 2 con (2 số cuối mọi giải) của ngày năm trước ở BẤT KỲ đài nào
// trùng 1 trong 4 số của ngày (2 số tương sinh + 2 số tương trợ) thì mua TẤT CẢ các đài của ngày đó; không có thì không mua.
// Chọn "1 năm + 2 năm trước": điều kiện AND, số may mắn phải có ở cả 1 năm trước và 2 năm trước mới mua
const số_may_mắn_trùng_năm_trước = (ngày: { ngày: string; thời_điểm: number }) => {
  const thông_tin = thông_tin_ngày(ngày.thời_điểm)
  const bốn_số = [...thông_tin.số_tương_sinh, ...thông_tin.số_tương_trợ]
  const các_ô = (
    số_cần_mua.value.find((mục) => mục.ngày === ngày.ngày)?.các_dòng_đài ?? []
  ).flatMap((dòng) => các_ô_của_dòng(dòng).filter((_, i) => CÁC_GIẢI_QUYẾT_ĐỊNH.includes(i)))
  const lấy_lô = (các_số: string[]) =>
    new Set(các_số.filter((số) => số.length >= 2).map((số) => số.slice(-2)))
  const lô_1_năm = lấy_lô(các_ô.flatMap((ô) => ô.năm_trước))
  const lô_2_năm = lấy_lô(các_ô.flatMap((ô) => ô.năm_trước_2))
  return bốn_số.filter((số) => lô_1_năm.has(số) && (số_năm_lùi.value === 1 || lô_2_năm.has(số)))
}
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
    ? { fontWeight: 900, fontSize: '20px', color: MÀU_KẾT_QUẢ }
    : vị_trí_số < 2
      ? { fontWeight: 'normal' }
      : là_phụ
        ? { fontWeight: 900, fontSize: '16px' }
        : { fontWeight: 'normal', fontSize: '14px', opacity: 0.55 }
  return đã_ra ? { ...kiểu, textDecoration: 'underline' } : kiểu
}
// Số của 2 năm trước (khi chọn xem cả 2 năm) hiện dưới số 1 năm trước (màu này)
const MÀU_2_NĂM_TRƯỚC = '#2563eb'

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
  <div :style="{ padding: '12px', fontSize: '17px' }">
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
                    {{ ngày.ngày }} ({{ tên_thứ(ngày.thời_điểm) }})
                    <div
                      v-for="âm in [ngày_âm_lịch(ngày.thời_điểm)]"
                      :key="âm.tháng"
                      :style="{ fontSize: '14px', opacity: 0.75 }"
                    >
                      âm lịch: {{ String(âm.ngày).padStart(2, '0') }}/{{
                        String(âm.tháng).padStart(2, '0')
                      }}/{{ âm.năm }}{{ âm.nhuận ? ' (tháng nhuận)' : '' }} - năm
                      {{ âm.can_chi_năm }}
                    </div>
                    <div v-if="ngày.nhãn">
                      <b>{{ ngày.nhãn }}</b>
                    </div>
                    <div :style="{ fontSize: '17px' }">
                      {{ thông_tin_ngày(ngày.thời_điểm).can_chi }}
                      <div v-for="cách in thông_tin_ngày(ngày.thời_điểm).các_cách" :key="cách.tên">
                        {{ cách.tên }} ({{ cách.hành }}):
                        <template
                          v-for="(số, vị_trí_số) in [...cách.số_tương_sinh, ...cách.số_tương_trợ]"
                          :key="số"
                        >
                          <!-- 2 số đầu (tương sinh) là số chính; 2 số sau (tương trợ) là số phụ: nhỏ và mờ -->
                          <span :style="kiểu_số_của_ngày(số, vị_trí_số, ngày, cách)">{{ số }}</span
                          ><span :style="{ fontSize: '13px', opacity: vị_trí_số < 2 ? 0.8 : 0.5 }">
                            ({{ can_của_số(số) }})</span
                          >{{ ' ' }}
                        </template>
                      </div>
                    </div>
                    <div
                      v-for="quẻ in [bát_quái_ngày(ngày.thời_điểm)]"
                      :key="quẻ.mai_hoa.số"
                      :style="{ fontSize: '14px' }"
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
                    <div
                      v-for="trùng in [số_may_mắn_trùng_năm_trước(ngày)]"
                      :key="trùng.join()"
                      :style="{
                        fontSize: '15px',
                        fontWeight: 'bold',
                        color: trùng.length ? MÀU_KẾT_QUẢ : '#dc2626',
                      }"
                    >
                      {{ trùng.length ? `MUA TẤT CẢ ĐÀI (${trùng.join(' ')})` : 'KHÔNG MUA' }}
                    </div>
                    <div v-if="ngày.các_dòng_đài.some((dòng) => dòng.kết_quả)">
                      <span :style="{ color: MÀU_KẾT_QUẢ }">kết quả</span> dưới số năm trước
                    </div>
                  </td>
                  <td
                    v-if="vị_trí_đài === 0"
                    :rowspan="Math.max(1, ngày.các_dòng_đài.length)"
                    :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }"
                  >
                    <!-- mỗi ngày nguồn (1 năm trước, và 2 năm trước nếu chọn) hiện đủ như cột Ngày: âm lịch, can chi, số ngày -->
                    <div
                      v-for="(nguồn, k) in [
                        { ngày: ngày.ngày_năm_trước, màu: undefined },
                        ...(ngày.ngày_2_năm_trước
                          ? [{ ngày: ngày.ngày_2_năm_trước, màu: MÀU_2_NĂM_TRƯỚC }]
                          : []),
                      ]"
                      :key="nguồn.ngày"
                      :style="{ color: nguồn.màu, marginTop: k ? '6px' : '0' }"
                    >
                      {{ nguồn.ngày }}
                      ({{ tên_thứ(đổi_ngày_thành_số(nguồn.ngày)) }})
                      <template
                        v-for="thời_điểm in [đổi_ngày_thành_số(nguồn.ngày)]"
                        :key="thời_điểm"
                      >
                        <div
                          v-for="âm in [ngày_âm_lịch(thời_điểm)]"
                          :key="âm.tháng"
                          :style="{ fontSize: '14px', opacity: 0.75 }"
                        >
                          âm lịch: {{ String(âm.ngày).padStart(2, '0') }}/{{
                            String(âm.tháng).padStart(2, '0')
                          }}/{{ âm.năm }}{{ âm.nhuận ? ' (tháng nhuận)' : '' }} - năm
                          {{ âm.can_chi_năm }}
                        </div>
                        <div :style="{ fontSize: '17px' }">
                          {{ thông_tin_ngày(thời_điểm).can_chi }}
                          <div v-for="cách in thông_tin_ngày(thời_điểm).các_cách" :key="cách.tên">
                            {{ cách.tên }} ({{ cách.hành }}):
                            <template
                              v-for="(số, vị_trí_số) in [
                                ...cách.số_tương_sinh,
                                ...cách.số_tương_trợ,
                              ]"
                              :key="số"
                            >
                              <span
                                :style="
                                  kiểu_số_của_ngày(
                                    số,
                                    vị_trí_số,
                                    { ngày: nguồn.ngày, thời_điểm },
                                    cách,
                                  )
                                "
                                >{{ số }}</span
                              ><span
                                :style="{ fontSize: '13px', opacity: vị_trí_số < 2 ? 0.8 : 0.5 }"
                              >
                                ({{ can_của_số(số) }})</span
                              >{{ ' ' }}
                            </template>
                          </div>
                        </div>
                      </template>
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
                        :style="{
                          color: MÀU_2_NĂM_TRƯỚC,
                          marginTop: ô.năm_trước.length ? '2px' : '0',
                        }"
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
