<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { LINK_CSV_XSMN_THEO_NĂM } from '@/constants/lote'
import { tách_csv } from '@/composables/loto'

// Dữ liệu CSV: Tỉnh | Ngày (DD/MM/YYYY) | Kết quả (18 số cách nhau bằng dấu cách)
const tất_cả_hàng = ref<string[][]>([]) // dữ liệu của mọi năm gộp lại
const năm_lọc = ref('') // '' = tất cả các năm
// Cách lấy "ngày năm trước" (option 0, 3 và 4): 'đúng_ngày' = cùng ngày/tháng; 'đúng_thứ' = lùi 364 ngày (52 tuần)
// nên cùng thứ trong tuần, lệch 1–2 ngày so với cùng ngày/tháng
const kiểu_năm_trước = ref<'đúng_ngày' | 'đúng_thứ'>('đúng_ngày')
const lấy_ngày_năm_trước = (ngày: string) =>
  kiểu_năm_trước.value === 'đúng_thứ'
    ? đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(ngày) - 364 * MILI_GIÂY_MỖI_NGÀY)
    : `${ngày.slice(0, 6)}${Number(ngày.slice(-4)) - 1}`
const đang_tải = ref(true)
const lỗi = ref('')

type Lựa_Chọn =
  | 'cần_mua'
  | 'chưa_ra'
  | 'số_theo_tuần'
  | 'giải_3_trùng_đuôi'
  | 'gần_đây'
  | 'dữ_liệu_gốc'
const lựa_chọn = ref<Lựa_Chọn>('cần_mua')
const sắp_xếp = ref<'số' | 'lâu_nhất'>('số')
// Kiểu xem của option 1: danh sách (bảng) hoặc lưới (5 thẻ, mỗi thẻ 2 hàng: số và số ngày chưa ra)
const kiểu_xem_chưa_ra = ref<'danh_sách' | 'lưới'>('danh_sách')
// Số vừa ra (chưa ra = 0) mà lần ra trước cách ≥ ngưỡng này thì coi là "lâu mới ra" và dự đoán số + 1.
// Mặc định đặt ở số lớn nhất hiện có (chỉ hiện số quay lại sau lâu nhất); sửa tay được.

const lấy_năm = (hàng: string[]) => hàng[1].slice(-4) // ngày dạng DD/MM/YYYY
const các_năm = computed(() => [...new Set(tất_cả_hàng.value.map(lấy_năm))].sort().reverse())
// Chọn một năm thì dữ liệu tính đến hết năm đó (vẫn gồm các năm trước để số ngày chưa ra liên tục qua năm mới)
const các_hàng_đến_năm = computed(() =>
  năm_lọc.value
    ? tất_cả_hàng.value.filter((hàng) => lấy_năm(hàng) <= năm_lọc.value)
    : tất_cả_hàng.value,
)
// Chỉ các dòng của năm đang chọn (dùng cho bảng dữ liệu gốc và đếm số lô)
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

type Dòng_Chưa_Ra = {
  số: string
  ngày_cuối: string // '' nếu chưa từng ra
  số_ngày_chưa_ra: number | null // 0 = ra trong ngày mới nhất; null = chưa từng ra
  quay_lại_sau: number | null // chỉ có khi số_ngày_chưa_ra = 0: lần ra liền trước đó cách bao nhiêu ngày
  số_lần: number // tổng số lô đã ra
  // Giải 8 (giải 2 chữ số): lần gần nhất số này ra ở giải 8 quay lại sau bao nhiêu ngày so với lần ra giải 8 liền trước
  giải_8_chưa_ra: number | null // số ngày chưa ra giải 8 tính đến ngày mới nhất; 0 = ra giải 8 ở ngày mới nhất; null = chưa từng ra giải 8
  giải_8_quay_lại_sau: number | null // null = chưa ra giải 8 đủ 2 lần
  giải_8_gần_nhất: string
  giải_8_trước_đó: string
}

// Với mỗi số 00-99: lần cuối ra là ngày nào, tính đến ngày mới nhất trong dữ liệu thì bao nhiêu ngày chưa ra
const ngày_mới_nhất = computed(() =>
  Math.max(...các_hàng_đến_năm.value.map((hàng) => đổi_ngày_thành_số(hàng[1]))),
)
// Số dự đoán = số + 1 (99 + 1 = 00), chỉ có ở 2 số có "quay lại sau" lớn nhất (bằng nhau thì lấy số nhỏ trước)
const số_dự_đoán = (dòng: Dòng_Chưa_Ra) =>
  hai_số_quay_lại_lớn_nhất.value.has(dòng.số)
    ? String((Number(dòng.số) + 1) % 100).padStart(2, '0')
    : ''
const các_số_chưa_ra = computed<Dòng_Chưa_Ra[]>(() => {
  const ngày_ra = new Map<string, Map<number, string>>() // số -> (thời điểm -> ngày DD/MM/YYYY)
  const lần = new Map<string, number>()
  const ngày_ra_giải_8 = new Map<string, Map<number, string>>() // số -> (thời điểm -> ngày) chỉ tính giải 8
  for (const hàng of các_hàng_đến_năm.value) {
    const thời_điểm = đổi_ngày_thành_số(hàng[1])
    const trong_năm = !năm_lọc.value || lấy_năm(hàng) === năm_lọc.value
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      if (giải.length === 2) {
        const bản_đồ_g8 = ngày_ra_giải_8.get(số)
        if (bản_đồ_g8) bản_đồ_g8.set(thời_điểm, hàng[1])
        else ngày_ra_giải_8.set(số, new Map([[thời_điểm, hàng[1]]]))
      }
      if (trong_năm) lần.set(số, (lần.get(số) ?? 0) + 1)
      const bản_đồ = ngày_ra.get(số)
      if (bản_đồ) bản_đồ.set(thời_điểm, hàng[1])
      else ngày_ra.set(số, new Map([[thời_điểm, hàng[1]]]))
    }
  }
  const danh_sách = Array.from({ length: 100 }, (_, i) => {
    const số = String(i).padStart(2, '0')
    const đã_sắp = [...(ngày_ra.get(số) ?? new Map<number, string>())].sort((a, b) => b[0] - a[0])
    const [gần_nhất, trước_đó] = đã_sắp
    const số_ngày_chưa_ra = gần_nhất
      ? Math.round((ngày_mới_nhất.value - gần_nhất[0]) / MILI_GIÂY_MỖI_NGÀY)
      : null
    const [g8_gần_nhất, g8_trước_đó] = [
      ...(ngày_ra_giải_8.get(số) ?? new Map<number, string>()),
    ].sort((a, b) => b[0] - a[0])
    return {
      giải_8_chưa_ra: g8_gần_nhất
        ? Math.round((ngày_mới_nhất.value - g8_gần_nhất[0]) / MILI_GIÂY_MỖI_NGÀY)
        : null,
      giải_8_quay_lại_sau:
        g8_gần_nhất && g8_trước_đó
          ? Math.round((g8_gần_nhất[0] - g8_trước_đó[0]) / MILI_GIÂY_MỖI_NGÀY)
          : null,
      giải_8_gần_nhất: g8_gần_nhất?.[1] ?? '',
      giải_8_trước_đó: g8_trước_đó?.[1] ?? '',
      số,
      ngày_cuối: gần_nhất?.[1] ?? '',
      số_ngày_chưa_ra,
      quay_lại_sau:
        số_ngày_chưa_ra === 0 && trước_đó
          ? Math.round((gần_nhất[0] - trước_đó[0]) / MILI_GIÂY_MỖI_NGÀY)
          : null,
      số_lần: lần.get(số) ?? 0,
    }
  })
  if (sắp_xếp.value === 'lâu_nhất') {
    danh_sách.sort(
      (a, b) =>
        (b.số_ngày_chưa_ra ?? Infinity) - (a.số_ngày_chưa_ra ?? Infinity) ||
        a.số.localeCompare(b.số),
    )
  }
  return danh_sách
})

