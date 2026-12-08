<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { LINK_CSV_XSMN_THEO_NĂM } from '@/constants/lote'
import { tách_csv } from '@/composables/loto'

// Dữ liệu CSV: Tỉnh | Ngày (DD/MM/YYYY) | Kết quả (18 số cách nhau bằng dấu cách)
const tất_cả_hàng = ref<string[][]>([]) // dữ liệu của mọi năm gộp lại
const năm_lọc = ref('') // '' = tất cả các năm
// "Ngày năm trước" (option 0 và 1) = lùi 364 ngày (52 tuần) nên cùng thứ trong tuần (lệch 1–2 ngày so với cùng ngày/tháng)
const lấy_ngày_năm_trước = (ngày: string) =>
  đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(ngày) - 364 * MILI_GIÂY_MỖI_NGÀY)
const đang_tải = ref(true)
const lỗi = ref('')

type Lựa_Chọn = 'cần_mua' | 'gần_đây' | 'dữ_liệu_gốc'
const lựa_chọn = ref<Lựa_Chọn>('cần_mua')

const lấy_năm = (hàng: string[]) => hàng[1].slice(-4) // ngày dạng DD/MM/YYYY
const các_năm = computed(() => [...new Set(tất_cả_hàng.value.map(lấy_năm))].sort().reverse())
// Chỉ các dòng của năm đang chọn (dùng cho bảng dữ liệu gốc)
const các_hàng = computed(() =>
  năm_lọc.value
    ? tất_cả_hàng.value.filter((hàng) => lấy_năm(hàng) === năm_lọc.value)
    : tất_cả_hàng.value,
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
// Số dòng ngày hiển thị: luôn có Ngày mốt, Ngày mai, Hôm nay, còn lại là các ngày đã qua (5 = đến hôm kia, 10 = lùi thêm...)
// 'tất_cả' = mọi ngày đã qua từ 01/01 của năm nay đến hôm qua
const SỐ_NGÀY_HIỂN_THỊ = [5, 30, 90, 180, 'tất_cả'] as const
const số_ngày_hiển_thị = ref<(typeof SỐ_NGÀY_HIỂN_THỊ)[number]>(5)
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
      const các_đài = tất_cả_hàng.value
        .filter((hàng) => hàng[1] === ngày_năm_trước)
        .map(tách_giải_của_hàng)
      // kết quả thật của ngày đó (nếu đã có) theo đài, để hiện ngay dưới số năm trước cùng đài, cùng giải
      const kết_quả_theo_đài = new Map(
        tất_cả_hàng.value
          .filter((hàng) => hàng[1] === ngày)
          .map((hàng) => [hàng[0], tách_giải_của_hàng(hàng)] as const),
      )
      // mỗi dòng 1 đài: các đài năm trước, thêm đài chỉ có kết quả ngày đó (năm trước không quay)
      const các_dòng_đài = [
        ...các_đài.map((đài) => ({
          đài: đài.đài,
          năm_trước: đài as Số_Cần_Mua_Đài | undefined,
          kết_quả: kết_quả_theo_đài.get(đài.đài),
        })),
        ...[...kết_quả_theo_đài.values()]
          .filter((kq) => !các_đài.some((đài) => đài.đài === kq.đài))
          .map((kq) => ({ đài: kq.đài, năm_trước: undefined, kết_quả: kq })),
      ]
      const duy_nhất = (lấy: (đài: Số_Cần_Mua_Đài) => string | string[]) =>
        [...new Set(các_đài.flatMap((đài) => lấy(đài)).filter((số) => số !== ''))].sort()
      return {
        nhãn,
        cộng,
        ngày,
        thời_điểm,
        ngày_năm_trước,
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
const các_ô_của_dòng = (dòng: { năm_trước?: Số_Cần_Mua_Đài; kết_quả?: Số_Cần_Mua_Đài }) => {
  const năm_trước = dòng.năm_trước ? các_ô_giải_của_đài(dòng.năm_trước) : []
  const kết_quả = dòng.kết_quả ? các_ô_giải_của_đài(dòng.kết_quả) : undefined
  return Array.from({ length: 9 }, (_, i) => ({
    năm_trước: năm_trước[i] ?? [],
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
const dòng_khớp = (dòng: { năm_trước?: Số_Cần_Mua_Đài; kết_quả?: Số_Cần_Mua_Đài }) =>
  các_ô_của_dòng(dòng).some(
    (ô, i) =>
      (lọc_trong.value !== 'kết_quả' && ô.năm_trước.some((số) => số_khớp(số, i))) ||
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

// Lựa chọn 1: dự đoán phần chục của giải 8 (đầu) và 2 số cuối giải đặc biệt (cuối) từ NGÀY NĂM TRƯỚC (lùi 364 ngày,
// cùng thứ), NGÀY TUẦN TRƯỚC (lùi 7 ngày) và NGÀY HÔM QUA: lấy phần chục của các số đó ở mọi đài ngày năm trước, xếp theo số lần xuất hiện, chọn K phần chục đầu
const giải_gần_đây = ref<'cả_hai' | 'giải_8' | 'đặc_biệt'>('cả_hai')
const SỐ_MỤC_CHỤC = [1, 2, 3, 4]
const số_chục_gần_đây = ref(2)
const thứ_lọc_gần_đây = ref<'' | number>('')
// Dòng đang được click (theo ngày) để tô nền cho dễ nhìn; click lại dòng đó thì bỏ tô
const dòng_đang_chọn = ref('')
const NỀN_DÒNG_CHỌN = 'rgba(59, 130, 246, 0.35)' // xanh dương trong suốt: chữ trắng / xanh / đỏ vẫn đọc rõ
type Phần_Chục_Lô = { chục: number; số_lần: number; trúng: boolean; chọn: boolean }
type Dự_Đoán_Tổng = {
  tên: 'đầu' | 'cuối'
  các_số: string[]
  tổng: number
  số: number // tổng % 100
  chục: number
  trúng: boolean
}
type Dòng_Gần_Đây = {
  ngày: string
  thời_điểm: number
  chưa_có: boolean
  // giải 8 / đặc biệt (2 số cuối) hôm đó theo từng đài (theo ô chọn giải)
  kết_quả: { đài: string; số: string }[]
  // Dự đoán từ NGÀY NĂM TRƯỚC (lùi 364 ngày), NGÀY TUẦN TRƯỚC (lùi 7 ngày, cùng thứ) và NGÀY HÔM QUA (ngày liền
  // trước), cùng các cách tính
  năm_trước: Nguồn_Dự_Đoán
  tuần_trước: Nguồn_Dự_Đoán
  hôm_qua: Nguồn_Dự_Đoán
}
// Các cách dự đoán phần chục từ 1 ngày nguồn; trúng = ngày đang xem có giải 8 hoặc 2 số cuối giải đặc biệt của đài nào
// đó rơi vào phần chục đó
type Nguồn_Dự_Đoán = {
  ngày: string
  // [đầu · cuối]: phần chục của giải 8 (đầu) và 2 số cuối giải đặc biệt (cuối) của mọi đài ngày nguồn; số_lần = bao
  // nhiêu số thuộc phần chục đó; xếp theo số_lần giảm dần (bằng nhau thì theo thứ tự xuất hiện); chọn = nằm trong K
  // phần chục đầu (K = ô chọn số phần chục): phần chục được chọn hiện đậm, còn lại mờ
  chi_tiết: Chi_Tiết_Phần_Chục[]
  // [phần chục nhiều nhất]: đếm phần chục của 2 số cuối TẤT CẢ các giải (18 lô mỗi đài) của mọi đài ngày nguồn, nhiều
  // nhất đứng đầu (bằng nhau thì chục nhỏ trước); chọn = K phần chục đầu
  lô: Phần_Chục_Lô[]
  // [tổng % 100]: đầu = tổng giải 8 của mọi đài % 100, cuối = tổng 2 số cuối giải đặc biệt của mọi đài % 100; phần chục
  // của số đó là phần chục dự đoán; ngày nguồn chưa có dữ liệu thì không có mục
  các_mục: Dự_Đoán_Tổng[]
}
type Chi_Tiết_Phần_Chục = {
  chục: number
  số_lần: number
  đầu: string[]
  cuối: string[]
  trúng: boolean
  chọn: boolean
}
const dòng_gần_đây = computed<Dòng_Gần_Đây[]>(() => {
  const chục_của = (số: string) => Math.floor(Number(số) / 10)
  const giải = giải_gần_đây.value
  // ngày -> các đài với giải 8 và 2 số cuối giải đặc biệt
  const theo_lúc = new Map<
    number,
    { đài: string; giải_8: string; đặc_biệt: string; lô: string[] }[]
  >()
  for (const hàng of tất_cả_hàng.value) {
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const lúc = đổi_ngày_thành_số(hàng[1])
    const danh_sách = theo_lúc.get(lúc) ?? []
    danh_sách.push({
      đài: hàng[0],
      giải_8: các_giải.find((g) => g.length === 2) ?? '',
      đặc_biệt: các_giải.find((g) => g.length === 6)?.slice(-2) ?? '',
      lô: các_giải.map((g) => g.slice(-2)), // 2 số cuối của mọi giải
    })
    theo_lúc.set(lúc, danh_sách)
  }
  const lấy_số = (mục: { đài: string; giải_8: string; đặc_biệt: string }) =>
    (giải === 'giải_8'
      ? [mục.giải_8]
      : giải === 'đặc_biệt'
        ? [mục.đặc_biệt]
        : [mục.giải_8, mục.đặc_biệt]
    ).filter((số) => số !== '')
  const dựng = (lúc: number): Dòng_Gần_Đây => {
    const các_đài = theo_lúc.get(lúc) ?? []
    const chục_ra_hôm_nay = new Set(
      các_đài
        .flatMap((mục) => [mục.giải_8, mục.đặc_biệt])
        .filter((số) => số !== '')
        .map(chục_của),
    )
    // [đầu · cuối] của 1 ngày nguồn: luôn dùng cả giải 8 và giải đặc biệt, không theo ô chọn giải
    const chi_tiết_ngày = (lúc_nguồn: number): Chi_Tiết_Phần_Chục[] => {
      const theo_chục = new Map<number, { số_lần: number; đầu: string[]; cuối: string[] }>()
      for (const mục of theo_lúc.get(lúc_nguồn) ?? []) {
        for (const [số, vị_trí] of [
          [mục.giải_8, 'đầu'],
          [mục.đặc_biệt, 'cuối'],
        ] as const) {
          if (số === '') continue
          const chục = chục_của(số)
          const nguồn = theo_chục.get(chục) ?? { số_lần: 0, đầu: [], cuối: [] }
          nguồn.số_lần++
          nguồn[vị_trí].push(số)
          theo_chục.set(chục, nguồn)
        }
      }
      // xếp số_lần giảm dần (sort ổn định nên bằng nhau giữ thứ tự xuất hiện), lấy K phần chục đầu
      return [...theo_chục.entries()]
        .map(([chục, nguồn]) => ({ chục, ...nguồn, trúng: chục_ra_hôm_nay.has(chục) }))
        .sort((a, b) => b.số_lần - a.số_lần)
        .map((mục, i) => ({ ...mục, chọn: i < số_chục_gần_đây.value }))
    }
    // đếm phần chục của mọi lô (2 số cuối mọi giải, mọi đài) của 1 ngày nguồn, nhiều nhất đứng đầu
    const đếm_lô_ngày = (lúc_nguồn: number) => {
      const đếm_lô = new Map<number, number>()
      for (const mục of theo_lúc.get(lúc_nguồn) ?? []) {
        for (const số of mục.lô) đếm_lô.set(chục_của(số), (đếm_lô.get(chục_của(số)) ?? 0) + 1)
      }
      return [...đếm_lô.entries()]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .map(([chục, số_lần], i) => ({
          chục,
          số_lần,
          trúng: chục_ra_hôm_nay.has(chục),
          chọn: i < số_chục_gần_đây.value,
        }))
    }
    // tổng giải 8 (đầu) / tổng 2 số cuối giải đặc biệt (cuối) của mọi đài 1 ngày nguồn % 100 → lấy phần chục
    const dự_đoán_tổng_ngày = (lúc_nguồn: number) =>
      (['đầu', 'cuối'] as const).flatMap((tên): Dự_Đoán_Tổng[] => {
        const các_số = (theo_lúc.get(lúc_nguồn) ?? [])
          .map((mục) => (tên === 'đầu' ? mục.giải_8 : mục.đặc_biệt))
          .filter((số) => số !== '')
        if (các_số.length === 0) return []
        const tổng = các_số.reduce((t, số) => t + Number(số), 0)
        const số = tổng % 100
        const chục = Math.floor(số / 10)
        return [{ tên, các_số, tổng, số, chục, trúng: chục_ra_hôm_nay.has(chục) }]
      })
    const dự_đoán_từ = (lúc_nguồn: number): Nguồn_Dự_Đoán => ({
      ngày: đổi_thời_điểm_thành_ngày(lúc_nguồn),
      chi_tiết: chi_tiết_ngày(lúc_nguồn),
      lô: đếm_lô_ngày(lúc_nguồn),
      các_mục: dự_đoán_tổng_ngày(lúc_nguồn),
    })
    return {
      ngày: đổi_thời_điểm_thành_ngày(lúc),
      thời_điểm: lúc,
      chưa_có: các_đài.length === 0,
      kết_quả: các_đài.flatMap((mục) => lấy_số(mục).map((số) => ({ đài: mục.đài, số }))),
      năm_trước: dự_đoán_từ(đổi_ngày_thành_số(lấy_ngày_năm_trước(đổi_thời_điểm_thành_ngày(lúc)))),
      tuần_trước: dự_đoán_từ(lúc - 7 * MILI_GIÂY_MỖI_NGÀY),
      hôm_qua: dự_đoán_từ(lúc - MILI_GIÂY_MỖI_NGÀY),
    }
  }
  const đúng_lọc = (lúc: number) =>
    (!năm_lọc.value || đổi_thời_điểm_thành_ngày(lúc).slice(-4) === năm_lọc.value) &&
    (thứ_lọc_gần_đây.value === '' || new Date(lúc).getUTCDay() === thứ_lọc_gần_đây.value)
  const các_ngày_xem = [...theo_lúc.keys()].filter(đúng_lọc)
  // thêm hôm nay và ngày mai (chưa có kết quả) để xem dự đoán trước
  const hôm_nay = lấy_hôm_nay()
  for (const lúc of [hôm_nay, hôm_nay + MILI_GIÂY_MỖI_NGÀY]) {
    if (!theo_lúc.has(lúc) && đúng_lọc(lúc)) các_ngày_xem.push(lúc)
  }
  return các_ngày_xem.map(dựng).sort((a, b) => b.thời_điểm - a.thời_điểm)
})
// Tổng kết xanh (trúng) / đỏ (trượt) dưới tiêu đề các cột dự đoán, chia theo cột nhỏ bên trong mỗi ô; chỉ tính các ngày
// đã có kết quả trong danh sách đang xem (theo năm / thứ đang lọc)
type Dòng_Tổng_Kết = { tên: string; xanh: number; đỏ: number }
const đếm_xanh_đỏ = (
  tên: string,
  lấy: (dòng: Dòng_Gần_Đây) => { trúng: boolean } | undefined,
): Dòng_Tổng_Kết => {
  const các_mục = dòng_gần_đây.value
    .filter((dòng) => !dòng.chưa_có)
    .flatMap((dòng) => lấy(dòng) ?? [])
  const xanh = các_mục.filter((mục) => mục.trúng).length
  return { tên, xanh, đỏ: các_mục.length - xanh }
}
// các cột phần chục: cột nhỏ = phần chục thứ 1, 2, ... K (K = ô "chọn N phần chục"), mỗi ngày 1 lần xanh / đỏ cho mỗi vị trí
const theo_vị_trí = (lấy: (dòng: Dòng_Gần_Đây) => { trúng: boolean }[]) =>
  Array.from({ length: số_chục_gần_đây.value }, (_, i) =>
    đếm_xanh_đỏ(`phần chục ${i + 1}`, (dòng) => lấy(dòng)[i]),
  )
// cột "[tổng % 100]": cột nhỏ = đầu và cuối
const theo_đầu_cuối = (lấy: (dòng: Dòng_Gần_Đây) => Dự_Đoán_Tổng[]) =>
  (['đầu', 'cuối'] as const).map((tên) =>
    đếm_xanh_đỏ(tên, (dòng) => lấy(dòng).find((mục) => mục.tên === tên)),
  )
// cùng thứ tự với các cột trong bảng
const tổng_kết_các_cột = computed<Dòng_Tổng_Kết[][]>(() => [
  theo_vị_trí((dòng) => dòng.năm_trước.chi_tiết),
  theo_đầu_cuối((dòng) => dòng.năm_trước.các_mục),
  theo_vị_trí((dòng) => dòng.năm_trước.lô),
  theo_vị_trí((dòng) => dòng.tuần_trước.chi_tiết),
  theo_đầu_cuối((dòng) => dòng.tuần_trước.các_mục),
  theo_vị_trí((dòng) => dòng.tuần_trước.lô),
  theo_vị_trí((dòng) => dòng.hôm_qua.chi_tiết),
  theo_đầu_cuối((dòng) => dòng.hôm_qua.các_mục),
  theo_vị_trí((dòng) => dòng.hôm_qua.lô),
])
</script>

<template>
  <div :style="{ padding: '12px', fontSize: '17px' }">
    <h3>Loto</h3>

    <div v-if="đang_tải">Đang tải...</div>
    <div v-else-if="lỗi" :style="{ color: '#dc2626' }">{{ lỗi }}</div>

    <template v-else>
      <div>
        <select v-model="lựa_chọn">
          <option value="cần_mua">
            0. Số cần mua: giải 8, giải 7, giải đặc biệt (hôm nay, ngày mai, ngày mốt)
          </option>
          <option value="gần_đây">1. Dự đoán phần chục giải 8 và giải đặc biệt từ năm trước</option>
          <option value="dữ_liệu_gốc">Dữ liệu gốc</option>
        </select>
        năm
        <select v-model="năm_lọc">
          <option value="">tất cả</option>
          <option v-for="năm in các_năm" :key="năm" :value="năm">{{ năm }}</option>
        </select>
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
                  </td>
                  <td
                    v-if="!đài"
                    colspan="10"
                    :style="{ padding: '4px 12px', verticalAlign: 'top' }"
                  >
                    Chưa có dữ liệu ngày {{ ngày.ngày_năm_trước }}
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
                      <template v-if="ô.năm_trước.length === 0">—</template>
                      <div
                        v-if="ô.kết_quả"
                        :style="{
                          color: MÀU_KẾT_QUẢ,
                          borderTop: '1px dashed rgba(128, 128, 128, 0.5)',
                          marginTop: '2px',
                        }"
                      >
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

      <template v-else-if="lựa_chọn === 'gần_đây'">
        <div :style="{ marginTop: '6px' }">
          chọn
          <select v-model.number="số_chục_gần_đây">
            <option v-for="n in SỐ_MỤC_CHỤC" :key="n" :value="n">{{ n }} phần chục</option>
          </select>
          , giải
          <select v-model="giải_gần_đây">
            <option value="cả_hai">giải 8 + giải đặc biệt (2 số cuối)</option>
            <option value="giải_8">giải 8</option>
            <option value="đặc_biệt">giải đặc biệt (2 số cuối)</option>
          </select>
          , lọc thứ
          <select v-model="thứ_lọc_gần_đây">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          {{ năm_lọc ? `(năm ${năm_lọc})` : '(tất cả các năm)' }}
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '17px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Kết quả (từng đài)</th>
                <!-- các cột dự đoán, dưới tiêu đề là tổng kết xanh / đỏ chia theo cột nhỏ bên trong -->
                <th
                  v-for="(tiêu_đề, k) in [
                    'Dự đoán (phần chục) từ năm trước [đầu · cuối]',
                    'Dự đoán (phần chục) từ năm trước [tổng giải 8 · tổng ĐB, % 100]',
                    'Dự đoán (phần chục) từ năm trước [phần chục nhiều nhất]',
                    'Dự đoán (phần chục) từ tuần trước [đầu · cuối]',
                    'Dự đoán (phần chục) từ tuần trước [tổng giải 8 · tổng ĐB, % 100]',
                    'Dự đoán (phần chục) từ tuần trước [phần chục nhiều nhất]',
                    'Dự đoán (phần chục) từ ngày hôm qua [đầu · cuối]',
                    'Dự đoán (phần chục) từ ngày hôm qua [tổng giải 8 · tổng ĐB, % 100]',
                    'Dự đoán (phần chục) từ ngày hôm qua [phần chục nhiều nhất]',
                  ]"
                  :key="k"
                  :style="{ textAlign: 'left', padding: '2px 14px', verticalAlign: 'top' }"
                >
                  {{ tiêu_đề }}
                  <div :style="{ fontWeight: 'normal' }">
                    <div v-for="mục in tổng_kết_các_cột[k]" :key="mục.tên">
                      {{ mục.tên }}: <b :style="{ color: '#16a34a' }">{{ mục.xanh }} xanh</b> /
                      <b :style="{ color: '#dc2626' }">{{ mục.đỏ }} đỏ</b>
                      <template v-if="mục.xanh + mục.đỏ > 0">
                        ({{ Math.round((mục.xanh / (mục.xanh + mục.đỏ)) * 100) }}%)
                      </template>
                    </div>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dòng in dòng_gần_đây"
                :key="dòng.ngày"
                :style="{
                  cursor: 'pointer',
                  background: dòng_đang_chọn === dòng.ngày ? NỀN_DÒNG_CHỌN : undefined,
                }"
                @click="dòng_đang_chọn = dòng_đang_chọn === dòng.ngày ? '' : dòng.ngày"
              >
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }}<template v-if="dòng.chưa_có"> (chưa có kết quả)</template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ tên_thứ(dòng.thời_điểm) }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="dòng.chưa_có">—</template>
                  <span v-for="(mục, i) in dòng.kết_quả" :key="i" :style="{ marginRight: '10px' }">
                    {{ mục.đài }} {{ mục.số }}
                  </span>
                </td>
                <!-- năm trước [đầu · cuối], [tổng], [lô]; tuần trước (lùi 7 ngày) như trên; hôm qua [đầu · cuối], [tổng], [lô]
                     đầu · cuối: phần chục của giải 8 và 2 số cuối ĐB, kèm các số đó
                     lô: phần chục của mọi lô, nhiều nhất đứng đầu; (n) = số lô thuộc phần chục đó
                     tổng: tổng giải 8 % 100 (đầu) và tổng 2 số cuối giải đặc biệt % 100 (cuối) → phần chục -->
                <td
                  v-for="(cột, k) in [
                    { kiểu: 'đầu_cuối', nguồn: dòng.năm_trước },
                    { kiểu: 'tổng', nguồn: dòng.năm_trước },
                    { kiểu: 'lô', nguồn: dòng.năm_trước },
                    { kiểu: 'đầu_cuối', nguồn: dòng.tuần_trước },
                    { kiểu: 'tổng', nguồn: dòng.tuần_trước },
                    { kiểu: 'lô', nguồn: dòng.tuần_trước },
                    { kiểu: 'đầu_cuối', nguồn: dòng.hôm_qua },
                    { kiểu: 'tổng', nguồn: dòng.hôm_qua },
                    { kiểu: 'lô', nguồn: dòng.hôm_qua },
                  ]"
                  :key="k"
                  :style="{ padding: '2px 14px', whiteSpace: 'nowrap', fontWeight: 'bold' }"
                >
                  <template v-if="cột.kiểu === 'đầu_cuối'">
                    <template v-if="cột.nguồn.chi_tiết.length === 0">—</template>
                    <span
                      v-for="mục in cột.nguồn.chi_tiết"
                      :key="mục.chục"
                      :style="{
                        marginRight: '8px',
                        color: dòng.chưa_có ? 'inherit' : mục.trúng ? '#16a34a' : '#dc2626',
                        fontWeight: mục.chọn ? 'bold' : 'normal',
                        opacity: mục.chọn ? 1 : 0.5,
                      }"
                    >
                      {{ mục.chục === 0 ? '00' : `${mục.chục}x`
                      }}<template v-if="mục.số_lần > 1">({{ mục.số_lần }})</template
                      ><small :style="{ fontWeight: 'normal' }">
                        [{{ mục.đầu.join(' ') }} · {{ mục.cuối.join(' ') }}]</small
                      >
                    </span>
                    <small :style="{ fontWeight: 'normal', opacity: 0.7 }">
                      {{ cột.nguồn.ngày }}</small
                    >
                  </template>
                  <template v-else-if="cột.kiểu === 'lô'">
                    <template v-if="cột.nguồn.lô.length === 0">—</template>
                    <span
                      v-for="mục in cột.nguồn.lô"
                      :key="mục.chục"
                      :style="{
                        marginRight: '8px',
                        color: dòng.chưa_có ? 'inherit' : mục.trúng ? '#16a34a' : '#dc2626',
                        fontWeight: mục.chọn ? 'bold' : 'normal',
                        opacity: mục.chọn ? 1 : 0.5,
                      }"
                    >
                      {{ mục.chục === 0 ? '00' : `${mục.chục}x` }}({{ mục.số_lần }})
                    </span>
                  </template>
                  <template v-else>
                    <template v-if="cột.nguồn.các_mục.length === 0">—</template>
                    <span
                      v-for="mục in cột.nguồn.các_mục"
                      :key="mục.tên"
                      :style="{
                        marginRight: '12px',
                        color: dòng.chưa_có ? 'inherit' : mục.trúng ? '#16a34a' : '#dc2626',
                      }"
                      :title="`${mục.các_số.join(' + ')} = ${mục.tổng}`"
                    >
                      {{ mục.tên }} {{ mục.chục === 0 ? '00' : `${mục.chục}x` }}
                      <small :style="{ fontWeight: 'normal' }"
                        >[{{ mục.tổng }} → {{ String(mục.số).padStart(2, '0') }}]</small
                      >
                    </span>
                    <small :style="{ fontWeight: 'normal', opacity: 0.7 }">
                      {{ cột.nguồn.ngày }}</small
                    >
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else>
        <div :style="{ marginTop: '6px' }">{{ các_hàng.length }} dòng</div>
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
