<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { LINK_CSV_XSMN_THEO_NĂM } from '@/constants/lote'
import { tách_csv } from '@/composables/loto'

// Dữ liệu CSV: Tỉnh | Ngày (DD/MM/YYYY) | Kết quả (18 số cách nhau bằng dấu cách)
const tất_cả_hàng = ref<string[][]>([]) // dữ liệu của mọi năm gộp lại
const năm_lọc = ref('') // '' = tất cả các năm
// Cách lấy "ngày năm trước" (option 0 và 1): 'đúng_ngày' = cùng ngày/tháng; 'đúng_thứ' = lùi 364 ngày (52 tuần)
// nên cùng thứ trong tuần, lệch 1–2 ngày so với cùng ngày/tháng
const kiểu_năm_trước = ref<'đúng_ngày' | 'đúng_thứ'>('đúng_thứ') // mặc định đúng thứ
const lấy_ngày_năm_trước = (ngày: string) =>
  kiểu_năm_trước.value === 'đúng_thứ'
    ? đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(ngày) - 364 * MILI_GIÂY_MỖI_NGÀY)
    : `${ngày.slice(0, 6)}${Number(ngày.slice(-4)) - 1}`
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
// năm trước (theo cách chọn "ngày năm trước"); giải đặc biệt đủ 6 số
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
const số_cần_mua = computed(() => {
  const hôm_nay = lấy_hôm_nay()
  const số_ngày_đã_qua =
    số_ngày_hiển_thị.value === 'tất_cả'
      ? Math.max(
          0,
          Math.round((hôm_nay - Date.UTC(new Date(hôm_nay).getUTCFullYear(), 0, 1)) / MILI_GIÂY_MỖI_NGÀY),
        )
      : số_ngày_hiển_thị.value - 3
  return Array.from({ length: số_ngày_đã_qua + 3 }, (_, vị_trí) => {
    const cộng = vị_trí - số_ngày_đã_qua // từ −số_ngày_đã_qua đến +2
    return { nhãn: nhãn_ngày_cần_mua(cộng), cộng }
  }).map(({ nhãn, cộng }) => {
    const thời_điểm = hôm_nay + cộng * MILI_GIÂY_MỖI_NGÀY
    const ngày = đổi_thời_điểm_thành_ngày(thời_điểm)
    const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
    const các_đài: Số_Cần_Mua_Đài[] = tất_cả_hàng.value
      .filter((hàng) => hàng[1] === ngày_năm_trước)
      .map((hàng) => {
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
      })
    const duy_nhất = (lấy: (đài: Số_Cần_Mua_Đài) => string | string[]) =>
      [...new Set(các_đài.flatMap((đài) => lấy(đài)).filter((số) => số !== ''))].sort()
    return {
      nhãn,
      cộng,
      ngày,
      thời_điểm,
      ngày_năm_trước,
      các_đài,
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
// Gạch dưới số cần mua có 2 số cuối trùng giải 8 (đầu) và/hoặc 2 số cuối giải đặc biệt (đuôi)
const MÀU_TRÚNG_GIẢI_8 = '#f59e0b'
const MÀU_TRÚNG_ĐẶC_BIỆT = '#0891b2'
// Chọn "đúng thứ" thì đài năm trước thường trùng đài hôm nay: số trúng mà trúng đúng giải 8 / đặc biệt của CÙNG ĐÀI đó
// thì tô nền thêm (màu nhạt cùng tông với gạch dưới; trúng cả hai cùng đài thì nền 2 màu)
const NỀN_CÙNG_ĐÀI_GIẢI_8 = '#fde68a'
const NỀN_CÙNG_ĐÀI_ĐẶC_BIỆT = '#a5f3fc'
const gạch_dưới_đầu_đuôi = (
  số: string,
  kết_quả?: {
    giải_8: Set<string>
    đặc_biệt: Set<string>
    theo_đài: Map<string, { giải_8: string; đặc_biệt: string }>
  },
  đài?: string,
) => {
  if (!kết_quả) return {}
  const đuôi = số.slice(-2)
  const các_màu = [
    kết_quả.giải_8.has(đuôi) ? MÀU_TRÚNG_GIẢI_8 : '',
    kết_quả.đặc_biệt.has(đuôi) ? MÀU_TRÚNG_ĐẶC_BIỆT : '',
  ].filter(Boolean)
  if (các_màu.length === 0) return {}
  const cùng_đài = kiểu_năm_trước.value === 'đúng_thứ' && đài ? kết_quả.theo_đài.get(đài) : undefined
  const các_nền = [
    cùng_đài?.giải_8 === đuôi ? NỀN_CÙNG_ĐÀI_GIẢI_8 : '',
    cùng_đài?.đặc_biệt === đuôi ? NỀN_CÙNG_ĐÀI_ĐẶC_BIỆT : '',
  ].filter(Boolean)
  return {
    display: 'inline-block',
    paddingBottom: '1px',
    marginBottom: `${3 * các_màu.length}px`,
    boxShadow: các_màu.map((màu, i) => `0 ${3 * (i + 1)}px 0 ${màu}`).join(', '),
    ...(các_nền.length && {
      background:
        các_nền.length === 2 ? `linear-gradient(90deg, ${các_nền[0]} 50%, ${các_nền[1]} 50%)` : các_nền[0],
      color: '#111827',
      padding: '0 3px 1px',
      borderRadius: '3px',
    }),
  }
}
// Dòng đã có kết quả thì dò (dòng "Hôm nay" cũng dò ngay khi có dữ liệu hôm nay): chỉ so 2 số cuối của số cần mua với
// giải 8 (đầu) và 2 số cuối giải đặc biệt (đuôi) của mọi đài ngày đó; trúng = số lượng số (đã gộp trùng trong từng giải)
const dò_một_ngày = (dòng: (typeof số_cần_mua.value)[number]) => {
  const các_hàng = tất_cả_hàng.value.filter((hàng) => hàng[1] === dòng.ngày)
  // đầu = giải 8, đuôi = 2 số cuối giải đặc biệt của mọi đài ngày đó
  const giải_8 = new Set<string>()
  const đặc_biệt = new Set<string>()
  const theo_đài = new Map<string, { giải_8: string; đặc_biệt: string }>() // tên đài -> giải 8 và đuôi ĐB hôm đó
  for (const hàng of các_hàng) {
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const g8 = các_giải.find((giải) => giải.length === 2) ?? ''
    const db = các_giải.find((giải) => giải.length === 6)?.slice(-2) ?? ''
    if (g8) giải_8.add(g8)
    if (db) đặc_biệt.add(db)
    theo_đài.set(hàng[0], { giải_8: g8, đặc_biệt: db })
  }
  const các_số = Object.values(dòng.mua).flat()
  return {
    có_kết_quả: các_hàng.length > 0,
    theo_đài,
    giải_8,
    đặc_biệt,
    trúng_giải_8: các_số.filter((số) => giải_8.has(số.slice(-2))).length,
    trúng_đặc_biệt: các_số.filter((số) => đặc_biệt.has(số.slice(-2))).length,
  }
}
const dò_theo_dòng = computed(
  () =>
    new Map<string, ReturnType<typeof dò_một_ngày>>(
      số_cần_mua.value
        .filter(
          (dòng) =>
            dòng.cộng < 0 ||
            // hôm nay: chỉ dò khi đã có dữ liệu kết quả của hôm nay (chưa có thì giữ như cũ, không hiện "chưa có kết quả")
            (dòng.cộng === 0 && tất_cả_hàng.value.some((hàng) => hàng[1] === dòng.ngày)),
        )
        .map((dòng) => [dòng.nhãn, dò_một_ngày(dòng)]),
    ),
)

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

// Lựa chọn 1: dự đoán phần chục của giải 8 (đầu) và 2 số cuối giải đặc biệt (cuối) từ NGÀY NĂM TRƯỚC (theo cách chọn
// "so năm trước"): lấy phần chục của các số đó ở mọi đài ngày năm trước, xếp theo số lần xuất hiện, chọn K phần chục đầu
const giải_gần_đây = ref<'cả_hai' | 'giải_8' | 'đặc_biệt'>('cả_hai')
const SỐ_MỤC_CHỤC = [1, 2, 3, 4]
const số_chục_gần_đây = ref(2)
const thứ_lọc_gần_đây = ref<'' | number>('')
type Dòng_Gần_Đây = {
  ngày: string
  thời_điểm: number
  chưa_có: boolean
  // giải 8 / đặc biệt (2 số cuối) hôm đó theo từng đài (theo ô chọn giải); trúng = rơi vào phần chục được chọn từ năm trước
  kết_quả: { đài: string; số: string; trúng: boolean }[]
  // Dự đoán phần chục từ năm trước: phần chục của giải 8 (đầu) và 2 số cuối giải đặc biệt (cuối) của mọi đài vào ngày
  // năm trước, theo thứ tự xuất hiện; số_lần = bao nhiêu số năm trước thuộc phần chục đó; trúng = hôm nay giải 8 hoặc
  // giải đặc biệt của đài nào đó rơi vào phần chục đó
  năm_trước: {
    ngày: string
    // xếp theo số_lần giảm dần (bằng nhau thì theo thứ tự xuất hiện); chọn = nằm trong K phần chục đầu (K = ô chọn số
    // phần chục), chỉ các phần chục được chọn mới tính vào trúng / lượt mua
    chi_tiết: {
      chục: number
      số_lần: number
      đầu: string[]
      cuối: string[]
      trúng: boolean
      chọn: boolean
    }[]
    // số kết quả (giải 8 và giải đặc biệt của từng đài hôm nay) rơi vào các phần chục được chọn; lượt mua = mỗi phần
    // chục được chọn 10 số × số đài × 2 giải
    trúng: number
    lượt_mua: number
  }
}
const dòng_gần_đây = computed<Dòng_Gần_Đây[]>(() => {
  const chục_của = (số: string) => Math.floor(Number(số) / 10)
  const giải = giải_gần_đây.value
  // ngày -> các đài với giải 8 và 2 số cuối giải đặc biệt
  const theo_lúc = new Map<number, { đài: string; giải_8: string; đặc_biệt: string }[]>()
  for (const hàng of tất_cả_hàng.value) {
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const lúc = đổi_ngày_thành_số(hàng[1])
    const danh_sách = theo_lúc.get(lúc) ?? []
    danh_sách.push({
      đài: hàng[0],
      giải_8: các_giải.find((g) => g.length === 2) ?? '',
      đặc_biệt: các_giải.find((g) => g.length === 6)?.slice(-2) ?? '',
    })
    theo_lúc.set(lúc, danh_sách)
  }
  const lấy_số = (mục: { đài: string; giải_8: string; đặc_biệt: string }) =>
    (giải === 'giải_8' ? [mục.giải_8] : giải === 'đặc_biệt' ? [mục.đặc_biệt] : [mục.giải_8, mục.đặc_biệt]).filter(
      (số) => số !== '',
    )
  const dựng = (lúc: number): Dòng_Gần_Đây => {
    const các_đài = theo_lúc.get(lúc) ?? []
    // dự đoán phần chục từ năm trước: luôn dùng cả giải 8 và giải đặc biệt, không theo ô chọn giải
    const ngày_năm_trước = lấy_ngày_năm_trước(đổi_thời_điểm_thành_ngày(lúc))
    const theo_chục = new Map<number, { số_lần: number; đầu: string[]; cuối: string[] }>()
    for (const mục of theo_lúc.get(đổi_ngày_thành_số(ngày_năm_trước)) ?? []) {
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
    const chục_ra_hôm_nay = new Set(
      các_đài
        .flatMap((mục) => [mục.giải_8, mục.đặc_biệt])
        .filter((số) => số !== '')
        .map(chục_của),
    )
    // xếp số_lần giảm dần (sort ổn định nên bằng nhau giữ thứ tự xuất hiện), lấy K phần chục đầu theo ô chọn số phần chục
    const chi_tiết_năm_trước = [...theo_chục.entries()]
      .map(([chục, nguồn]) => ({ chục, ...nguồn, trúng: chục_ra_hôm_nay.has(chục) }))
      .sort((a, b) => b.số_lần - a.số_lần)
      .map((mục, i) => ({ ...mục, chọn: i < số_chục_gần_đây.value }))
    const chục_chọn_năm_trước = new Set(
      chi_tiết_năm_trước.filter((mục) => mục.chọn).map((mục) => mục.chục),
    )
    return {
      ngày: đổi_thời_điểm_thành_ngày(lúc),
      thời_điểm: lúc,
      chưa_có: các_đài.length === 0,
      kết_quả: các_đài.flatMap((mục) =>
        lấy_số(mục).map((số) => ({ đài: mục.đài, số, trúng: chục_chọn_năm_trước.has(chục_của(số)) })),
      ),
      năm_trước: {
        ngày: ngày_năm_trước,
        chi_tiết: chi_tiết_năm_trước,
        trúng: các_đài
          .flatMap((mục) => [mục.giải_8, mục.đặc_biệt])
          .filter((số) => số !== '' && chục_chọn_năm_trước.has(chục_của(số))).length,
        lượt_mua: chục_chọn_năm_trước.size * 10 * các_đài.length * 2,
      },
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
// Tổng trúng / lượt mua của cột dự đoán từ năm trước (mọi ngày đã có kết quả), cho dòng Tổng của bảng
const tổng_kết_gần_đây = computed(() =>
  dòng_gần_đây.value
    .filter((dòng) => !dòng.chưa_có)
    .reduce(
      (t, dòng) => ({
        trúng: t.trúng + dòng.năm_trước.trúng,
        lượt_mua: t.lượt_mua + dòng.năm_trước.lượt_mua,
      }),
      { trúng: 0, lượt_mua: 0 },
    ),
)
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
          <option value="gần_đây">
            1. Dự đoán phần chục giải 8 và giải đặc biệt từ năm trước
          </option>
          <option value="dữ_liệu_gốc">Dữ liệu gốc</option>
        </select>
        năm
        <select v-model="năm_lọc">
          <option value="">tất cả</option>
          <option v-for="năm in các_năm" :key="năm" :value="năm">{{ năm }}</option>
        </select>
        <template
          v-if="['cần_mua', 'gần_đây'].includes(lựa_chọn)"
        >
          so năm trước
          <select v-model="kiểu_năm_trước">
            <option value="đúng_ngày">đúng ngày</option>
            <option value="đúng_thứ">đúng thứ (lệch ngày)</option>
          </select>
        </template>
      </div>

      <template v-if="lựa_chọn === 'cần_mua'">
        <div :style="{ marginTop: '6px' }">
          số ngày hiển thị
          <select v-model="số_ngày_hiển_thị">
            <option v-for="số in SỐ_NGÀY_HIỂN_THỊ" :key="số" :value="số">
              {{ số === 'tất_cả' ? 'tất cả (từ đầu năm)' : số }}
            </option>
          </select>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table
            :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '18px' }"
          >
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'Ngày',
                    'Số lấy từ (năm trước)',
                    'Đài',
                    'Giải 8',
                    'Giải 7',
                    'Giải 6',
                    'Giải 5',
                    'Giải 4',
                    'Giải 3',
                    'Giải 2',
                    'Giải 1',
                    'Giải đặc biệt',
                  ]"
                  :key="tên"
                  :style="{ textAlign: 'left', padding: '2px 12px', whiteSpace: 'nowrap' }"
                >
                  {{ tên }}
                </th>
              </tr>
            </thead>
            <tbody>
              <!-- mỗi ngày chia theo đài: mỗi đài 1 dòng, cột Ngày và Số lấy từ gộp chung -->
              <template v-for="ngày in số_cần_mua" :key="ngày.nhãn">
              <tr
                v-for="(đài, vị_trí_đài) in ngày.các_đài.length ? ngày.các_đài : [null]"
                :key="đài?.đài ?? ''"
                :style="{
                  borderTop:
                    vị_trí_đài === 0 ? '1px solid currentColor' : '1px dashed rgba(128, 128, 128, 0.5)',
                }"
              >
                <td
                  v-if="vị_trí_đài === 0"
                  :rowspan="Math.max(1, ngày.các_đài.length)"
                  :style="{
                    padding: '4px 12px',
                    whiteSpace: 'nowrap',
                    verticalAlign: 'top',
                    color: ngày.nhãn === 'Hôm nay' ? '#16a34a' : 'inherit',
                  }"
                >
                  <b>{{ ngày.nhãn }}</b><br />{{ ngày.ngày }} ({{ tên_thứ(ngày.thời_điểm) }})
                  <template
                    v-for="kết_quả in dò_theo_dòng.has(ngày.nhãn) ? [dò_theo_dòng.get(ngày.nhãn)!] : []"
                    :key="ngày.nhãn"
                  >
                    <div v-if="!kết_quả.có_kết_quả">chưa có kết quả để dò</div>
                    <template v-else>
                      <div>
                        <span :style="{ borderBottom: `3px solid ${MÀU_TRÚNG_GIẢI_8}` }">đầu (giải 8)</span>
                        {{ [...kết_quả.giải_8].join(' ') }}
                        · <span :style="{ borderBottom: `3px solid ${MÀU_TRÚNG_ĐẶC_BIỆT}` }">đuôi (ĐB)</span>
                        {{ [...kết_quả.đặc_biệt].join(' ') }}
                      </div>
                      <div>
                        số trúng: <b :style="{ color: MÀU_TRÚNG_GIẢI_8 }">đầu {{ kết_quả.trúng_giải_8 }}</b>
                        · <b :style="{ color: MÀU_TRÚNG_ĐẶC_BIỆT }">đuôi {{ kết_quả.trúng_đặc_biệt }}</b>
                      </div>
                    </template>
                  </template>
                </td>
                <td
                  v-if="vị_trí_đài === 0"
                  :rowspan="Math.max(1, ngày.các_đài.length)"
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
                  <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                    {{ đài.đài }}
                  </td>
                  <td
                    v-for="(các_số, i) in các_ô_giải_của_đài(đài)"
                    :key="i"
                    :style="{ padding: '4px 12px', fontWeight: 'bold', verticalAlign: 'top' }"
                  >
                    <!-- mỗi số 1 dòng để bảng không quá rộng -->
                    <div v-for="(số, j) in các_số" :key="j">
                      <span :style="gạch_dưới_đầu_đuôi(số, dò_theo_dòng.get(ngày.nhãn), đài.đài)">{{ số }}</span>
                    </div>
                    <template v-if="các_số.length === 0">—</template>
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
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Dự đoán (phần chục) từ năm trước [đầu · cuối]
                </th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Trúng / lượt mua</th>
              </tr>
              <tr>
                <td
                  :style="{
                    padding: '2px 14px 2px 0',
                    fontWeight: 'bold',
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  Tổng
                </td>
                <td :style="{ borderBottom: '1px solid currentColor' }"></td>
                <td :style="{ borderBottom: '1px solid currentColor' }"></td>
                <td :style="{ borderBottom: '1px solid currentColor' }"></td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ tổng_kết_gần_đây.trúng }}/{{ tổng_kết_gần_đây.lượt_mua }}
                </td>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dòng in dòng_gần_đây" :key="dòng.ngày">
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }}<template v-if="dòng.chưa_có"> (chưa có kết quả)</template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ tên_thứ(dòng.thời_điểm) }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="dòng.chưa_có">—</template>
                  <span
                    v-for="(mục, i) in dòng.kết_quả"
                    :key="i"
                    :style="{ marginRight: '10px' }"
                  >
                    {{ mục.đài }}
                    <span
                      :style="{
                        fontWeight: mục.trúng ? 'bold' : 'normal',
                        color: mục.trúng ? '#16a34a' : 'inherit',
                      }"
                      >{{ mục.số }}</span
                    >
                  </span>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', fontWeight: 'bold' }">
                  <template v-if="dòng.năm_trước.chi_tiết.length === 0">—</template>
                  <span
                    v-for="mục in dòng.năm_trước.chi_tiết"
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
                    {{ dòng.năm_trước.ngày }}</small
                  >
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="dòng.chưa_có">—</template>
                  <template v-else>{{ dòng.năm_trước.trúng }}/{{ dòng.năm_trước.lượt_mua }}</template>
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