// Lọc số vừa ra: 'vừa_ra' = số ra ở ngày mới nhất (bất kỳ giải nào), 'giải_8_vừa_ra' = số ra giải 8 ở ngày mới nhất
const lọc_vừa_ra = ref<'tất_cả' | 'vừa_ra' | 'giải_8_vừa_ra'>('tất_cả')
// Thống kê gần đây (chỉ tính N ngày quay gần nhất, bỏ lịch sử xa): mỗi số ra ở bao nhiêu % số ngày,
// trung bình bao nhiêu ngày ra 1 lần, và đang ra liên tiếp mấy ngày tính đến ngày mới nhất
const cửa_sổ_gần_đây = ref(30)
const thống_kê_gần_đây = computed(() => {
  const theo_ngày = new Map<number, Set<string>>() // thời điểm -> các số ra trong ngày đó
  for (const hàng of các_hàng_đến_năm.value) {
    const t = đổi_ngày_thành_số(hàng[1])
    const tập = theo_ngày.get(t) ?? new Set<string>()
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) tập.add(giải.slice(-2).padStart(2, '0'))
    theo_ngày.set(t, tập)
  }
  const các_ngày = [...theo_ngày.keys()].sort((a, b) => b - a).slice(0, cửa_sổ_gần_đây.value)
  const kết_quả = new Map<string, { ngày_ra: number; tỉ_lệ: number; cách: number | null; chuỗi: number }>()
  for (let i = 0; i < 100; i++) {
    const số = String(i).padStart(2, '0')
    const ngày_ra = các_ngày.filter((t) => theo_ngày.get(t)!.has(số)).length
    let chuỗi = 0
    while (chuỗi < các_ngày.length && theo_ngày.get(các_ngày[chuỗi])!.has(số)) chuỗi++
    kết_quả.set(số, {
      ngày_ra,
      tỉ_lệ: các_ngày.length ? (ngày_ra / các_ngày.length) * 100 : 0,
      cách: ngày_ra ? các_ngày.length / ngày_ra : null,
      chuỗi,
    })
  }
  return kết_quả
})

// Lưới: mỗi thẻ `số_cột_lưới` số liên tiếp (5/10/15/20), luôn xếp theo số. Ô rộng cố định theo số cột để thẻ cuối (khi 15) không bị giãn
const số_cột_lưới = ref(20)
const ô_lưới = computed(() => `0 0 ${100 / số_cột_lưới.value}%`)
const các_thẻ_chưa_ra = computed(() => {
  const theo_số = [...các_số_chưa_ra.value].sort((a, b) => a.số.localeCompare(b.số))
  const n = số_cột_lưới.value
  return Array.from({ length: Math.ceil(100 / n) }, (_, i) => theo_số.slice(i * n, i * n + n))
})
const các_số_chưa_ra_hiển_thị = computed(() =>
  lọc_vừa_ra.value === 'vừa_ra'
    ? các_số_chưa_ra.value.filter((dòng) => dòng.số_ngày_chưa_ra === 0)
    : lọc_vừa_ra.value === 'giải_8_vừa_ra'
      ? các_số_chưa_ra.value.filter((dòng) => dòng.giải_8_chưa_ra === 0)
      : các_số_chưa_ra.value,
)

// Số lô từng tháng của mỗi số (trong năm đang chọn), bấm vào số ở bảng thì xem
const các_số_đang_mở = ref<string[]>([])
const bật_tắt_số = (số: string) => {
  các_số_đang_mở.value = các_số_đang_mở.value.includes(số)
    ? các_số_đang_mở.value.filter((mục) => mục !== số)
    : [...các_số_đang_mở.value, số]
}
const lô_theo_tháng_của_số = computed(() => {
  const các_tháng = new Map<string, Map<string, number>>() // khóa "năm-tháng" -> (số -> số lô)
  for (const hàng of các_hàng.value) {
    const [, tháng, năm] = hàng[1].split('/')
    const khóa = `${năm}-${tháng}`
    const đếm = các_tháng.get(khóa) ?? new Map<string, number>()
    các_tháng.set(khóa, đếm)
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      đếm.set(số, (đếm.get(số) ?? 0) + 1)
    }
  }
  const đã_sắp = [...các_tháng].sort((a, b) => a[0].localeCompare(b[0]))
  return new Map(
    TẤT_CẢ_SỐ.map((số) => [
      số,
      đã_sắp.map(([khóa, đếm]) => ({
        nhãn: `Tháng ${khóa.slice(5)}/${khóa.slice(0, 4)}`,
        lô: đếm.get(số) ?? 0,
      })),
    ]),
  )
})

const hai_số_quay_lại_lớn_nhất = computed(
  () =>
    new Set(
      các_số_chưa_ra.value
        .filter((dòng) => dòng.quay_lại_sau !== null)
        .sort((a, b) => b.quay_lại_sau! - a.quay_lại_sau! || a.số.localeCompare(b.số))
        .slice(0, 2)
        .map((dòng) => dòng.số),
    ),
)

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

// Dò số cần mua với toàn bộ lô của ngày (3 đài = 54 lô, 4 đài = 72 lô): lấy đuôi dài nhất (6 -> 2 chữ số) của số
// trùng đuôi một lô nào đó; số_lô = số lô trùng đuôi đó
const MÀU_ĐUÔI_TRÚNG: Record<number, string> = {
  2: '#16a34a',
  3: '#2563eb',
  4: '#9333ea',
  5: '#ea580c',
  6: '#dc2626',
}
const dò_lô = (số: string, các_lô: string[]) => {
  for (let độ_dài = số.length; độ_dài >= 2; độ_dài--) {
    const đuôi = số.slice(-độ_dài)
    const số_lô = các_lô.filter((lô) => lô.endsWith(đuôi)).length
    if (số_lô > 0) return { đầu: số.slice(0, -độ_dài), đuôi, độ_dài, số_lô }
  }
  return { đầu: số, đuôi: '', độ_dài: 0, số_lô: 0 }
}
// Dòng "Hôm qua" và "Hôm kia" đã có kết quả thì dò (dòng "Hôm nay" cũng dò ngay khi có dữ liệu hôm nay); trúng = số lượng số (đã gộp trùng trong từng giải) trúng theo độ dài đuôi,
// lô = tổng số lô trùng của các số đó (cộng cả ×2, ×3)
const dò_một_ngày = (dòng: (typeof số_cần_mua.value)[number]) => {
  const các_lô = tất_cả_hàng.value
    .filter((hàng) => hàng[1] === dòng.ngày)
    .flatMap((hàng) => hàng[2].split(/\s+/).filter(Boolean))
  const đếm = new Map<number, number>()
  const đếm_lô = new Map<number, number>()
  for (const số of Object.values(dòng.mua).flat()) {
    const { độ_dài, số_lô } = dò_lô(số, các_lô)
    if (!độ_dài) continue
    đếm.set(độ_dài, (đếm.get(độ_dài) ?? 0) + 1)
    đếm_lô.set(độ_dài, (đếm_lô.get(độ_dài) ?? 0) + số_lô)
  }
  return { các_lô, trúng: [2, 3, 4, 5, 6].map((độ_dài) => ({
    độ_dài,
    số: đếm.get(độ_dài) ?? 0,
    lô: đếm_lô.get(độ_dài) ?? 0,
  })) }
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

// Lựa chọn 3: dựa vào NGÀY NĂM TRƯỚC (theo cách chọn "so năm trước"). Giải 3 của mọi đài vào ngày đó (3 đài = 6 số 5 chữ số,
// thứ 7 4 đài = 8 số): nếu có từ 2 số trở lên trùng 2 số cuối với nhau (ví dụ 16799 và 27899 cùng 99) thì ngày hôm nay được
// hiển thị, kèm 2 số cuối trùng và số lô của 2 số đó trong ngày hôm nay. Theo ô chọn năm (để trống = hết các năm)
type Dòng_Giải_3_Trùng_Đuôi = {
  ngày: string
  thời_điểm: number
  ngày_năm_trước: string
  chưa_có: boolean // ngày hôm nay chưa có kết quả
  số_đài: number // số đài hôm nay (chưa có kết quả thì ước tính: thứ 7 là 4, còn lại 3)
  tổng_lô: number // tổng số lô hôm nay trùng 2 số cuối các đuôi đã mua
  giải_3: { đài: string; số: string }[] // toàn bộ giải 3 của mọi đài ngày năm trước
  nhóm: { đuôi: string; các_số: { đài: string; số: string }[]; lô: number }[] // chỉ các đuôi trùng (rỗng = ngày không có trùng)
}
const dòng_giải_3_trùng_đuôi = computed(() => {
  const giải_3_theo_ngày = new Map<string, { đài: string; số: string }[]>()
  const đếm_theo_ngày = new Map<string, Map<string, number>>()
  const số_đài_theo_ngày = new Map<string, number>()
  for (const hàng of tất_cả_hàng.value) {
    số_đài_theo_ngày.set(hàng[1], (số_đài_theo_ngày.get(hàng[1]) ?? 0) + 1)
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const danh_sách = giải_3_theo_ngày.get(hàng[1]) ?? []
    for (const số of các_giải.filter((giải) => giải.length === 5).slice(2, 4)) {
      danh_sách.push({ đài: hàng[0], số })
    }
    giải_3_theo_ngày.set(hàng[1], danh_sách)
    const đếm = đếm_theo_ngày.get(hàng[1]) ?? new Map<string, number>()
    for (const giải of các_giải) {
      if (giải.length < 2) continue
      đếm.set(giải.slice(-2), (đếm.get(giải.slice(-2)) ?? 0) + 1)
    }
    đếm_theo_ngày.set(hàng[1], đếm)
  }
  const dựng = (ngày: string): Dòng_Giải_3_Trùng_Đuôi | null => {
    const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
    const theo_đuôi = new Map<string, { đài: string; số: string }[]>()
    for (const mục of giải_3_theo_ngày.get(ngày_năm_trước) ?? []) {
      theo_đuôi.set(mục.số.slice(-2), [...(theo_đuôi.get(mục.số.slice(-2)) ?? []), mục])
    }
    const đếm = đếm_theo_ngày.get(ngày)
    const nhóm = [...theo_đuôi]
      .filter(([, các_số]) => các_số.length >= 2)
      .map(([đuôi, các_số]) => ({ đuôi, các_số, lô: đếm?.get(đuôi) ?? 0 }))
      .sort((x, y) => x.đuôi.localeCompare(y.đuôi))
    const giải_3 = giải_3_theo_ngày.get(ngày_năm_trước) ?? []
    if (giải_3.length === 0 || nhóm.length === 0) return null // chỉ hiển thị ngày có từ 2 số giải 3 trùng 2 số cuối
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const số_đài = số_đài_theo_ngày.get(ngày) ?? (new Date(thời_điểm).getUTCDay() === 6 ? 4 : 3)
    const tổng_lô = nhóm.reduce((t, mục) => t + mục.lô, 0)
    return {
      ngày,
      thời_điểm,
      ngày_năm_trước,
      chưa_có: !đếm,
      số_đài,
      tổng_lô,
      giải_3,
      nhóm,
    }
  }
  const các_ngày = new Set<string>(tất_cả_hàng.value.map((hàng) => hàng[1]))
  // từ hôm nay đến hết năm nay: các ngày chưa có kết quả vẫn hiển thị (nếu thỏa điều kiện) để biết số cần chú ý
  const hôm_nay = lấy_hôm_nay()
  const cuối_năm = Date.UTC(new Date(hôm_nay).getUTCFullYear(), 11, 31)
  for (let thời_điểm = hôm_nay; thời_điểm <= cuối_năm; thời_điểm += MILI_GIÂY_MỖI_NGÀY) {
    các_ngày.add(đổi_thời_điểm_thành_ngày(thời_điểm))
  }
  const tất_cả = [...các_ngày]
    .map(dựng)
    .filter((dòng): dòng is Dòng_Giải_3_Trùng_Đuôi => dòng !== null)
    .sort((x, y) => x.thời_điểm - y.thời_điểm)
  return tất_cả
    .filter((dòng) => !năm_lọc.value || dòng.ngày.slice(-4) === năm_lọc.value)
    .sort((x, y) => y.thời_điểm - x.thời_điểm)
})
// Mỗi đuôi trùng của từng ngày: tính đến hôm trước đã bao nhiêu ngày chưa ra (2 số cuối của 18 số, mọi đài; 0 = hôm
// trước có ra). Ngày chưa có kết quả tính theo dữ liệu đã có
const gan_giải_3_trùng_đuôi = computed(() => {
  const ra_theo_ngày = new Map<number, Set<string>>()
  for (const hàng of tất_cả_hàng.value) {
    const lúc = đổi_ngày_thành_số(hàng[1])
    const tập = ra_theo_ngày.get(lúc) ?? new Set<string>()
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) if (giải.length >= 2) tập.add(giải.slice(-2))
    ra_theo_ngày.set(lúc, tập)
  }
  const cần = new Map<number, string[]>() // ngày -> các đuôi cần tính
  for (const dòng of dòng_giải_3_trùng_đuôi.value) {
    cần.set(dòng.thời_điểm, dòng.nhóm.map((nhóm) => nhóm.đuôi))
  }
  const lần_cuối = new Map<string, number>()
  const kết_quả = new Map<string, { chưa_ra: number }>()
  const ghi = (lúc: number) => {
    for (const đuôi of cần.get(lúc) ?? []) {
      const cuối = lần_cuối.get(đuôi)
      if (cuối === undefined) continue
      const chưa_ra = Math.round((lúc - cuối) / MILI_GIÂY_MỖI_NGÀY) - 1
      kết_quả.set(`${đổi_thời_điểm_thành_ngày(lúc)}|${đuôi}`, { chưa_ra })
    }
  }
  for (const lúc of [...ra_theo_ngày.keys()].sort((a, b) => a - b)) {
    ghi(lúc)
    for (const số of ra_theo_ngày.get(lúc)!) lần_cuối.set(số, lúc)
  }
  // các ngày chưa có kết quả (hôm nay về sau)
  for (const lúc of cần.keys()) if (!ra_theo_ngày.has(lúc)) ghi(lúc)
  return kết_quả
})
const giải_3_trùng_đuôi_theo_năm = computed(() => {
  const theo_năm = new Map<string, Dòng_Giải_3_Trùng_Đuôi[]>()
  for (const dòng of dòng_giải_3_trùng_đuôi.value) {
    const năm = dòng.ngày.slice(-4)
    theo_năm.set(năm, [...(theo_năm.get(năm) ?? []), dòng])
  }
  return [...theo_năm]
    .map(([năm, các_dòng]) => {
      const đã_có = các_dòng.filter((dòng) => !dòng.chưa_có && dòng.nhóm.length > 0)
      const lô = đã_có.reduce((t, dòng) => t + dòng.tổng_lô, 0)
      return {
        năm,
        số_ngày: các_dòng.length,
        số_ngày_có_trùng: các_dòng.filter((dòng) => dòng.nhóm.length > 0).length,
        số_ngày_trúng: đã_có.filter((dòng) => dòng.tổng_lô > 0).length,
        lô,
        các_dòng,
      }
    })
    .sort((x, y) => y.năm.localeCompare(x.năm))
})

// Lựa chọn 2: số đang xem, chọn từ 00 đến 99 (không lưu lại)
const số_đang_xem_theo_tuần = ref('00')

// Bảng của số đang xem: mỗi dòng 1 tuần (bắt đầu từ chủ nhật, mới nhất trước), mỗi cột 1 ngày, ô = số lô của số đó
// trong ngày (cộng các đài). Ngày không có dữ liệu (đầu/cuối dữ liệu, tuần chưa trôi qua) hiện null.
const TÊN_NGÀY_TRONG_TUẦN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
type Dòng_Tuần = {
  nhãn: string
  các_ngày: ({ lô: number } | null)[]
  tổng: number
}
const các_dòng_số_theo_tuần = computed<Dòng_Tuần[]>(() => {
  const số = số_đang_xem_theo_tuần.value
  const lô_theo_ngày = new Map<number, number>() // thời điểm (UTC) -> số lô; có khóa = ngày có dữ liệu
  for (const hàng of các_hàng.value) {
    const thời_điểm = đổi_ngày_thành_số(hàng[1])
    let lô = lô_theo_ngày.get(thời_điểm) ?? 0
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.slice(-2).padStart(2, '0') === số) lô++
    }
    lô_theo_ngày.set(thời_điểm, lô)
  }
  const đầu_tuần_có_dữ_liệu = new Set<number>()
  for (const thời_điểm of lô_theo_ngày.keys()) {
    đầu_tuần_có_dữ_liệu.add(thời_điểm - new Date(thời_điểm).getUTCDay() * MILI_GIÂY_MỖI_NGÀY)
  }
  return [...đầu_tuần_có_dữ_liệu]
    .sort((a, b) => b - a)
    .map((đầu_tuần) => {
      const các_ngày = Array.from({ length: 7 }, (_, i) => {
        const thời_điểm = đầu_tuần + i * MILI_GIÂY_MỖI_NGÀY
        const lô = lô_theo_ngày.get(thời_điểm)
        if (lô === undefined) return null
        return { lô }
      })
      return {
        nhãn: `${đổi_thời_điểm_thành_ngày(đầu_tuần).slice(0, 5)} – ${đổi_thời_điểm_thành_ngày(đầu_tuần + 6 * MILI_GIÂY_MỖI_NGÀY).slice(0, 5)}/${đổi_thời_điểm_thành_ngày(đầu_tuần + 6 * MILI_GIÂY_MỖI_NGÀY).slice(-4)}`,
        các_ngày,
        tổng: các_ngày.reduce((t, ngày) => t + (ngày?.lô ?? 0), 0),
      }
    })
})

// Tổng lô theo từng thứ (CN, T2 … T7) cộng qua mọi tuần đang hiển thị, để đặt ở dòng tổng trên header
const tổng_theo_thứ_của_tuần = computed(() =>
  Array.from({ length: 7 }, (_, vị_trí) =>
    các_dòng_số_theo_tuần.value.reduce(
      (t, dòng) => ({ lô: t.lô + (dòng.các_ngày[vị_trí]?.lô ?? 0) }),
      { lô: 0 },
    ),
  ),
)
const tổng_số_theo_tuần = computed(() =>
  các_dòng_số_theo_tuần.value.reduce((t, dòng) => ({ lô: t.lô + dòng.tổng }), { lô: 0 }),
)

// Mỗi số từ 00 đến 99: mỗi lần số đó ra, ngày hôm sau có ra nữa không
const TẤT_CẢ_SỐ = Array.from({ length: 100 }, (_, i) => hai_chữ_số(i))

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

// Lựa chọn 4: dự đoán phần chục (hoặc số) của giải 8 và 2 số cuối giải đặc biệt bằng dữ liệu GẦN ĐÂY thay vì năm trước
// (lựa chọn 9 cũ, đã xóa, lấy từ năm trước nên thường ra 5–7 phần chục, quá nhiều). Mỗi ngày chỉ dùng các kỳ TRƯỚC ngày đó, chọn đúng K
// mục theo cách chọn:
// 'hay_ra' = ra nhiều nhất trong N kỳ gần nhất (bằng nhau thì mục ra gần hơn trước, rồi mục nhỏ hơn)
// 'lâu_chưa_ra' = lâu chưa ra nhất (đếm số kỳ từ lần ra cuối, xét toàn bộ dữ liệu trước đó; N không dùng)
// 'cùng_thứ' = chỉ tính các kỳ cùng thứ với ngày dự đoán (đài quay theo thứ nên mỗi thứ có bộ đài riêng)
type Chế_Độ_Gần_Đây = 'phần_chục' | 'số'
const chế_độ_gần_đây = ref<Chế_Độ_Gần_Đây>('phần_chục')
const cách_chọn_gần_đây = ref<'hay_ra' | 'lâu_chưa_ra'>('hay_ra')
const SỐ_KỲ_GẦN_ĐÂY = [1, 2, 3, 4, 5, 7, 10, 12, 24, 36]
const số_kỳ_gần_đây = ref(10)
const cùng_thứ_gần_đây = ref(false)
const giải_gần_đây = ref<'cả_hai' | 'giải_8' | 'đặc_biệt'>('cả_hai')
const SỐ_MỤC_CHỤC = [1, 2, 3, 4]
const SỐ_MỤC_SỐ = [2, 3, 5, 10, 15, 20]
const số_chục_gần_đây = ref(2)
const số_số_gần_đây = ref(5)
const thứ_lọc_gần_đây = ref<'' | number>('')
// Các dòng đang mở danh sách từng kỳ trong cột "Kỳ đã xét" (bấm để mở/đóng)
const các_dòng_gần_đây_đang_mở = ref<string[]>([])
const bật_tắt_dòng_gần_đây = (ngày: string) => {
  các_dòng_gần_đây_đang_mở.value = các_dòng_gần_đây_đang_mở.value.includes(ngày)
    ? các_dòng_gần_đây_đang_mở.value.filter((mục) => mục !== ngày)
    : [...các_dòng_gần_đây_đang_mở.value, ngày]
}
// Tô màu một mục trong cột "Kỳ đã xét" theo kết quả của ngày dự đoán: xanh = trùng kết quả hôm đó (có ra), còn lại giữ
// màu chữ bình thường
const màu_mục_gần_đây = (dòng: { mục_ra: number[] }, mục: number) =>
  dòng.mục_ra.includes(mục) ? '#16a34a' : 'inherit'
const nhãn_mục_gần_đây = (mục: number) =>
  chế_độ_gần_đây.value === 'số' ? hai_chữ_số(mục) : mục === 0 ? '00' : `${mục}x`
type Dòng_Gần_Đây = {
  ngày: string
  thời_điểm: number
  chưa_có: boolean
  số_kỳ_dùng: number // số kỳ trước đó thực sự có để dự đoán
  // Cột "Kỳ đã xét": khoảng kỳ dùng để đếm (chỉ khi 'hay_ra'), thứ hạng đầy đủ (phần chục: cả 10; số: 20 số đầu) và
  // từng kỳ (mới nhất trước) với các số gom theo phần chục/số, nhóm nhiều số nhất trước
  kỳ_đã_xét: { từ: string; đến: string } | null
  xếp_hạng: { mục: number; điểm: number }[]
  mục_ra: number[] // các mục (phần chục hoặc số) có ra hôm đó, để tô màu cột "Kỳ đã xét"
  các_kỳ: { ngày: string; nhóm: { mục: number; các_số: string[] }[] }[]
  // các mục được chọn (phần chục 0–9 hoặc số 0–99) kèm điểm (số lần ra hoặc số kỳ chưa ra) và có trúng không
  // số_con = số kết quả hôm đó rơi vào mục này
  dự_đoán: { mục: number; điểm: number; trúng: boolean; số_con: number }[]
  kết_quả: { đài: string; số: string; trúng: boolean }[] // giải 8 / đặc biệt (2 số cuối) hôm đó theo từng đài
  trúng: number // số kết quả rơi vào dự đoán
  lượt_mua: number // 1 lượt = 1 số ở 1 giải của 1 đài (phần chục = mua cả 10 số)
  // Dự đoán phần chục từ năm trước (chuyển từ lựa chọn 9 cũ): phần chục của giải 8 (đầu) và 2 số cuối giải đặc biệt (cuối)
  // của mọi đài vào ngày năm trước, theo thứ tự xuất hiện; số_lần = bao nhiêu số năm trước thuộc phần chục đó; trúng =
  // hôm nay giải 8 hoặc giải đặc biệt của đài nào đó rơi vào phần chục đó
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
  const theo_số = chế_độ_gần_đây.value === 'số'
  const k = theo_số ? số_số_gần_đây.value : số_chục_gần_đây.value
  const số_mục = theo_số ? 100 : 10
  const chỉ_số = (số: string) => (theo_số ? Number(số) : Math.floor(Number(số) / 10))
  const giải = giải_gần_đây.value
  const số_giải = giải === 'cả_hai' ? 2 : 1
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
  // các mục đã ra của từng kỳ, theo thứ tự thời gian tăng dần
  const các_lúc = [...theo_lúc.keys()].sort((a, b) => a - b)
  const mục_theo_lúc = new Map(
    các_lúc.map((lúc) => [lúc, theo_lúc.get(lúc)!.flatMap(lấy_số).map(chỉ_số)]),
  )
  const dựng = (lúc: number): Dòng_Gần_Đây => {
    const thứ = new Date(lúc).getUTCDay()
    const trước = các_lúc.filter(
      (l) => l < lúc && (!cùng_thứ_gần_đây.value || new Date(l).getUTCDay() === thứ),
    )
    // số kỳ từ lần ra cuối (0 = ra ở kỳ liền trước); chưa từng ra = số kỳ có
    const lâu = new Array<number>(số_mục).fill(trước.length)
    const đã_thấy = new Set<number>()
    for (let i = trước.length - 1; i >= 0 && đã_thấy.size < số_mục; i--) {
      for (const mục of mục_theo_lúc.get(trước[i])!) {
        if (đã_thấy.has(mục)) continue
        đã_thấy.add(mục)
        lâu[mục] = trước.length - 1 - i
      }
    }
    const cửa_sổ = trước.slice(-số_kỳ_gần_đây.value)
    const đếm = new Array<number>(số_mục).fill(0)
    for (const l of cửa_sổ) for (const mục of mục_theo_lúc.get(l)!) đếm[mục]++
    const các_mục = Array.from({ length: số_mục }, (_, mục) => mục)
    const xếp =
      cách_chọn_gần_đây.value === 'hay_ra'
        ? các_mục
            .filter((mục) => đếm[mục] > 0)
            .sort((a, b) => đếm[b] - đếm[a] || lâu[a] - lâu[b] || a - b)
            .map((mục) => ({ mục, điểm: đếm[mục] }))
        : các_mục.sort((a, b) => lâu[b] - lâu[a] || a - b).map((mục) => ({ mục, điểm: lâu[mục] }))
    const chọn = trước.length === 0 ? [] : xếp.slice(0, k)
    const tập_chọn = new Set(chọn.map((mục) => mục.mục))
    // thứ hạng đầy đủ để kiểm tra: 'hay_ra' gồm cả mục 0 lần (phần chục), 'lâu_chưa_ra' theo số kỳ chưa ra
    const xếp_hạng =
      trước.length === 0
        ? []
        : cách_chọn_gần_đây.value === 'hay_ra'
          ? (theo_số
              ? xếp
              : [...các_mục]
                  .sort((a, b) => đếm[b] - đếm[a] || lâu[a] - lâu[b] || a - b)
                  .map((mục) => ({ mục, điểm: đếm[mục] }))
            ).slice(0, theo_số ? 20 : 10)
          : xếp.slice(0, theo_số ? 20 : 10)
    const các_kỳ =
      cách_chọn_gần_đây.value === 'hay_ra'
        ? [...cửa_sổ].reverse().map((l) => {
            const theo_mục = new Map<number, string[]>()
            for (const mục of theo_lúc.get(l)!) {
              for (const số of lấy_số(mục)) {
                const khóa = chỉ_số(số)
                theo_mục.set(khóa, [...(theo_mục.get(khóa) ?? []), số])
              }
            }
            return {
              ngày: đổi_thời_điểm_thành_ngày(l),
              nhóm: [...theo_mục.entries()]
                .map(([mục, các_số]) => ({ mục, các_số }))
                .sort((a, b) => b.các_số.length - a.các_số.length || a.mục - b.mục),
            }
          })
        : []
    const các_đài = theo_lúc.get(lúc) ?? []
    const kết_quả = các_đài.flatMap((mục) =>
      lấy_số(mục).map((số) => ({ đài: mục.đài, số, trúng: tập_chọn.has(chỉ_số(số)) })),
    )
    const mục_ra = new Set(kết_quả.map((mục) => chỉ_số(mục.số)))
    // dự đoán phần chục từ năm trước: luôn dùng cả giải 8 và giải đặc biệt, không theo ô chọn giải
    const ngày_năm_trước = lấy_ngày_năm_trước(đổi_thời_điểm_thành_ngày(lúc))
    const theo_chục = new Map<number, { số_lần: number; đầu: string[]; cuối: string[] }>()
    for (const mục of theo_lúc.get(đổi_ngày_thành_số(ngày_năm_trước)) ?? []) {
      for (const [số, vị_trí] of [
        [mục.giải_8, 'đầu'],
        [mục.đặc_biệt, 'cuối'],
      ] as const) {
        if (số === '') continue
        const chục = Math.floor(Number(số) / 10)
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
        .map((số) => Math.floor(Number(số) / 10)),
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
      số_kỳ_dùng: cách_chọn_gần_đây.value === 'hay_ra' ? cửa_sổ.length : trước.length,
      kỳ_đã_xét:
        cách_chọn_gần_đây.value === 'hay_ra' && cửa_sổ.length > 0
          ? {
              từ: đổi_thời_điểm_thành_ngày(cửa_sổ[0]),
              đến: đổi_thời_điểm_thành_ngày(cửa_sổ[cửa_sổ.length - 1]),
            }
          : null,
      xếp_hạng,
      mục_ra: [...mục_ra],
      các_kỳ,
      dự_đoán: chọn.map((mục) => ({
        ...mục,
        trúng: mục_ra.has(mục.mục),
        số_con: kết_quả.filter((kq) => chỉ_số(kq.số) === mục.mục).length,
      })),
      kết_quả,
      trúng: kết_quả.filter((mục) => mục.trúng).length,
      lượt_mua: chọn.length * (theo_số ? 1 : 10) * các_đài.length * số_giải,
      năm_trước: {
        ngày: ngày_năm_trước,
        chi_tiết: chi_tiết_năm_trước,
        trúng: các_đài
          .flatMap((mục) => [mục.giải_8, mục.đặc_biệt])
          .filter((số) => số !== '' && chục_chọn_năm_trước.has(Math.floor(Number(số) / 10)))
          .length,
        lượt_mua: chục_chọn_năm_trước.size * 10 * các_đài.length * 2,
      },
    }
  }
  const đúng_lọc = (lúc: number) =>
    (!năm_lọc.value || đổi_thời_điểm_thành_ngày(lúc).slice(-4) === năm_lọc.value) &&
    (thứ_lọc_gần_đây.value === '' || new Date(lúc).getUTCDay() === thứ_lọc_gần_đây.value)
  const các_ngày_xem = các_lúc.filter(đúng_lọc)
  // thêm hôm nay và ngày mai (chưa có kết quả) để xem dự đoán trước
  const hôm_nay = lấy_hôm_nay()
  for (const lúc of [hôm_nay, hôm_nay + MILI_GIÂY_MỖI_NGÀY]) {
    if (!theo_lúc.has(lúc) && đúng_lọc(lúc)) các_ngày_xem.push(lúc)
  }
  return các_ngày_xem.map(dựng).sort((a, b) => b.thời_điểm - a.thời_điểm)
})
// Tổng kết trên các ngày đã có kết quả, so với chọn ngẫu nhiên (K mục trên 10 phần chục / 100 số)
const tổng_kết_gần_đây = computed(() => {
  const các_dòng = dòng_gần_đây.value.filter((dòng) => !dòng.chưa_có && dòng.dự_đoán.length > 0)
  const tổng_kết_quả = các_dòng.reduce((t, dòng) => t + dòng.kết_quả.length, 0)
  const trúng = các_dòng.reduce((t, dòng) => t + dòng.trúng, 0)
  const k = chế_độ_gần_đây.value === 'số' ? số_số_gần_đây.value : số_chục_gần_đây.value
  const số_mục = chế_độ_gần_đây.value === 'số' ? 100 : 10
  return {
    số_ngày: các_dòng.length,
    số_ngày_trúng: các_dòng.filter((dòng) => dòng.trúng > 0).length,
    tổng_kết_quả,
    trúng,
    tỉ_lệ: tổng_kết_quả ? (trúng / tổng_kết_quả) * 100 : 0,
    ngẫu_nhiên: (k / số_mục) * 100,
    lượt_mua: các_dòng.reduce((t, dòng) => t + dòng.lượt_mua, 0),
    // Theo vị trí trong cột "Dự đoán" (vị trí 1 = mục điểm cao nhất): tổng số con rơi vào mục ở vị trí đó và số ngày
    // mục đó có ra, để xem vị trí nào ra nhiều hơn
    theo_vị_trí: Array.from({ length: k }, (_, i) => {
      const có = các_dòng.filter((dòng) => dòng.dự_đoán[i])
      return {
        vị_trí: i + 1,
        số_con: có.reduce((t, dòng) => t + dòng.dự_đoán[i].số_con, 0),
        số_ngày: có.length,
        số_ngày_ra: có.filter((dòng) => dòng.dự_đoán[i].trúng).length,
      }
    }),
    // cột dự đoán từ năm trước (mọi ngày đã có kết quả)
    năm_trước: dòng_gần_đây.value
      .filter((dòng) => !dòng.chưa_có)
      .reduce(
        (t, dòng) => ({
          trúng: t.trúng + dòng.năm_trước.trúng,
          lượt_mua: t.lượt_mua + dòng.năm_trước.lượt_mua,
        }),
        { trúng: 0, lượt_mua: 0 },
      ),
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
          <option value="cần_mua">
            0. Số cần mua: giải 8, giải 7, giải đặc biệt (hôm nay, ngày mai, ngày mốt)
          </option>
          <option value="chưa_ra">1. Từ 00 đến 99 bao lâu rồi chưa ra</option>
          <option value="số_theo_tuần">2. Một số theo tuần: số lô mỗi ngày</option>
          <option value="giải_3_trùng_đuôi">
            3. Giải 3 năm trước có từ 2 số trùng 2 số cuối (3 đài = 6 số giải 3)
          </option>
          <option value="gần_đây">
            4. Dự đoán bằng dữ liệu gần đây: phần chục hoặc số giải 8 và giải đặc biệt
          </option>
          <option value="dữ_liệu_gốc">Dữ liệu gốc</option>
        </select>
        năm
        <select v-model="năm_lọc">
          <option value="">tất cả</option>
          <option v-for="năm in các_năm" :key="năm" :value="năm">{{ năm }}</option>
        </select>
        <template
          v-if="['cần_mua', 'giải_3_trùng_đuôi', 'gần_đây'].includes(lựa_chọn)"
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
              <tr
                v-for="ngày in số_cần_mua"
                :key="ngày.nhãn"
                :style="{ borderTop: '1px solid currentColor' }"
              >
                <td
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
                    <div v-if="kết_quả.các_lô.length === 0">chưa có kết quả để dò</div>
                    <template v-else>
                      <div>dò {{ kết_quả.các_lô.length }} lô, số trúng:</div>
                      <div
                        v-for="mục in kết_quả.trúng"
                        :key="mục.độ_dài"
                        :style="{ color: MÀU_ĐUÔI_TRÚNG[mục.độ_dài] }"
                      >
                        {{ mục.độ_dài }} số cuối: <b>{{ mục.số }} - {{ mục.lô }}</b>
                      </div>
                    </template>
                  </template>
                </td>
                <td :style="{ padding: '4px 12px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ ngày.ngày_năm_trước }}
                  ({{ tên_thứ(đổi_ngày_thành_số(ngày.ngày_năm_trước)) }})
                </td>
                <template v-if="ngày.các_đài.length === 0">
                  <td colspan="9" :style="{ padding: '4px 12px', verticalAlign: 'top' }">
                    Chưa có dữ liệu ngày {{ ngày.ngày_năm_trước }}
                  </td>
                </template>
                <template v-else>
                  <td
                    v-for="(các_số, i) in [
                      ngày.mua.giải_8,
                      ngày.mua.giải_7,
                      ngày.mua.giải_6,
                      ngày.mua.giải_5,
                      ngày.mua.giải_4,
                      ngày.mua.giải_3,
                      ngày.mua.giải_2,
                      ngày.mua.giải_1,
                      ngày.mua.đặc_biệt,
                    ]"
                    :key="i"
                    :style="{ padding: '4px 12px', fontWeight: 'bold', verticalAlign: 'top' }"
                  >
                    <!-- mỗi số 1 dòng để bảng không quá rộng -->
                    <div v-for="số in các_số" :key="số">
                      <template
                        v-for="dò in [
                          dò_lô(số, dò_theo_dòng.get(ngày.nhãn)?.các_lô ?? []),
                        ]"
                        :key="dò.đuôi"
                      >
                        {{ dò.đầu
                        }}<span
                          v-if="dò.đuôi"
                          :style="{
                            color: '#ffffff',
                            background: MÀU_ĐUÔI_TRÚNG[dò.độ_dài],
                            borderRadius: '3px',
                          }"
                          >{{ dò.đuôi }}</span
                        ><small v-if="dò.số_lô > 1">×{{ dò.số_lô }}</small>
                      </template>
                    </div>
                    <template v-if="các_số.length === 0">—</template>
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'chưa_ra'">
        <div :style="{ marginTop: '6px' }">
          tính đến {{ new Date(ngày_mới_nhất).toLocaleDateString('vi-VN', { timeZone: 'UTC' }) }},
          xem theo kiểu
          <select v-model="kiểu_xem_chưa_ra">
            <option value="danh_sách">danh sách</option>
            <option value="lưới">lâu rồi chưa ra (lưới)</option>
          </select>
          <template v-if="kiểu_xem_chưa_ra === 'lưới'">
            , mỗi thẻ
            <select v-model.number="số_cột_lưới">
              <option v-for="n in [5, 10, 15, 20]" :key="n" :value="n">{{ n }}</option>
            </select>
            số, thống kê
            <select v-model.number="cửa_sổ_gần_đây">
              <option v-for="n in [7, 10, 14, 20, 30, 45, 60, 90]" :key="n" :value="n">
                {{ n }}
              </option>
            </select>
            ngày gần nhất
          </template>
          <template v-if="kiểu_xem_chưa_ra === 'danh_sách'">
            , xếp theo
            <select v-model="sắp_xếp">
              <option value="số">số (00 → 99)</option>
              <option value="lâu_nhất">lâu chưa ra nhất</option>
            </select>
            , lọc
            <select v-model="lọc_vừa_ra">
              <option value="tất_cả">tất cả các số</option>
              <option value="vừa_ra">số vừa ra (ngày mới nhất)</option>
              <option value="giải_8_vừa_ra">số vừa ra giải 8</option>
            </select>
            <template v-if="lọc_vừa_ra !== 'tất_cả'"
              >({{ các_số_chưa_ra_hiển_thị.length }} số)</template
            >
          </template>
        </div>
        <div
          v-if="kiểu_xem_chưa_ra === 'lưới'"
          :style="{ marginTop: '8px', fontFamily: 'monospace' }"
        >
          <div
            v-for="(thẻ, chỉ_số) in các_thẻ_chưa_ra"
            :key="chỉ_số"
            :style="{
              border: '1px solid #d1d5db',
              borderRadius: '8px',
              padding: '8px',
              marginBottom: '10px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
            }"
          >
            <div :style="{ display: 'flex' }">
              <div
                v-for="dòng in thẻ"
                :key="dòng.số"
                :style="{ flex: ô_lưới, minWidth: 0, textAlign: 'center', fontWeight: 'bold' }"
              >
                {{ dòng.số }}
              </div>
            </div>
            <div
              :style="{
                display: 'flex',
                marginTop: '4px',
                borderTop: '1px solid #e5e7eb',
                paddingTop: '4px',
              }"
            >
              <div
                v-for="dòng in thẻ"
                :key="dòng.số"
                :style="{
                  flex: ô_lưới,
                  minWidth: 0,
                  textAlign: 'center',
                  color: dòng.số_ngày_chưa_ra === 0 ? '#16a34a' : undefined,
                }"
              >
                {{ dòng.số_ngày_chưa_ra === null ? '—' : dòng.số_ngày_chưa_ra }}
              </div>
            </div>
            <div
              :style="{
                display: 'flex',
                marginTop: '4px',
                borderTop: '1px solid #e5e7eb',
                paddingTop: '4px',
              }"
              title="% số ngày có ra trong khoảng thống kê"
            >
              <div
                v-for="dòng in thẻ"
                :key="dòng.số"
                :style="{
                  flex: ô_lưới,
                  minWidth: 0,
                  textAlign: 'center',
                  fontWeight: thống_kê_gần_đây.get(dòng.số)!.tỉ_lệ >= 60 ? 'bold' : undefined,
                  color:
                    thống_kê_gần_đây.get(dòng.số)!.tỉ_lệ >= 60
                      ? '#dc2626'
                      : thống_kê_gần_đây.get(dòng.số)!.tỉ_lệ >= 50
                        ? '#ea580c'
                        : undefined,
                }"
              >
                {{ Math.round(thống_kê_gần_đây.get(dòng.số)!.tỉ_lệ) }}%
              </div>
            </div>
            <div
              :style="{ display: 'flex', marginTop: '2px', fontSize: '15px', opacity: 0.85 }"
              title="Trung bình bao nhiêu ngày ra 1 lần"
            >
              <div
                v-for="dòng in thẻ"
                :key="dòng.số"
                :style="{ flex: ô_lưới, minWidth: 0, textAlign: 'center' }"
              >
                {{
                  thống_kê_gần_đây.get(dòng.số)!.cách === null
                    ? '—'
                    : `~${Number(thống_kê_gần_đây.get(dòng.số)!.cách!.toFixed(1))}`
                }}
              </div>
            </div>
            <div
              :style="{ display: 'flex', marginTop: '2px', fontSize: '15px' }"
              title="Đang ra liên tiếp mấy ngày (tính đến ngày mới nhất)"
            >
              <div
                v-for="dòng in thẻ"
                :key="dòng.số"
                :style="{
                  flex: ô_lưới,
                  minWidth: 0,
                  textAlign: 'center',
                  color: '#16a34a',
                  fontWeight: 'bold',
                }"
              >
                {{ thống_kê_gần_đây.get(dòng.số)!.chuỗi >= 2 ? `×${thống_kê_gần_đây.get(dòng.số)!.chuỗi}` : '' }}
              </div>
            </div>
          </div>
        </div>
        <table
          v-else
          :style="{
            marginTop: '8px',
            borderCollapse: 'collapse',
            fontFamily: 'monospace',
            fontSize: '18px',
          }"
        >
          <thead>
            <tr>
              <th :style="{ textAlign: 'center', padding: '2px 14px 2px 0' }">Số</th>
              <th :style="{ textAlign: 'right', padding: '2px 14px' }">Chưa ra (ngày)</th>
              <th :style="{ textAlign: 'left', padding: '2px 14px' }">Lần cuối ra</th>
              <th :style="{ textAlign: 'right', padding: '2px 14px' }">Quay lại sau (ngày)</th>
              <th :style="{ textAlign: 'center', padding: '2px 14px' }">Dự đoán (+1)</th>
              <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Tổng lô</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="dòng in các_số_chưa_ra_hiển_thị" :key="dòng.số">
            <tr
              :style="{ cursor: 'pointer' }"
              title="Bấm để xem số lô từng tháng"
              @click="bật_tắt_số(dòng.số)"
            >
              <td :style="{ textAlign: 'center', padding: '2px 14px 2px 0', fontWeight: 'bold' }">
                {{ các_số_đang_mở.includes(dòng.số) ? '▾' : '▸' }} {{ dòng.số }}
              </td>
              <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                {{ dòng.số_ngày_chưa_ra === null ? '—' : dòng.số_ngày_chưa_ra }}
              </td>
              <td :style="{ padding: '2px 14px' }">{{ dòng.ngày_cuối || 'chưa từng ra' }}</td>
              <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                {{ dòng.quay_lại_sau ?? '' }}
              </td>
              <td :style="{ textAlign: 'center', padding: '2px 14px', fontWeight: 'bold' }">
                {{ số_dự_đoán(dòng) }}
              </td>
              <td :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">{{ dòng.số_lần }}</td>
            </tr>
              <template v-if="các_số_đang_mở.includes(dòng.số)">
                <tr
                  v-for="tháng in lô_theo_tháng_của_số.get(dòng.số)"
                  :key="tháng.nhãn"
                  :style="{ opacity: 0.8 }"
                >
                  <td colspan="5" :style="{ padding: '2px 14px 2px 24px' }">{{ tháng.nhãn }}</td>
                  <td :style="{ textAlign: 'right', padding: '2px 0 2px 14px', fontWeight: 'bold' }">
                    {{ tháng.lô }}
                  </td>
                </tr>
              </template>
            </template>
          </tbody>
        </table>
      </template>

      <template v-else-if="lựa_chọn === 'giải_3_trùng_đuôi'">
        <div :style="{ marginTop: '6px' }">
          giải 3 năm trước (mọi đài) có từ 2 số trùng 2 số cuối → mua bao lô 2 số đó ở mọi đài hôm nay
        </div>
        <div v-if="dòng_giải_3_trùng_đuôi.length === 0" :style="{ marginTop: '6px' }">
          Không có ngày nào.
        </div>
        <div
          v-for="mục_năm in giải_3_trùng_đuôi_theo_năm"
          :key="mục_năm.năm"
          :style="{ marginTop: '12px' }"
        >
          <b>Năm {{ mục_năm.năm }} — {{ mục_năm.số_ngày }} ngày</b>
          ({{ mục_năm.số_ngày_có_trùng }} ngày có 2 số trùng) — trúng {{ mục_năm.số_ngày_trúng }} ngày — {{ mục_năm.lô }} lô
          <div :style="{ overflowX: 'auto', marginTop: '4px' }">
            <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '17px' }">
              <thead>
                <tr>
                  <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày hiện tại</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Ngày năm trước</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                    Giải 3 năm trước (2 số cuối trùng tô màu, kèm lô hôm nay)
                  </th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Đài</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lô trúng</th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Chưa ra (ngày)
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="dòng in mục_năm.các_dòng" :key="dòng.ngày">
                  <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                    {{ dòng.ngày }} ({{ tên_thứ(dòng.thời_điểm) }})<template v-if="dòng.chưa_có">
                      (chưa có kết quả)</template
                    >
                  </td>
                  <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                    {{ dòng.ngày_năm_trước }}
                    ({{ tên_thứ(đổi_ngày_thành_số(dòng.ngày_năm_trước)) }})
                  </td>
                  <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                    <div v-for="(mục, i) in dòng.giải_3" :key="i">
                      <template
                        v-for="nhóm in [dòng.nhóm.find((n) => n.đuôi === mục.số.slice(-2))]"
                        :key="i"
                      >
                        {{ mục.đài }} {{ mục.số.slice(0, -2)
                        }}<b
                          :style="
                            nhóm
                              ? {
                                  color: '#ffffff',
                                  background: dòng.chưa_có
                                    ? '#6b7280'
                                    : nhóm.lô > 0
                                      ? '#16a34a'
                                      : '#dc2626',
                                  borderRadius: '3px',
                                }
                              : {}
                          "
                          >{{ mục.số.slice(-2) }}</b
                        ><template v-if="nhóm && !dòng.chưa_có"> ({{ nhóm.lô }} lô)</template>
                      </template>
                    </div>
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_đài }}
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.chưa_có ? '—' : dòng.tổng_lô }}
                  </td>
                  <td :style="{ padding: '2px 0 2px 14px', verticalAlign: 'top', whiteSpace: 'nowrap' }">
                    <div v-for="nhóm in dòng.nhóm" :key="nhóm.đuôi">
                      <template v-for="gan in [gan_giải_3_trùng_đuôi.get(`${dòng.ngày}|${nhóm.đuôi}`)]" :key="nhóm.đuôi">
                        <b>{{ nhóm.đuôi }}</b>:
                        <template v-if="!gan">—</template>
                        <template v-else>
                          chưa ra {{ gan.chưa_ra }} ngày
                        </template>
                      </template>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'gần_đây'">
        <div :style="{ marginTop: '6px' }">
          dự đoán
          <select v-model="chế_độ_gần_đây">
            <option value="phần_chục">phần chục</option>
            <option value="số">số</option>
          </select>
          , chọn
          <select v-if="chế_độ_gần_đây === 'phần_chục'" v-model.number="số_chục_gần_đây">
            <option v-for="n in SỐ_MỤC_CHỤC" :key="n" :value="n">{{ n }} phần chục</option>
          </select>
          <select v-else v-model.number="số_số_gần_đây">
            <option v-for="n in SỐ_MỤC_SỐ" :key="n" :value="n">{{ n }} số</option>
          </select>
          theo
          <select v-model="cách_chọn_gần_đây">
            <option value="hay_ra">hay ra nhất</option>
            <option value="lâu_chưa_ra">lâu chưa ra nhất</option>
          </select>
          <template v-if="cách_chọn_gần_đây === 'hay_ra'">
            trong
            <select v-model.number="số_kỳ_gần_đây">
              <option v-for="n in SỐ_KỲ_GẦN_ĐÂY" :key="n" :value="n">{{ n }}</option>
            </select>
            kỳ gần nhất
          </template>
          <label :style="{ marginLeft: '6px' }">
            <input v-model="cùng_thứ_gần_đây" type="checkbox" /> chỉ tính kỳ cùng thứ
          </label>
        </div>
        <div :style="{ marginTop: '6px' }">
          giải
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
        <div :style="{ marginTop: '6px' }">
          mỗi ngày chỉ dùng các kỳ trước ngày đó; số trong ngoặc =
          {{ cách_chọn_gần_đây === 'hay_ra' ? 'số lần ra trong các kỳ đã xét' : 'số kỳ chưa ra' }}
          (xanh = hôm đó có ra, đỏ = không ra)
        </div>
        <div :style="{ marginTop: '6px', opacity: 0.85 }">
          ghi chú tiền mua: 1 phần chục (ví dụ 5x = 50 → 59, 10 số) = 200k, cộng phí dịch vụ 0,8k mỗi 10k
          mua (200k → phí 16k); dự đoán 2 phần chục = 20 số = 400k + 32k phí = 432k cho 1 đài → ngày
          thường 3 đài = 1.296k, thứ 7 4 đài = 1.728k; trúng 1 con đầu hoặc cuối = 700k
        </div>
        <div :style="{ marginTop: '6px' }">
          <b>Tổng</b>: {{ tổng_kết_gần_đây.số_ngày }} ngày — có trúng
          {{ tổng_kết_gần_đây.số_ngày_trúng }} ngày — {{ tổng_kết_gần_đây.trúng }}/{{
            tổng_kết_gần_đây.tổng_kết_quả
          }}
          kết quả rơi vào dự đoán (<b>{{ tổng_kết_gần_đây.tỉ_lệ.toFixed(1) }}%</b>, chọn ngẫu nhiên ≈
          {{ tổng_kết_gần_đây.ngẫu_nhiên.toFixed(0) }}%) — {{ tổng_kết_gần_đây.trúng }} trúng /
          {{ tổng_kết_gần_đây.lượt_mua }} lượt mua (1 lượt = 1 số ở 1 giải của 1 đài)
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '17px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px', verticalAlign: 'top' }">
                  Dự đoán
                  <div
                    v-for="mục in tổng_kết_gần_đây.theo_vị_trí"
                    :key="mục.vị_trí"
                    :style="{
                      fontSize: '14px',
                      fontWeight:
                        mục.số_con ===
                          Math.max(...tổng_kết_gần_đây.theo_vị_trí.map((v) => v.số_con)) &&
                        mục.số_con > 0
                          ? 'bold'
                          : 'normal',
                      whiteSpace: 'nowrap',
                    }"
                    title="Tổng số con rơi vào mục ở vị trí này · số ngày mục đó có ra / số ngày"
                  >
                    vị trí {{ mục.vị_trí }}: {{ mục.số_con }} con · {{ mục.số_ngày_ra }}/{{
                      mục.số_ngày
                    }}
                    ngày<template v-if="mục.số_ngày">
                      ({{ ((mục.số_ngày_ra / mục.số_ngày) * 100).toFixed(0) }}%)</template
                    >
                  </div>
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Kỳ đã xét (bấm để xem từng kỳ)
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Kết quả (từng đài)</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Trúng / lượt mua</th>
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
                  {{ tổng_kết_gần_đây.năm_trước.trúng }}/{{ tổng_kết_gần_đây.năm_trước.lượt_mua }}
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
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', fontWeight: 'bold' }">
                  <template v-if="dòng.dự_đoán.length === 0">—</template>
                  <span
                    v-for="mục in dòng.dự_đoán"
                    :key="mục.mục"
                    :style="{
                      marginRight: '8px',
                      color: dòng.chưa_có ? 'inherit' : mục.trúng ? '#16a34a' : '#dc2626',
                    }"
                  >
                    {{ nhãn_mục_gần_đây(mục.mục) }}<small :style="{ fontWeight: 'normal' }"
                      >({{ mục.điểm }})</small
                    >
                  </span>
                </td>
                <td
                  :style="{
                    padding: '2px 14px',
                    whiteSpace: 'nowrap',
                    verticalAlign: 'top',
                    cursor: dòng.các_kỳ.length ? 'pointer' : 'default',
                  }"
                  @click="dòng.các_kỳ.length && bật_tắt_dòng_gần_đây(dòng.ngày)"
                >
                  <template v-if="dòng.xếp_hạng.length === 0">—</template>
                  <template v-else>
                    <div :style="{ fontSize: '15px' }">
                      <template v-if="dòng.các_kỳ.length">
                        {{ các_dòng_gần_đây_đang_mở.includes(dòng.ngày) ? '▾' : '▸' }}
                      </template>
                      <template v-if="dòng.kỳ_đã_xét">
                        {{ dòng.kỳ_đã_xét.từ.slice(0, 5) }} → {{ dòng.kỳ_đã_xét.đến.slice(0, 5) }}
                      </template>
                      ({{ dòng.số_kỳ_dùng }} kỳ{{ cùng_thứ_gần_đây ? ', cùng thứ' : '' }})
                    </div>
                    <div :style="{ fontSize: '15px' }">
                      <span
                        v-for="mục in dòng.xếp_hạng"
                        :key="mục.mục"
                        :style="{
                          marginRight: '6px',
                          fontWeight: dòng.dự_đoán.some((d) => d.mục === mục.mục) ? 'bold' : 'normal',
                          color: màu_mục_gần_đây(dòng, mục.mục),
                        }"
                        >{{ nhãn_mục_gần_đây(mục.mục) }}({{ mục.điểm }})</span
                      >
                    </div>
                    <div
                      v-if="các_dòng_gần_đây_đang_mở.includes(dòng.ngày)"
                      :style="{ fontSize: '15px', marginTop: '4px' }"
                    >
                      <div v-for="(kỳ, thứ_tự) in dòng.các_kỳ" :key="kỳ.ngày">
                        {{ thứ_tự + 1 }}. {{ kỳ.ngày.slice(0, 5) }} ({{ tên_thứ(đổi_ngày_thành_số(kỳ.ngày)) }}):
                        <span
                          v-for="nhóm in kỳ.nhóm"
                          :key="nhóm.mục"
                          :style="{
                            marginRight: '8px',
                            fontWeight: dòng.dự_đoán.some((d) => d.mục === nhóm.mục)
                              ? 'bold'
                              : 'normal',
                            color: màu_mục_gần_đây(dòng, nhóm.mục),
                          }"
                        >
                          <template v-if="chế_độ_gần_đây === 'phần_chục'"
                            >{{ nhãn_mục_gần_đây(nhóm.mục)
                            }}<template v-if="nhóm.các_số.length > 1"
                              >({{ nhóm.các_số.length }})</template
                            >
                          </template>
                          {{ nhóm.các_số.join(' ') }}
                        </span>
                      </div>
                    </div>
                  </template>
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
                <td :style="{ textAlign: 'right', padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="dòng.chưa_có">—</template>
                  <template v-else>{{ dòng.trúng }}/{{ dòng.lượt_mua }}</template>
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

      <template v-else-if="lựa_chọn === 'số_theo_tuần'">
        <div :style="{ marginTop: '6px' }">
          chọn số
          <select v-model="số_đang_xem_theo_tuần">
            <option v-for="số in TẤT_CẢ_SỐ" :key="số" :value="số">{{ số }}</option>
          </select>
        </div>
        <template v-if="số_đang_xem_theo_tuần">
          <div :style="{ marginTop: '6px' }">
            Tổng: {{ tổng_số_theo_tuần.lô }} lô
          </div>
          <div :style="{ overflowX: 'auto', marginTop: '8px' }">
            <table
              :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '17px' }"
            >
              <thead>
                <tr>
                  <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Tuần</th>
                  <th
                    v-for="tên in TÊN_NGÀY_TRONG_TUẦN"
                    :key="tên"
                    :style="{ textAlign: 'right', padding: '2px 10px' }"
                  >
                    {{ tên }}
                  </th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Tổng tuần</th>
                </tr>
                <tr>
                  <td
                    :style="{
                      padding: '2px 14px 2px 0',
                      fontWeight: 'bold',
                      borderBottom: '1px solid currentColor',
                    }"
                  >
                    Tổng theo thứ
                  </td>
                  <td
                    v-for="(mục, vị_trí) in tổng_theo_thứ_của_tuần"
                    :key="vị_trí"
                    :style="{
                      textAlign: 'right',
                      padding: '2px 10px',
                      verticalAlign: 'top',
                      borderBottom: '1px solid currentColor',
                    }"
                  >
                    <div :style="{ fontWeight: 'bold' }">{{ mục.lô }}</div>
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      fontWeight: 'bold',
                      borderBottom: '1px solid currentColor',
                    }"
                  >
                    {{ tổng_số_theo_tuần.lô }}
                  </td>
                </tr>
              </thead>
              <tbody>
                <tr v-for="dòng in các_dòng_số_theo_tuần" :key="dòng.nhãn">
                  <td :style="{ padding: '2px 14px 2px 0' }">{{ dòng.nhãn }}</td>
                  <td
                    v-for="(ngày, vị_trí) in dòng.các_ngày"
                    :key="vị_trí"
                    :style="{
                      textAlign: 'right',
                      padding: '2px 10px',
                      verticalAlign: 'top',
                      opacity: ngày === null ? 0.4 : 1,
                    }"
                  >
                    <template v-if="ngày === null">—</template>
                    <template v-else>
                      <div :style="{ fontWeight: ngày.lô ? 'bold' : 'normal' }">{{ ngày.lô }}</div>
                    </template>
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      fontWeight: 'bold',
                      color: dòng.tổng >= 5 ? '#16a34a' : '#dc2626',
                    }"
                  >
                    {{ dòng.tổng }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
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
