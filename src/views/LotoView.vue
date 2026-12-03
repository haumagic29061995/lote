<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { LINK_CSV_XSMN_THEO_NĂM } from '@/constants/lote'
import { tách_csv } from '@/composables/loto'

// Dữ liệu CSV: Tỉnh | Ngày (DD/MM/YYYY) | Kết quả (18 số cách nhau bằng dấu cách)
const tất_cả_hàng = ref<string[][]>([]) // dữ liệu của mọi năm gộp lại
const năm_lọc = ref('') // '' = tất cả các năm
// Cách lấy "ngày năm trước" (option 0, 4, 9 và 10): 'đúng_ngày' = cùng ngày/tháng; 'đúng_thứ' = lùi 364 ngày (52 tuần)
// nên cùng thứ trong tuần, lệch 1–2 ngày so với cùng ngày/tháng
const kiểu_năm_trước = ref<'đúng_ngày' | 'đúng_thứ'>('đúng_ngày')
const lấy_ngày_năm_trước = (ngày: string) =>
  kiểu_năm_trước.value === 'đúng_thứ'
    ? đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(ngày) - 364 * MILI_GIÂY_MỖI_NGÀY)
    : `${ngày.slice(0, 6)}${Number(ngày.slice(-4)) - 1}`
// Loại giá (nghìn đồng, 1 số ở 1 đài). 'mới' = lô 18k, mỗi giải 1k rồi cộng thêm 10%.
// Các chú thích bên dưới ghi 15k / 1k / 80k / 600k là theo loại giá 'cũ'
const BẢNG_GIÁ = {
  cũ: { lô: 15, một_giải: 1, thưởng_2_số: 80, thưởng_3_số: 600 },
  mới: { lô: 19.8, một_giải: 1.1, thưởng_2_số: 70, thưởng_3_số: 500 },
} as const
const loại_giá = ref<keyof typeof BẢNG_GIÁ>('cũ')
const bảng_giá = computed(() => BẢNG_GIÁ[loại_giá.value])
const chữ_k = (nghìn: number) => `${nghìn.toLocaleString('vi-VN')}k`
const đang_tải = ref(true)
const lỗi = ref('')

type Lựa_Chọn =
  | 'cần_mua'
  | 'chưa_ra'
  | 'dự_đoán_ngày'
  | 'thống_kê_quay_lại'
  | 'năm_trước'
  | 'ngày_hôm_sau'
  | 'theo_đài'
  | 'số_theo_tuần'
  | 'ngày_trước'
  | 'phần_chục'
  | 'lộn_và_cặp'
  | 'khoảng_cách_số'
  | 'giải_3_năm_trước'
  | 'ngày_trước_theo_thứ'
  | 'giải_3_vị_trí'
  | 'ba_số_giống'
  | 'giải_3_trùng_đuôi'
  | 'giải_5_thứ_7'
  | 'dữ_liệu_gốc'
const lựa_chọn = ref<Lựa_Chọn>('cần_mua')
const sắp_xếp = ref<'số' | 'lâu_nhất'>('số')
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
const các_số_chưa_ra_hiển_thị = computed(() =>
  lọc_vừa_ra.value === 'vừa_ra'
    ? các_số_chưa_ra.value.filter((dòng) => dòng.số_ngày_chưa_ra === 0)
    : lọc_vừa_ra.value === 'giải_8_vừa_ra'
      ? các_số_chưa_ra.value.filter((dòng) => dòng.giải_8_chưa_ra === 0)
      : các_số_chưa_ra.value,
)

// Lựa chọn 11: khoảng cách giữa các lần một số ra ở giải 8 (giải 2 chữ số), giải đặc biệt (2 số cuối của giải 6 chữ số)
// hoặc cả hai. Mỗi năm tính riêng, bắt đầu từ ngày 1 tháng 1: khoảng cách của lần ra đầu tiên = số ngày từ 01/01 đến
// ngày đó (ra đúng 01/01 thì là 0), các lần sau = số ngày kể từ lần ra liền trước.
const số_khoảng_cách = ref('00')
const giải_khoảng_cách = ref<'giải_8' | 'đặc_biệt' | 'cả_hai'>('cả_hai')
type Lần_Ra_Khoảng_Cách = {
  ngày: string
  thời_điểm: number
  khoảng_cách: number
  từ_đầu_năm: boolean // lần ra đầu tiên trong năm: khoảng cách tính từ 01/01
  nguồn: string // đài và giải số đó ra, ví dụ "TN giải 8, AG ĐB"
  vốn: number // mua mỗi ngày từ lần ra trước (hoặc 01/01) đến ngày này
  thưởng: number // 80k mỗi lần ra (1 đài, 1 giải)
  lời_lỗ: number
}
// Lời/lỗ khi mua số đó mỗi ngày ở mọi đài của ngày: chọn 1 giải (giải 8 hoặc giải đặc biệt) thì 1k mỗi đài, chọn cả hai
// thì 2k mỗi đài; mỗi lần số đó ra (1 đài, 1 giải) trúng 80k
const khoảng_cách_theo_năm = computed(() => {
  const số = số_khoảng_cách.value
  const giải_chọn = giải_khoảng_cách.value
  const giá_mỗi_đài = giải_chọn === 'cả_hai' ? 2 * bảng_giá.value.một_giải : bảng_giá.value.một_giải
  const theo_năm = new Map<string, Map<number, { ngày: string; nguồn: string[] }>>()
  const đài_theo_ngày_năm = new Map<string, Map<number, number>>() // năm -> (ngày có dữ liệu -> số đài)
  for (const hàng of các_hàng.value) {
    const năm = lấy_năm(hàng)
    const thời_điểm = đổi_ngày_thành_số(hàng[1])
    const các_ngày_dữ_liệu = đài_theo_ngày_năm.get(năm) ?? new Map<number, number>()
    các_ngày_dữ_liệu.set(thời_điểm, (các_ngày_dữ_liệu.get(thời_điểm) ?? 0) + 1)
    đài_theo_ngày_năm.set(năm, các_ngày_dữ_liệu)
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const giải_8 = các_giải.find((giải) => giải.length === 2)
    const đặc_biệt = các_giải.find((giải) => giải.length === 6)?.slice(-2)
    const nguồn: string[] = []
    if (giải_chọn !== 'đặc_biệt' && giải_8 === số) nguồn.push(`${hàng[0]} giải 8`)
    if (giải_chọn !== 'giải_8' && đặc_biệt === số) nguồn.push(`${hàng[0]} ĐB`)
    if (nguồn.length === 0) continue
    const các_ngày = theo_năm.get(năm) ?? new Map<number, { ngày: string; nguồn: string[] }>()
    const mục = các_ngày.get(thời_điểm) ?? { ngày: hàng[1], nguồn: [] }
    mục.nguồn.push(...nguồn)
    các_ngày.set(thời_điểm, mục)
    theo_năm.set(năm, các_ngày)
  }
  return [...theo_năm.entries()]
    .sort((a, b) => b[0].localeCompare(a[0])) // năm mới nhất trước; trong năm xếp lần ra mới nhất trước
    .map(([năm, các_ngày]) => {
      const đầu_năm = Date.UTC(Number(năm), 0, 1)
      const ngày_dữ_liệu = [...(đài_theo_ngày_năm.get(năm) ?? new Map<number, number>()).entries()].sort(
        (a, b) => a[0] - b[0],
      )
      const ngày_cuối_dữ_liệu = ngày_dữ_liệu[ngày_dữ_liệu.length - 1]?.[0] ?? đầu_năm
      let trước = đầu_năm
      let con_trỏ = 0 // vị trí trong ngày_dữ_liệu: các ngày đã tính vốn
      // tính từ 01/01 trở đi; mỗi lần ra: khoảng cách và lời/lỗ của quãng từ lần ra trước (hoặc 01/01) đến ngày đó
      const các_lần: Lần_Ra_Khoảng_Cách[] = [...các_ngày.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([thời_điểm, mục], vị_trí) => {
          const khoảng_cách = Math.round((thời_điểm - trước) / MILI_GIÂY_MỖI_NGÀY)
          trước = thời_điểm
          let vốn = 0
          while (con_trỏ < ngày_dữ_liệu.length && ngày_dữ_liệu[con_trỏ][0] <= thời_điểm) {
            vốn += ngày_dữ_liệu[con_trỏ][1] * giá_mỗi_đài
            con_trỏ++
          }
          const thưởng = mục.nguồn.length * bảng_giá.value.thưởng_2_số
          return {
            ngày: mục.ngày,
            thời_điểm,
            khoảng_cách,
            từ_đầu_năm: vị_trí === 0,
            nguồn: mục.nguồn.join(', '),
            vốn,
            thưởng,
            lời_lỗ: thưởng - vốn,
          }
        })
      // các ngày có dữ liệu sau lần ra cuối vẫn mua mà chưa trúng
      let vốn_còn_lại = 0
      while (con_trỏ < ngày_dữ_liệu.length) {
        vốn_còn_lại += ngày_dữ_liệu[con_trỏ][1] * giá_mỗi_đài
        con_trỏ++
      }
      const các_khoảng = các_lần.map((lần) => lần.khoảng_cách)
      const vốn_năm = các_lần.reduce((t, lần) => t + lần.vốn, 0) + vốn_còn_lại
      const thưởng_năm = các_lần.reduce((t, lần) => t + lần.thưởng, 0)
      return {
        năm,
        các_lần: [...các_lần].reverse(),
        số_ngày_ra: các_lần.length,
        trung_bình: các_khoảng.reduce((t, k) => t + k, 0) / các_khoảng.length,
        lớn_nhất: Math.max(...các_khoảng),
        nhỏ_nhất: Math.min(...các_khoảng),
        // từ lần ra cuối đến ngày mới nhất có dữ liệu của năm đó
        chưa_ra_đến_nay: Math.round((ngày_cuối_dữ_liệu - trước) / MILI_GIÂY_MỖI_NGÀY),
        vốn: vốn_năm,
        thưởng: thưởng_năm,
        lời_lỗ: thưởng_năm - vốn_năm,
      }
    })
})

// Số xanh của option 11: số 00–99 có lời/lỗ dương khi mua mỗi ngày ở mọi đài theo giải đang chọn (cùng giá và thưởng như
// trên), trong năm đang chọn (hoặc cộng mọi năm khi để "tất cả"); ★ = số xanh ở TỪNG năm có dữ liệu (cần ít nhất 2 năm,
// tính độc lập với ô "năm"). Lời nhiều nhất trước.
const các_số_xanh_khoảng_cách = computed(() => {
  const giải_chọn = giải_khoảng_cách.value
  const giá_mỗi_đài = giải_chọn === 'cả_hai' ? 2 * bảng_giá.value.một_giải : bảng_giá.value.một_giải
  const theo_năm = new Map<string, { số_đài_ngày: number; lần_ra: Map<string, number> }>()
  for (const hàng of tất_cả_hàng.value) {
    const năm = lấy_năm(hàng)
    const nhóm = theo_năm.get(năm) ?? { số_đài_ngày: 0, lần_ra: new Map<string, number>() }
    nhóm.số_đài_ngày++ // mỗi hàng = 1 đài của 1 ngày
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const giải_8 = các_giải.find((giải) => giải.length === 2)
    const đặc_biệt = các_giải.find((giải) => giải.length === 6)?.slice(-2)
    if (giải_chọn !== 'đặc_biệt' && giải_8 !== undefined) {
      nhóm.lần_ra.set(giải_8, (nhóm.lần_ra.get(giải_8) ?? 0) + 1)
    }
    if (giải_chọn !== 'giải_8' && đặc_biệt !== undefined) {
      nhóm.lần_ra.set(đặc_biệt, (nhóm.lần_ra.get(đặc_biệt) ?? 0) + 1)
    }
    theo_năm.set(năm, nhóm)
  }
  const lời_lỗ = (nhóm: { số_đài_ngày: number; lần_ra: Map<string, number> }, số: string) =>
    (nhóm.lần_ra.get(số) ?? 0) * bảng_giá.value.thưởng_2_số - nhóm.số_đài_ngày * giá_mỗi_đài
  const các_năm_xét = [...theo_năm.keys()].sort()
  const các_năm_hiển_thị = năm_lọc.value ? [năm_lọc.value] : các_năm_xét
  const danh_sách = TẤT_CẢ_SỐ.map((số) => ({
    số,
    lời_lỗ: các_năm_hiển_thị.reduce((t, năm) => t + lời_lỗ(theo_năm.get(năm)!, số), 0),
    mọi_năm:
      các_năm_xét.length >= 2 && các_năm_xét.every((năm) => lời_lỗ(theo_năm.get(năm)!, số) > 0),
  }))
    .filter((mục) => mục.lời_lỗ > 0)
    .sort((a, b) => b.lời_lỗ - a.lời_lỗ || a.số.localeCompare(b.số))
  return { danh_sách, các_năm: các_năm_xét }
})

// Số lô từng tháng của mỗi số (trong năm đang chọn), bấm vào số ở bảng thì xem
// Đủ = tiền trúng ≥ vốn mua số đó ở mọi đài của tháng (15k mỗi đài, trúng 80k mỗi lô)
const các_số_đang_mở = ref<string[]>([])
const bật_tắt_số = (số: string) => {
  các_số_đang_mở.value = các_số_đang_mở.value.includes(số)
    ? các_số_đang_mở.value.filter((mục) => mục !== số)
    : [...các_số_đang_mở.value, số]
}
const lô_theo_tháng_của_số = computed(() => {
  const các_tháng = new Map<string, Map<string, number>>() // khóa "năm-tháng" -> (số -> số lô)
  const số_đài = new Map<string, number>() // khóa "năm-tháng" -> số lượt đài (mỗi hàng = 1 đài 1 ngày)
  for (const hàng of các_hàng.value) {
    const [, tháng, năm] = hàng[1].split('/')
    const khóa = `${năm}-${tháng}`
    số_đài.set(khóa, (số_đài.get(khóa) ?? 0) + 1)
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
        lô_cần: Math.ceil((số_đài.get(khóa)! * bảng_giá.value.lô) / bảng_giá.value.thưởng_2_số),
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

type Dòng_Dự_Đoán = {
  ngày: string
  thời_điểm: number
  số_đài: number // 3 đài, thứ 7 là 4 đài
  số: string // (thứ tự ngày trong năm) % 100
  ngược: string // (số ngày còn lại đến 31/12 của năm đó) % 100
  có_số: boolean | null // null = chưa có kết quả
  có_ngược: boolean | null
  lô_số: number // số lô của số đó trong ngày (cộng tất cả đài)
  lô_ngược: number
  // (số + tháng + ngày) % 100 và |số − tháng − ngày| % 100, với số = cột "Số"
  cộng_ngày: string
  trừ_ngày: string
  có_cộng_ngày: boolean | null
  có_trừ_ngày: boolean | null
  lô_cộng_ngày: number
  lô_trừ_ngày: number
  // số ngày "không" liên tiếp: dòng "có" = số lần không ngay trước đó, dòng "không" = đang là lần không thứ mấy,
  // dòng chưa có kết quả = đã không bao nhiêu lần tính đến hôm qua
  chuỗi_không_số: number
  chuỗi_không_ngược: number
  // (năm + tháng + ngày) % số, với số tới = cột "Số" và số lui = cột "Số ngược"; null khi số chia bằng 0
  chia_tới: number | null
  chia_lui: number | null
  có_chia_tới: boolean | null // null = chưa có kết quả hoặc không chia được
  có_chia_lui: boolean | null
  lô_chia_tới: number
  lô_chia_lui: number
  // (chia_tới + chia_lui) % 100; null khi 1 trong 2 không tính được
  tổng_chia: number | null
  có_tổng_chia: boolean | null
  lô_tổng_chia: number
}

// Dự đoán theo ngày trong năm: ngày thứ N trong năm (01/01 là 1), số = N % 100.
// Có = số đó xuất hiện (2 chữ số cuối của giải) ở bất kỳ đài nào trong ngày đó.
// Lọc theo thứ: '' = tất cả; 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7. Áp dụng cho cả bảng ngày, thống kê tháng
// và chuỗi "không" (khi lọc, chuỗi đếm theo các lần của thứ đó)
const thứ_lọc_dự_đoán = ref<'' | number>('')
const đúng_thứ_dự_đoán = (thời_điểm: number) =>
  thứ_lọc_dự_đoán.value === '' || new Date(thời_điểm).getUTCDay() === thứ_lọc_dự_đoán.value
const các_dòng_dự_đoán = computed(() => {
  const theo_ngày = new Map<string, { số_đài: number; các_số: Map<string, number> }>()
  for (const hàng of các_hàng.value) {
    const nhóm = theo_ngày.get(hàng[1]) ?? { số_đài: 0, các_số: new Map<string, number>() }
    nhóm.số_đài++
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      nhóm.các_số.set(số, (nhóm.các_số.get(số) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], nhóm)
  }

  const dựng = (
    ngày: string,
    nhóm?: { số_đài: number; các_số: Map<string, number> },
  ): Dòng_Dự_Đoán => {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const [ngày_trong_tháng, tháng, năm] = ngày.split('/').map(Number)
    const thứ_tự_trong_năm = Math.round((thời_điểm - Date.UTC(năm, 0, 1)) / MILI_GIÂY_MỖI_NGÀY) + 1
    const số = thứ_tự_trong_năm % 100
    // số ngày còn lại đến 31/12 (31/12 thì là 0, 01/01 năm thường là 364)
    const ngược = Math.round((Date.UTC(năm, 11, 31) - thời_điểm) / MILI_GIÂY_MỖI_NGÀY) % 100
    const số_lô = (n: number) => nhóm?.các_số.get(hai_chữ_số(n)) ?? 0
    const kiểm_tra = (n: number) => (nhóm ? số_lô(n) > 0 : null)
    // (năm + tháng + ngày) chia dư cho số tới / số lui; số chia bằng 0 thì không tính được
    const tổng_ngày = năm + tháng + ngày_trong_tháng
    const chia_tới = số === 0 ? null : tổng_ngày % số
    const chia_lui = ngược === 0 ? null : tổng_ngày % ngược
    const tổng_chia = chia_tới === null || chia_lui === null ? null : (chia_tới + chia_lui) % 100
    const cộng_ngày = (số + tháng + ngày_trong_tháng) % 100
    const trừ_ngày = Math.abs(số - tháng - ngày_trong_tháng) % 100
    return {
      ngày,
      thời_điểm,
      số_đài: nhóm?.số_đài ?? (new Date(thời_điểm).getUTCDay() === 6 ? 4 : 3),
      số: hai_chữ_số(số),
      ngược: hai_chữ_số(ngược),
      có_số: kiểm_tra(số),
      có_ngược: kiểm_tra(ngược),
      lô_số: số_lô(số),
      lô_ngược: số_lô(ngược),
      cộng_ngày: hai_chữ_số(cộng_ngày),
      trừ_ngày: hai_chữ_số(trừ_ngày),
      có_cộng_ngày: kiểm_tra(cộng_ngày),
      có_trừ_ngày: kiểm_tra(trừ_ngày),
      lô_cộng_ngày: số_lô(cộng_ngày),
      lô_trừ_ngày: số_lô(trừ_ngày),
      chuỗi_không_số: 0,
      chuỗi_không_ngược: 0,
      chia_tới,
      chia_lui,
      có_chia_tới: chia_tới === null ? null : kiểm_tra(chia_tới),
      có_chia_lui: chia_lui === null ? null : kiểm_tra(chia_lui),
      lô_chia_tới: chia_tới === null ? 0 : số_lô(chia_tới),
      lô_chia_lui: chia_lui === null ? 0 : số_lô(chia_lui),
      tổng_chia,
      có_tổng_chia: tổng_chia === null ? null : kiểm_tra(tổng_chia),
      lô_tổng_chia: tổng_chia === null ? 0 : số_lô(tổng_chia),
    }
  }

  const danh_sách = [...theo_ngày.entries()]
    .filter(([ngày]) => đúng_thứ_dự_đoán(đổi_ngày_thành_số(ngày)))
    .map(([ngày, nhóm]) => dựng(ngày, nhóm))
  danh_sách.sort((a, b) => b.thời_điểm - a.thời_điểm)

  // đếm số ngày "không" liên tiếp theo thứ tự thời gian (từ ngày cũ nhất đến mới nhất)
  let không_số = 0
  let không_ngược = 0
  for (let i = danh_sách.length - 1; i >= 0; i--) {
    const dòng = danh_sách[i]
    dòng.chuỗi_không_số = dòng.có_số ? không_số : không_số + 1
    dòng.chuỗi_không_ngược = dòng.có_ngược ? không_ngược : không_ngược + 1
    không_số = dòng.có_số ? 0 : không_số + 1
    không_ngược = dòng.có_ngược ? 0 : không_ngược + 1
  }

  // dòng dự đoán cho ngày kế tiếp (chưa có kết quả), chỉ khi đang xem năm mới nhất hoặc tất cả
  const đang_xem_mới_nhất = !năm_lọc.value || năm_lọc.value === các_năm.value[0]
  if (đang_xem_mới_nhất && danh_sách.length > 0) {
    // ngày kế tiếp sau dữ liệu mới nhất, khớp thứ đang lọc
    let thời_điểm_kế =
      Math.max(...[...theo_ngày.keys()].map(đổi_ngày_thành_số)) + MILI_GIÂY_MỖI_NGÀY
    while (!đúng_thứ_dự_đoán(thời_điểm_kế)) thời_điểm_kế += MILI_GIÂY_MỖI_NGÀY
    const dòng_kế = dựng(đổi_thời_điểm_thành_ngày(thời_điểm_kế))
    dòng_kế.chuỗi_không_số = không_số
    dòng_kế.chuỗi_không_ngược = không_ngược
    danh_sách.unshift(dòng_kế)
  }
  return danh_sách
})

// Số lần không liên tiếp lớn nhất trước khi có (kèm ngày có) và số lần không hiện tại, cho từng cột
const thống_kê_chuỗi_không = computed(() => {
  const tính = (
    có: (dòng: Dòng_Dự_Đoán) => boolean | null,
    chuỗi: (dòng: Dòng_Dự_Đoán) => number,
  ) => {
    let lớn_nhất = 0
    let ngày = ''
    let hiện_tại: number | null = null // null khi không có dòng xem trước (đang xem năm cũ)
    for (const dòng of các_dòng_dự_đoán.value) {
      if (có(dòng) === null) {
        hiện_tại = chuỗi(dòng) // dòng xem trước: đã không bao nhiêu lần
        continue
      }
      if (có(dòng) && (chuỗi(dòng) > lớn_nhất || !ngày)) {
        lớn_nhất = chuỗi(dòng)
        ngày = dòng.ngày
      }
    }
    return { lớn_nhất, ngày, hiện_tại }
  }
  return {
    số: tính(
      (dòng) => dòng.có_số,
      (dòng) => dòng.chuỗi_không_số,
    ),
    ngược: tính(
      (dòng) => dòng.có_ngược,
      (dòng) => dòng.chuỗi_không_ngược,
    ),
  }
})

type Thống_Kê_Giai_Đoạn = {
  nhãn: string
  số_ngày: number // số ngày đã có kết quả
  số_đài_ngày: number // tổng số đài của các ngày đó (mỗi ngày 3 đài, thứ 7 là 4 đài); vốn = số_đài_ngày x 15k
  có_số: number
  có_ngược: number
  lô_số: number // tổng số lô (cộng mọi ngày, mọi đài) của số dự đoán trong tháng
  lô_ngược: number
  // (năm + tháng + ngày) % số tới / % số lui: chỉ tính các ngày chia được (số chia khác 0), nên vốn tính riêng
  có_cộng_ngày: number // (số + tháng + ngày) % 100
  lô_cộng_ngày: number
  có_trừ_ngày: number // |số − tháng − ngày| % 100
  lô_trừ_ngày: number
  số_đài_chia_tới: number
  có_chia_tới: number
  lô_chia_tới: number
  số_đài_chia_lui: number
  có_chia_lui: number
  lô_chia_lui: number
  số_đài_tổng_chia: number // (chia tới + chia lui) % 100
  có_tổng_chia: number
  lô_tổng_chia: number
}

const tạo_nhóm_thống_kê = (nhãn: string): Thống_Kê_Giai_Đoạn => ({
  nhãn,
  số_ngày: 0,
  số_đài_ngày: 0,
  có_số: 0,
  có_ngược: 0,
  lô_số: 0,
  lô_ngược: 0,
  có_cộng_ngày: 0,
  lô_cộng_ngày: 0,
  có_trừ_ngày: 0,
  lô_trừ_ngày: 0,
  số_đài_chia_tới: 0,
  có_chia_tới: 0,
  lô_chia_tới: 0,
  số_đài_chia_lui: 0,
  có_chia_lui: 0,
  lô_chia_lui: 0,
  số_đài_tổng_chia: 0,
  có_tổng_chia: 0,
  lô_tổng_chia: 0,
})

// Thống kê số ngày "có" theo từng tháng (mỗi tháng của mỗi năm 1 dòng); dòng cuối là cả năm
const thống_kê_dự_đoán = computed<Thống_Kê_Giai_Đoạn[]>(() => {
  const nhóm_theo_tháng = new Map<string, Thống_Kê_Giai_Đoạn>() // khóa "năm-tháng"
  for (const dòng of các_dòng_dự_đoán.value) {
    if (dòng.có_số === null) continue
    const [, tháng, năm] = dòng.ngày.split('/')
    const khóa = `${năm}-${tháng}`
    const nhóm =
      nhóm_theo_tháng.get(khóa) ??
      tạo_nhóm_thống_kê(năm_lọc.value ? `Tháng ${Number(tháng)}` : `Tháng ${Number(tháng)}/${năm}`)
    nhóm_theo_tháng.set(khóa, nhóm)
    nhóm.số_ngày++
    nhóm.số_đài_ngày += dòng.số_đài
    if (dòng.có_số) nhóm.có_số++
    if (dòng.có_ngược) nhóm.có_ngược++
    nhóm.lô_số += dòng.lô_số
    nhóm.lô_ngược += dòng.lô_ngược
    if (dòng.có_cộng_ngày) nhóm.có_cộng_ngày++
    nhóm.lô_cộng_ngày += dòng.lô_cộng_ngày
    if (dòng.có_trừ_ngày) nhóm.có_trừ_ngày++
    nhóm.lô_trừ_ngày += dòng.lô_trừ_ngày
    if (dòng.chia_tới !== null) {
      nhóm.số_đài_chia_tới += dòng.số_đài
      if (dòng.có_chia_tới) nhóm.có_chia_tới++
      nhóm.lô_chia_tới += dòng.lô_chia_tới
    }
    if (dòng.chia_lui !== null) {
      nhóm.số_đài_chia_lui += dòng.số_đài
      if (dòng.có_chia_lui) nhóm.có_chia_lui++
      nhóm.lô_chia_lui += dòng.lô_chia_lui
    }
    if (dòng.tổng_chia !== null) {
      nhóm.số_đài_tổng_chia += dòng.số_đài
      if (dòng.có_tổng_chia) nhóm.có_tổng_chia++
      nhóm.lô_tổng_chia += dòng.lô_tổng_chia
    }
  }
  const các_nhóm = [...nhóm_theo_tháng.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, nhóm]) => nhóm)
  const cả_năm = các_nhóm.reduce(
    (tổng, nhóm) => ({
      nhãn: năm_lọc.value ? 'Cả năm' : 'Tất cả',
      số_ngày: tổng.số_ngày + nhóm.số_ngày,
      số_đài_ngày: tổng.số_đài_ngày + nhóm.số_đài_ngày,
      có_số: tổng.có_số + nhóm.có_số,
      có_ngược: tổng.có_ngược + nhóm.có_ngược,
      lô_số: tổng.lô_số + nhóm.lô_số,
      lô_ngược: tổng.lô_ngược + nhóm.lô_ngược,
      số_đài_chia_tới: tổng.số_đài_chia_tới + nhóm.số_đài_chia_tới,
      có_cộng_ngày: tổng.có_cộng_ngày + nhóm.có_cộng_ngày,
      lô_cộng_ngày: tổng.lô_cộng_ngày + nhóm.lô_cộng_ngày,
      có_trừ_ngày: tổng.có_trừ_ngày + nhóm.có_trừ_ngày,
      lô_trừ_ngày: tổng.lô_trừ_ngày + nhóm.lô_trừ_ngày,
      có_chia_tới: tổng.có_chia_tới + nhóm.có_chia_tới,
      lô_chia_tới: tổng.lô_chia_tới + nhóm.lô_chia_tới,
      số_đài_chia_lui: tổng.số_đài_chia_lui + nhóm.số_đài_chia_lui,
      có_chia_lui: tổng.có_chia_lui + nhóm.có_chia_lui,
      lô_chia_lui: tổng.lô_chia_lui + nhóm.lô_chia_lui,
      số_đài_tổng_chia: tổng.số_đài_tổng_chia + nhóm.số_đài_tổng_chia,
      có_tổng_chia: tổng.có_tổng_chia + nhóm.có_tổng_chia,
      lô_tổng_chia: tổng.lô_tổng_chia + nhóm.lô_tổng_chia,
    }),
    tạo_nhóm_thống_kê(năm_lọc.value ? 'Cả năm' : 'Tất cả'),
  )
  return [...các_nhóm, cả_năm]
})
const vốn = (nhóm: Thống_Kê_Giai_Đoạn) => nhóm.số_đài_ngày * bảng_giá.value.lô
const lời_lỗ_chia = (số_đài: number, số_lô: number) =>
  số_lô * bảng_giá.value.thưởng_2_số - số_đài * bảng_giá.value.lô
const lời_lỗ = (nhóm: Thống_Kê_Giai_Đoạn, số_lô: number) => số_lô * bảng_giá.value.thưởng_2_số - vốn(nhóm)
// Các cột của bảng thống kê theo tháng, cùng thứ tự và tên với các cột của bảng chi tiết từng ngày
const CÁC_CỘT_THỐNG_KÊ_DỰ_ĐOÁN: {
  nhãn: string
  có: (nhóm: Thống_Kê_Giai_Đoạn) => number
  lô: (nhóm: Thống_Kê_Giai_Đoạn) => number
  lời_lỗ: (nhóm: Thống_Kê_Giai_Đoạn) => number
}[] = [
  {
    nhãn: 'Số',
    có: (nhóm) => nhóm.có_số,
    lô: (nhóm) => nhóm.lô_số,
    lời_lỗ: (nhóm) => lời_lỗ(nhóm, nhóm.lô_số),
  },
  {
    nhãn: 'Số ngược',
    có: (nhóm) => nhóm.có_ngược,
    lô: (nhóm) => nhóm.lô_ngược,
    lời_lỗ: (nhóm) => lời_lỗ(nhóm, nhóm.lô_ngược),
  },
  {
    nhãn: '(Số + tháng + ngày) % 100',
    có: (nhóm) => nhóm.có_cộng_ngày,
    lô: (nhóm) => nhóm.lô_cộng_ngày,
    lời_lỗ: (nhóm) => lời_lỗ(nhóm, nhóm.lô_cộng_ngày),
  },
  {
    nhãn: '|Số − tháng − ngày| % 100',
    có: (nhóm) => nhóm.có_trừ_ngày,
    lô: (nhóm) => nhóm.lô_trừ_ngày,
    lời_lỗ: (nhóm) => lời_lỗ(nhóm, nhóm.lô_trừ_ngày),
  },
  {
    nhãn: '(Năm + tháng + ngày) % Số',
    có: (nhóm) => nhóm.có_chia_tới,
    lô: (nhóm) => nhóm.lô_chia_tới,
    lời_lỗ: (nhóm) => lời_lỗ_chia(nhóm.số_đài_chia_tới, nhóm.lô_chia_tới),
  },
  {
    nhãn: '(Năm + tháng + ngày) % Số ngược',
    có: (nhóm) => nhóm.có_chia_lui,
    lô: (nhóm) => nhóm.lô_chia_lui,
    lời_lỗ: (nhóm) => lời_lỗ_chia(nhóm.số_đài_chia_lui, nhóm.lô_chia_lui),
  },
  {
    nhãn: '(% Số + % Số ngược) % 100',
    có: (nhóm) => nhóm.có_tổng_chia,
    lô: (nhóm) => nhóm.lô_tổng_chia,
    lời_lỗ: (nhóm) => lời_lỗ_chia(nhóm.số_đài_tổng_chia, nhóm.lô_tổng_chia),
  },
]
const làm_tròn = (nghìn: number) => Math.round(nghìn * 10) / 10 || 0
const hiện_tiền = (nghìn: number) => `${làm_tròn(nghìn) > 0 ? '+' : ''}${chữ_k(làm_tròn(nghìn))}`
const màu_tiền = (nghìn: number) =>
  làm_tròn(nghìn) > 0 ? '#16a34a' : làm_tròn(nghìn) < 0 ? '#dc2626' : 'inherit'

const màu_có = (có: boolean | null) => (có === null ? 'inherit' : có ? '#16a34a' : '#dc2626')
// 'có (2)' = số đó ra 2 lô trong ngày (cộng các đài)
const chữ_có = (có: boolean | null, số_lô: number) =>
  có === null ? '—' : có ? `có (${số_lô})` : 'không'
// Như chữ_có, thêm số lần không liên tiếp: "có (1) sau 3 không", "không (lần 2)", "— (đã không 4)"
const chữ_có_theo_chuỗi = (có: boolean | null, số_lô: number, chuỗi_không: number) =>
  có === null
    ? chuỗi_không > 0
      ? `— (đã không ${chuỗi_không})`
      : '—'
    : có
      ? `có (${số_lô}) sau ${chuỗi_không} không`
      : `không (lần ${chuỗi_không})`

type Lượt_Quay_Lại = {
  ngày: string // ngày số đó ra (sau một thời gian vắng)
  thời_điểm: number
  số: string
  quay_lại_sau: number // lần ra trước cách bao nhiêu ngày
  dự_đoán: string // số + 1
  ngày_kế: string
  có: boolean | null // null = ngày kế chưa có kết quả
  lô: number // số lô của số dự đoán trong ngày kế (cộng các đài)
  số_đài_kế: number // 3 đài, thứ 7 là 4 đài
  dự_đoán_2: string // số + 2
  có_2: boolean | null
  lô_2: number
  hạng: 1 | 2 // hạng 1 = quay lại sau lớn nhất trong ngày, hạng 2 = lớn thứ nhì
}
// Lọc theo hạng quay lại: '' = cả hạng 1 và hạng 2
const lọc_hạng_quay_lại = ref<'' | '1' | '2'>('')
// Lọc dự đoán: '' = cả số + 1 và số + 2 (ẩn các cột và dòng tổng của loại không chọn)
const lọc_cộng_quay_lại = ref<'' | '1' | '2'>('')
// Lọc theo thứ của ngày kế (ngày dự đoán): '' = tất cả; 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7
const thứ_lọc_quay_lại = ref<'' | number>('')

// Thống kê: mỗi ngày chỉ lấy 2 số vừa ra mà quay lại sau LỚN NHẤT trong ngày đó (bằng nhau thì lấy số nhỏ trước),
// dự đoán số + 1 cho ngày kế rồi kiểm tra ngày kế có ra không.
const các_lượt_quay_lại = computed<Lượt_Quay_Lại[]>(() => {
  // lịch sử đến hết năm đang chọn (gồm cả các năm trước để khoảng cách liên tục qua năm mới)
  const theo_ngày = new Map<number, { ngày: string; số_đài: number; đếm: Map<string, number> }>()
  for (const hàng of các_hàng_đến_năm.value) {
    const thời_điểm = đổi_ngày_thành_số(hàng[1])
    const nhóm = theo_ngày.get(thời_điểm) ?? {
      ngày: hàng[1],
      số_đài: 0,
      đếm: new Map<string, number>(),
    }
    nhóm.số_đài++
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(thời_điểm, nhóm)
  }

  const lần_trước = new Map<string, number>()
  const kết_quả: Lượt_Quay_Lại[] = []
  for (const thời_điểm of [...theo_ngày.keys()].sort((a, b) => a - b)) {
    const nhóm = theo_ngày.get(thời_điểm)!
    const trong_năm = !năm_lọc.value || nhóm.ngày.slice(-4) === năm_lọc.value
    const các_lượt_trong_ngày: Lượt_Quay_Lại[] = []
    for (const số of nhóm.đếm.keys()) {
      const trước = lần_trước.get(số)
      lần_trước.set(số, thời_điểm)
      if (trước === undefined || !trong_năm) continue
      if (
        thứ_lọc_quay_lại.value !== '' &&
        new Date(thời_điểm + MILI_GIÂY_MỖI_NGÀY).getUTCDay() !== thứ_lọc_quay_lại.value
      ) {
        continue
      }
      const quay_lại_sau = Math.round((thời_điểm - trước) / MILI_GIÂY_MỖI_NGÀY)
      const dự_đoán = hai_chữ_số((Number(số) + 1) % 100)
      const dự_đoán_2 = hai_chữ_số((Number(số) + 2) % 100)
      const kế = theo_ngày.get(thời_điểm + MILI_GIÂY_MỖI_NGÀY)
      các_lượt_trong_ngày.push({
        ngày: nhóm.ngày,
        thời_điểm,
        số,
        quay_lại_sau,
        dự_đoán,
        ngày_kế: đổi_thời_điểm_thành_ngày(thời_điểm + MILI_GIÂY_MỖI_NGÀY),
        có: kế ? (kế.đếm.get(dự_đoán) ?? 0) > 0 : null,
        lô: kế?.đếm.get(dự_đoán) ?? 0,
        hạng: 1,
        dự_đoán_2,
        có_2: kế ? (kế.đếm.get(dự_đoán_2) ?? 0) > 0 : null,
        lô_2: kế?.đếm.get(dự_đoán_2) ?? 0,
        số_đài_kế:
          kế?.số_đài ?? (new Date(thời_điểm + MILI_GIÂY_MỖI_NGÀY).getUTCDay() === 6 ? 4 : 3),
      })
    }
    các_lượt_trong_ngày.sort((a, b) => b.quay_lại_sau - a.quay_lại_sau || a.số.localeCompare(b.số))
    các_lượt_trong_ngày.slice(0, 2).forEach((lượt, vị_trí) => {
      lượt.hạng = vị_trí === 0 ? 1 : 2
      if (!lọc_hạng_quay_lại.value || lọc_hạng_quay_lại.value === String(lượt.hạng)) {
        kết_quả.push(lượt)
      }
    })
  }
  return kết_quả.sort((a, b) => b.thời_điểm - a.thời_điểm || a.số.localeCompare(b.số))
})

const tiền_lượt = (lượt: Lượt_Quay_Lại) =>
  lượt.lô * bảng_giá.value.thưởng_2_số - lượt.số_đài_kế * bảng_giá.value.lô
const tiền_lượt_2 = (lượt: Lượt_Quay_Lại) =>
  lượt.lô_2 * bảng_giá.value.thưởng_2_số - lượt.số_đài_kế * bảng_giá.value.lô
const thống_kê_quay_lại = computed(() => {
  const đã_có = các_lượt_quay_lại.value.filter((lượt) => lượt.có !== null)
  const lô = đã_có.reduce((tổng, lượt) => tổng + lượt.lô, 0)
  const vốn_tổng = đã_có.reduce((tổng, lượt) => tổng + lượt.số_đài_kế * bảng_giá.value.lô, 0)
  const lô_2 = đã_có.reduce((tổng, lượt) => tổng + lượt.lô_2, 0)
  return {
    cộng_2: {
      số_có: đã_có.filter((lượt) => lượt.có_2).length,
      lô: lô_2,
      lời_lỗ: lô_2 * bảng_giá.value.thưởng_2_số - vốn_tổng,
    },
    số_lượt: đã_có.length,
    số_có: đã_có.filter((lượt) => lượt.có).length,
    lô,
    vốn: vốn_tổng,
    lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn_tổng,
  }
})

type Dòng_Năm_Trước = {
  ngày: string
  thời_điểm: number
  ngày_năm_trước: string // cùng ngày/tháng của năm trước
  // các số đã ra ngày đó năm trước; có = hôm nay cũng ra; mọi_năm = số đó cũng ra vào cùng ngày của mọi năm trước nữa
  // (ví dụ 2024) có dữ liệu, ít nhất 1 năm
  các_số: { số: string; lô_trước: number; có: boolean; lô_nay: number; mọi_năm: boolean }[]
  // các số năm trước của NGÀY HÔM TRƯỚC mà chính ngày hôm trước CHƯA ra (cùng cách chia 1 lô, 2 lô, từ 3 lô như cột các
  // số năm trước); có = hôm nay (tức "ngày mai" của hôm trước) có ra, lô_nay = số lô hôm nay
  hôm_trước: { số: string; lô_trước: number; có: boolean; lô_nay: number }[]
  số_trùng: number
  số_chỉ_2_lô: number // số các số chỉ ra đúng 2 lô năm trước
  số_chỉ_2_lô_ra_lại: number // trong đó bao nhiêu số hôm nay ra lại
  lời_lỗ_chỉ_2_lô: number | null // chỉ mua các số chỉ ra đúng 2 lô năm trước ở mọi đài của ngày; null = chưa có kết quả
  vốn_chỉ_2_lô: number
  số_từ_3_lô: number
  số_từ_3_lô_ra_lại: number
  lời_lỗ_từ_3_lô: number | null
  vốn_từ_3_lô: number
  số_chỉ_1_lô: number // số các số chỉ ra đúng 1 lô năm trước
  số_chỉ_1_lô_ra_lại: number
  lời_lỗ_chỉ_1_lô: number | null
  vốn_chỉ_1_lô: number
  số_từ_4_lô: number
  số_từ_4_lô_ra_lại: number
  lời_lỗ_từ_4_lô: number | null
  vốn_từ_4_lô: number
  số_từ_5_lô: number
  số_từ_5_lô_ra_lại: number
  lời_lỗ_từ_5_lô: number | null
  vốn_từ_5_lô: number
  vốn: number // nghìn đồng: mua tất cả các số trên ở mọi đài của ngày
  lời_lỗ: number | null // null = ngày hiện tại chưa có kết quả
  // các số nằm giữa đúng 2 số năm trước cách nhau 2 (13 và 15 thì có 14; 12 và 15 thì không), số đó chưa có trong danh sách
  các_số_giữa: { số: string; có: boolean; lô_nay: number }[]
  lời_lỗ_số_giữa: number | null // chỉ mua các số giữa ở mọi đài của ngày; null = chưa có kết quả
  vốn_mỗi_số: number // mua 1 số ở mọi đài của ngày (số đài × giá mỗi đài)
  thưởng_mỗi_lô: number
  nhãn_xem_trước: string // 'hôm nay' | 'ngày mai' cho dòng xem trước, '' cho dòng đã có kết quả
  chưa_có_kết_quả: boolean // ngày hiện tại chưa có kết quả: hiện 0/N và các số năm trước (không tô xanh/đỏ)
}

// So từng ngày với cùng ngày/tháng của năm trước: những số đã ra hôm đó năm trước, năm nay có ra lại không.
// Chỉ có dòng khi dữ liệu có cả hai năm (29/02 không có ngày tương ứng thì bỏ qua).
// So sánh theo 2 hoặc 3 số cuối của giải (3 số cuối bỏ qua giải 8 chỉ có 2 chữ số)
const số_chữ_số_so_sánh = ref<2 | 3>(2)
// Tiền tính bằng nghìn đồng, mua 1 số ở 1 đài. Giá mua 15k cho cả 2 và 3 số;
// tiền thưởng 1 lô: 2 số 80k, 3 số 600k
const giá_so_sánh = (độ_dài: 2 | 3) => ({
  giá_mỗi_đài: bảng_giá.value.lô,
  tiền_thưởng_mỗi_lô: độ_dài === 2 ? bảng_giá.value.thưởng_2_số : bảng_giá.value.thưởng_3_số,
})
// Số m chưa có trong danh sách mà m−1 và m+1 đều có (không nối vòng 99 với 00)
const tìm_số_giữa = (các_số: string[], độ_dài: number) => {
  const tập = new Set(các_số.map(Number))
  const giữa: string[] = []
  for (let m = 1; m < 10 ** độ_dài - 1; m++) {
    if (!tập.has(m) && tập.has(m - 1) && tập.has(m + 1)) giữa.push(String(m).padStart(độ_dài, '0'))
  }
  return giữa
}
const các_dòng_năm_trước = computed<Dòng_Năm_Trước[]>(() => {
  const độ_dài = số_chữ_số_so_sánh.value
  const giá = giá_so_sánh(độ_dài)
  const theo_ngày = new Map<string, Map<string, number>>() // ngày DD/MM/YYYY -> (số -> số lô)
  const số_đài_theo_ngày = new Map<string, number>() // ngày -> số đài (3, thứ 7 là 4)
  for (const hàng of tất_cả_hàng.value) {
    số_đài_theo_ngày.set(hàng[1], (số_đài_theo_ngày.get(hàng[1]) ?? 0) + 1)
    const đếm = theo_ngày.get(hàng[1]) ?? new Map<string, number>()
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < độ_dài) continue
      const số = giải.slice(-độ_dài)
      đếm.set(số, (đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], đếm)
  }
  // Số có ra vào cùng ngày của mọi năm trước năm ngoái (có dữ liệu) không; cần ít nhất 1 năm để so
  const năm_sớm_nhất = Math.min(...[...theo_ngày.keys()].map((ngày) => Number(ngày.slice(-4))))
  const luôn_có_ở_mọi_năm = (ngày: string, số: string) => {
    let đã_xét = 0
    let ngày_xét = lấy_ngày_năm_trước(lấy_ngày_năm_trước(ngày))
    while (Number(ngày_xét.slice(-4)) >= năm_sớm_nhất) {
      const nhóm = theo_ngày.get(ngày_xét)
      if (nhóm) {
        if (!nhóm.has(số)) return false
        đã_xét++
      }
      ngày_xét = lấy_ngày_năm_trước(ngày_xét)
    }
    return đã_xét > 0
  }

  // Các số năm trước của ngày hôm trước (D − 1), xét xem ngày D (hôm_nay; chưa có kết quả thì không có) có ra lại không
  const tính_hôm_trước = (ngày: string, hôm_nay?: Map<string, number>) => {
    const ngày_hôm_trước = đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(ngày) - MILI_GIÂY_MỖI_NGÀY)
    const của_hôm_trước = theo_ngày.get(lấy_ngày_năm_trước(ngày_hôm_trước))
    const đã_ra_hôm_trước = theo_ngày.get(ngày_hôm_trước) // kết quả của chính ngày hôm trước
    // chỉ giữ các số hôm trước CHƯA ra ở ngày hôm trước (số đã ra rồi thì không liệt kê nữa)
    return [...(của_hôm_trước?.entries() ?? [])]
      .filter(([số]) => !đã_ra_hôm_trước?.has(số))
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([số, lô_trước]) => ({
        số,
        lô_trước,
        có: hôm_nay?.has(số) ?? false,
        lô_nay: hôm_nay?.get(số) ?? 0,
      }))
  }

  const kết_quả: Dòng_Năm_Trước[] = []
  for (const [ngày, hôm_nay] of theo_ngày) {
    if (năm_lọc.value && ngày.slice(-4) !== năm_lọc.value) continue
    const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
    const năm_trước = theo_ngày.get(ngày_năm_trước)
    if (!năm_trước) continue
    const các_số = [...năm_trước.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([số, lô_trước]) => ({
        số,
        lô_trước,
        có: hôm_nay.has(số),
        lô_nay: hôm_nay.get(số) ?? 0,
        mọi_năm: luôn_có_ở_mọi_năm(ngày, số),
      }))
    const hôm_trước = tính_hôm_trước(ngày, hôm_nay)
    const vốn = các_số.length * (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài
    const thưởng = các_số.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    const các_số_chỉ_1_lô = các_số.filter((mục) => mục.lô_trước === 1)
    const vốn_chỉ_1_lô =
      các_số_chỉ_1_lô.length * (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài
    const thưởng_chỉ_1_lô =
      các_số_chỉ_1_lô.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    const các_số_chỉ_2_lô = các_số.filter((mục) => mục.lô_trước === 2)
    const vốn_chỉ_2_lô =
      các_số_chỉ_2_lô.length * (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài
    const thưởng_chỉ_2_lô =
      các_số_chỉ_2_lô.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    const các_số_từ_3_lô = các_số.filter((mục) => mục.lô_trước >= 3)
    const vốn_từ_3_lô = các_số_từ_3_lô.length * (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài
    const thưởng_từ_3_lô =
      các_số_từ_3_lô.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    const các_số_từ_4_lô = các_số.filter((mục) => mục.lô_trước >= 4)
    const vốn_từ_4_lô = các_số_từ_4_lô.length * (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài
    const thưởng_từ_4_lô =
      các_số_từ_4_lô.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    const các_số_từ_5_lô = các_số.filter((mục) => mục.lô_trước >= 5)
    const vốn_từ_5_lô = các_số_từ_5_lô.length * (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài
    const thưởng_từ_5_lô =
      các_số_từ_5_lô.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    const các_số_giữa = tìm_số_giữa(
      các_số.map((mục) => mục.số),
      độ_dài,
    ).map((số) => ({ số, có: hôm_nay.has(số), lô_nay: hôm_nay.get(số) ?? 0 }))
    const vốn_số_giữa = các_số_giữa.length * (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài
    const thưởng_số_giữa =
      các_số_giữa.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    kết_quả.push({
      ngày,
      thời_điểm: đổi_ngày_thành_số(ngày),
      ngày_năm_trước,
      các_số,
      hôm_trước,
      các_số_giữa,
      lời_lỗ_số_giữa: thưởng_số_giữa - vốn_số_giữa,
      số_trùng: các_số.filter((mục) => mục.có).length,
      số_chỉ_1_lô: các_số_chỉ_1_lô.length,
      số_chỉ_1_lô_ra_lại: các_số_chỉ_1_lô.filter((mục) => mục.có).length,
      lời_lỗ_chỉ_1_lô: thưởng_chỉ_1_lô - vốn_chỉ_1_lô,
      vốn_chỉ_1_lô,
      số_chỉ_2_lô: các_số.filter((mục) => mục.lô_trước === 2).length,
      số_chỉ_2_lô_ra_lại: các_số.filter((mục) => mục.lô_trước === 2 && mục.có).length,
      lời_lỗ_chỉ_2_lô: thưởng_chỉ_2_lô - vốn_chỉ_2_lô,
      vốn_chỉ_2_lô,
      số_từ_3_lô: các_số_từ_3_lô.length,
      số_từ_3_lô_ra_lại: các_số_từ_3_lô.filter((mục) => mục.có).length,
      lời_lỗ_từ_3_lô: thưởng_từ_3_lô - vốn_từ_3_lô,
      vốn_từ_3_lô,
      số_từ_4_lô: các_số_từ_4_lô.length,
      số_từ_4_lô_ra_lại: các_số_từ_4_lô.filter((mục) => mục.có).length,
      lời_lỗ_từ_4_lô: thưởng_từ_4_lô - vốn_từ_4_lô,
      vốn_từ_4_lô,
      số_từ_5_lô: các_số_từ_5_lô.length,
      số_từ_5_lô_ra_lại: các_số_từ_5_lô.filter((mục) => mục.có).length,
      lời_lỗ_từ_5_lô: thưởng_từ_5_lô - vốn_từ_5_lô,
      vốn_từ_5_lô,
      vốn,
      lời_lỗ: thưởng - vốn,
      vốn_mỗi_số: (số_đài_theo_ngày.get(ngày) ?? 0) * giá.giá_mỗi_đài,
      thưởng_mỗi_lô: giá.tiền_thưởng_mỗi_lô,
      nhãn_xem_trước: '',
      chưa_có_kết_quả: false,
    })
  }

  // Hôm nay (nếu chưa có kết quả) và ngày mai vẫn hiện, để xem trước các số của cùng ngày năm trước
  for (const [nhãn, số_ngày_cộng] of [
    ['hôm nay', 0],
    ['ngày mai', 1],
  ] as const) {
    const bây_giờ = new Date()
    bây_giờ.setDate(bây_giờ.getDate() + số_ngày_cộng)
    const hôm_nay_chuỗi = `${hai_chữ_số(bây_giờ.getDate())}/${hai_chữ_số(bây_giờ.getMonth() + 1)}/${bây_giờ.getFullYear()}`
    if (
      theo_ngày.has(hôm_nay_chuỗi) ||
      (năm_lọc.value && năm_lọc.value !== hôm_nay_chuỗi.slice(-4))
    ) {
      continue
    }
    const ngày_năm_trước = lấy_ngày_năm_trước(hôm_nay_chuỗi)
    const năm_trước = theo_ngày.get(ngày_năm_trước)
    if (năm_trước) {
      kết_quả.push({
        ngày: hôm_nay_chuỗi,
        hôm_trước: tính_hôm_trước(hôm_nay_chuỗi),
        nhãn_xem_trước: nhãn,
        các_số_giữa: tìm_số_giữa([...năm_trước.keys()], độ_dài).map((số) => ({
          số,
          có: false,
          lô_nay: 0,
        })),
        lời_lỗ_số_giữa: null,
        vốn_mỗi_số: 0,
        thưởng_mỗi_lô: giá.tiền_thưởng_mỗi_lô,
        thời_điểm: đổi_ngày_thành_số(hôm_nay_chuỗi),
        ngày_năm_trước,
        các_số: [...năm_trước.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([số, lô_trước]) => ({
            số,
            lô_trước,
            có: false,
            lô_nay: 0,
            mọi_năm: luôn_có_ở_mọi_năm(hôm_nay_chuỗi, số),
          })),
        số_trùng: 0,
        số_chỉ_1_lô: [...năm_trước.values()].filter((lô) => lô === 1).length,
        số_chỉ_1_lô_ra_lại: 0,
        lời_lỗ_chỉ_1_lô: null,
        vốn_chỉ_1_lô: 0,
        số_chỉ_2_lô: [...năm_trước.values()].filter((lô) => lô === 2).length,
        số_chỉ_2_lô_ra_lại: 0,
        lời_lỗ_chỉ_2_lô: null,
        vốn_chỉ_2_lô: 0,
        vốn_từ_3_lô: 0,
        số_từ_3_lô: [...năm_trước.values()].filter((lô) => lô >= 3).length,
        số_từ_3_lô_ra_lại: 0,
        lời_lỗ_từ_3_lô: null,
        số_từ_4_lô: [...năm_trước.values()].filter((lô) => lô >= 4).length,
        số_từ_4_lô_ra_lại: 0,
        lời_lỗ_từ_4_lô: null,
        vốn_từ_4_lô: 0,
        số_từ_5_lô: [...năm_trước.values()].filter((lô) => lô >= 5).length,
        số_từ_5_lô_ra_lại: 0,
        lời_lỗ_từ_5_lô: null,
        vốn_từ_5_lô: 0,
        vốn: 0,
        lời_lỗ: null,
        chưa_có_kết_quả: true,
      })
    }
  }
  return kết_quả.sort((a, b) => b.thời_điểm - a.thời_điểm)
})
// Bộ lọc theo số năm trước: nhập "30(2)" (số 30 đã ra đúng 2 lô năm trước) hoặc "30" (bất kỳ số lô),
// đúng cú pháp thì thành 1 nút; bấm nút để bật/tắt lọc, các ngày hiện ra là ngày có ít nhất 1 số khớp nút đang bật
type Bộ_Lọc_Số = { số: string; lô: number | null; bật: boolean }
const nhập_bộ_lọc_số = ref('')
const lỗi_bộ_lọc_số = ref(false)
// Lưu trong localStorage, tách riêng cho 2 số cuối và 3 số cuối (nút của số này không dùng được cho số kia)
const KHÓA_LƯU_BỘ_LỌC_SỐ = 'loto_bo_loc_so_nam_truoc'
const đọc_bộ_lọc_đã_lưu = (): Record<string, Bộ_Lọc_Số[]> => {
  try {
    const dữ_liệu = JSON.parse(localStorage.getItem(KHÓA_LƯU_BỘ_LỌC_SỐ) ?? '{}')
    const kết_quả: Record<string, Bộ_Lọc_Số[]> = {}
    for (const độ_dài of ['2', '3']) {
      const danh_sách: unknown = dữ_liệu?.[độ_dài]
      kết_quả[độ_dài] = Array.isArray(danh_sách)
        ? danh_sách
            .filter(
              (mục) =>
                typeof mục?.số === 'string' &&
                mục.số.length === Number(độ_dài) &&
                (mục.lô === null || typeof mục.lô === 'number'),
            )
            .map((mục) => ({ số: mục.số, lô: mục.lô, bật: mục.bật !== false }))
        : []
    }
    return kết_quả
  } catch {
    return { '2': [], '3': [] }
  }
}
const bộ_lọc_đã_lưu = đọc_bộ_lọc_đã_lưu()
const các_bộ_lọc_số = ref<Bộ_Lọc_Số[]>(bộ_lọc_đã_lưu[String(số_chữ_số_so_sánh.value)] ?? [])
watch(
  các_bộ_lọc_số,
  (danh_sách) => {
    bộ_lọc_đã_lưu[String(số_chữ_số_so_sánh.value)] = danh_sách.map((mục) => ({ ...mục }))
    try {
      localStorage.setItem(KHÓA_LƯU_BỘ_LỌC_SỐ, JSON.stringify(bộ_lọc_đã_lưu))
    } catch {
      // không lưu được (chế độ riêng tư, bị chặn): vẫn dùng bình thường, chỉ không nhớ lại
    }
  },
  { deep: true },
)
const nhãn_bộ_lọc = (bộ_lọc: Bộ_Lọc_Số) =>
  bộ_lọc.lô === null ? bộ_lọc.số : `${bộ_lọc.số}(${bộ_lọc.lô})`
const thêm_bộ_lọc_số = () => {
  const khớp = new RegExp(`^(\\d{${số_chữ_số_so_sánh.value}})(?:\\((\\d{1,2})\\))?$`).exec(
    nhập_bộ_lọc_số.value.trim(),
  )
  if (!khớp) {
    lỗi_bộ_lọc_số.value = nhập_bộ_lọc_số.value.trim() !== ''
    return
  }
  lỗi_bộ_lọc_số.value = false
  const lô = khớp[2] === undefined ? null : Number(khớp[2])
  const bộ_lọc: Bộ_Lọc_Số = { số: khớp[1], lô, bật: true }
  if (!các_bộ_lọc_số.value.some((mục) => nhãn_bộ_lọc(mục) === nhãn_bộ_lọc(bộ_lọc))) {
    các_bộ_lọc_số.value.push(bộ_lọc)
  }
  nhập_bộ_lọc_số.value = ''
}
// đổi giữa 2 và 3 số cuối thì chuyển sang bộ nút của độ dài đó
watch(số_chữ_số_so_sánh, (độ_dài) => {
  các_bộ_lọc_số.value = (bộ_lọc_đã_lưu[String(độ_dài)] ?? []).map((mục) => ({ ...mục }))
  nhập_bộ_lọc_số.value = ''
  lỗi_bộ_lọc_số.value = false
})
const khớp_bộ_lọc_đang_bật = (mục: { số: string; lô_trước: number }) =>
  các_bộ_lọc_số.value.some(
    (lọc) => lọc.bật && lọc.số === mục.số && (lọc.lô === null || lọc.lô === mục.lô_trước),
  )
const có_bộ_lọc_đang_bật = computed(() => các_bộ_lọc_số.value.some((mục) => mục.bật))
// Các số của dòng khớp bộ lọc đang bật, và lời/lỗ nếu chỉ mua các số đó (null = chưa có kết quả)
const các_số_khớp_lọc = (dòng: Dòng_Năm_Trước) => dòng.các_số.filter(khớp_bộ_lọc_đang_bật)
const lời_lỗ_số_lọc = (dòng: Dòng_Năm_Trước) => {
  if (dòng.chưa_có_kết_quả) return null
  const các_số = các_số_khớp_lọc(dòng)
  const lô = các_số.reduce((tổng, mục) => tổng + mục.lô_nay, 0)
  return lô * dòng.thưởng_mỗi_lô - các_số.length * dòng.vốn_mỗi_số
}
// Lọc theo thứ của ngày hiện tại: '' = tất cả; 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7
const thứ_lọc_năm_trước = ref<'' | number>('')
// Số ★ chia theo số lô năm trước: 1 sao = số ★ ra đúng 1 lô, 2 sao = đúng 2 lô (ví dụ 27(2)★), 3 sao = từ 3 lô trở lên
const CÁC_NHÓM_SAO: { nhãn: string; đúng: (lô_trước: number) => boolean }[] = [
  { nhãn: 'Số 1★ ra lại', đúng: (lô) => lô === 1 },
  { nhãn: 'Số 2★ ra lại', đúng: (lô) => lô === 2 },
  { nhãn: 'Số 3★ ra lại', đúng: (lô) => lô >= 3 },
]
// Mua các số ★ của nhóm ở mọi đài của ngày (15k mỗi số mỗi đài, trúng 80k mỗi lô, cộng mọi đài): số ★, số ra lại,
// vốn và lời/lỗ (null = chưa có kết quả)
const tính_nhóm_sao = (dòng: Dòng_Năm_Trước, đúng: (lô_trước: number) => boolean) => {
  const các_số = dòng.các_số.filter((mục) => mục.mọi_năm && đúng(mục.lô_trước))
  const vốn = các_số.length * dòng.vốn_mỗi_số
  return {
    số: các_số.length,
    ra_lại: các_số.filter((mục) => mục.có).length,
    vốn,
    lời_lỗ: dòng.chưa_có_kết_quả
      ? null
      : các_số.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * dòng.thưởng_mỗi_lô - vốn,
  }
}
// Điều kiện khi bật nhiều nút lọc số: 'hoặc' = ngày có ít nhất 1 số khớp (như trước); 'và' = ngày phải có đủ mọi số
const chế_độ_lọc_số = ref<'hoặc' | 'và'>('hoặc')
const các_dòng_năm_trước_hiển_thị = computed(() => {
  const theo_thứ =
    thứ_lọc_năm_trước.value === ''
      ? các_dòng_năm_trước.value
      : các_dòng_năm_trước.value.filter(
          (dòng) => new Date(dòng.thời_điểm).getUTCDay() === thứ_lọc_năm_trước.value,
        )
  const đang_bật = các_bộ_lọc_số.value.filter((mục) => mục.bật)
  if (đang_bật.length === 0) return theo_thứ
  const có_số = (dòng: Dòng_Năm_Trước, lọc: Bộ_Lọc_Số) =>
    dòng.các_số.some(
      (mục) => lọc.số === mục.số && (lọc.lô === null || lọc.lô === mục.lô_trước),
    )
  return chế_độ_lọc_số.value === 'và'
    ? theo_thứ.filter((dòng) => đang_bật.every((lọc) => có_số(dòng, lọc)))
    : theo_thứ.filter((dòng) => dòng.các_số.some(khớp_bộ_lọc_đang_bật))
})
// Đài nào đánh theo đài đó (dùng cho "chỉ 2 lô" và "từ 3 lô"): số ra đủ lô (cộng các đài) cùng ngày năm trước, ra ở những đài nào thì chỉ mua
// bấy nhiêu đài. Hai ngày khác thứ nên khác đài: ghép theo vị trí (đài thứ i năm trước -> đài thứ i hôm nay, theo thứ
// tự trong sheet); vị trí hôm nay không có đài thì không mua
const tên_đài_đúng = (đài: string, thời_điểm: number) =>
  SỬA_TÊN_ĐÀI.find((mục) => mục.đài === đài && mục.thứ === new Date(thời_điểm).getUTCDay())
    ?.thành ?? đài
const tính_mua_theo_đài = (đúng_lô: (lô_trước: number) => boolean) => {
  const độ_dài = số_chữ_số_so_sánh.value
  const giá = giá_so_sánh(độ_dài)
  const đài_theo_ngày = new Map<string, { đài: string; đếm: Map<string, number> }[]>()
  for (const hàng of tất_cả_hàng.value) {
    const đếm = new Map<string, number>()
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < độ_dài) continue
      const số = giải.slice(-độ_dài)
      đếm.set(số, (đếm.get(số) ?? 0) + 1)
    }
    const danh_sách = đài_theo_ngày.get(hàng[1]) ?? []
    danh_sách.push({ đài: hàng[0], đếm })
    đài_theo_ngày.set(hàng[1], danh_sách)
  }
  const các_ngày_có = [...đài_theo_ngày.keys()]
    .map((ngày) => ({ ngày, lúc: đổi_ngày_thành_số(ngày) }))
    .sort((a, b) => b.lúc - a.lúc)
  return new Map(
    các_dòng_năm_trước.value.map((dòng) => {
      const năm_trước = đài_theo_ngày.get(dòng.ngày_năm_trước) ?? []
      const hôm_nay = đài_theo_ngày.get(dòng.ngày)
      // chưa có kết quả: lấy tên đài của cùng thứ gần nhất
      const cùng_thứ = các_ngày_có.find(
        (mục) =>
          mục.lúc < dòng.thời_điểm &&
          new Date(mục.lúc).getUTCDay() === new Date(dòng.thời_điểm).getUTCDay(),
      )
      const đài_mua = hôm_nay ?? đài_theo_ngày.get(cùng_thứ?.ngày ?? '') ?? []
      const các_số = dòng.các_số
        .filter((mục) => đúng_lô(mục.lô_trước))
        .map(({ số }) => ({
          số,
          mua: năm_trước.flatMap((đài_cũ, vị_trí) => {
            // đúng thứ: cùng bộ đài nên ghép theo tên; đúng ngày: khác đài nên ghép theo vị trí
            const đài =
              kiểu_năm_trước.value === 'đúng_thứ'
                ? đài_mua.find(
                    (mục) =>
                      tên_đài_đúng(mục.đài, dòng.thời_điểm) ===
                      tên_đài_đúng(đài_cũ.đài, đổi_ngày_thành_số(dòng.ngày_năm_trước)),
                  )
                : đài_mua[vị_trí]
            if (!đài_cũ.đếm.has(số) || !đài) return []
            return [{ đài: đài.đài, lô: hôm_nay ? (đài.đếm.get(số) ?? 0) : 0 }]
          }),
        }))
      const các_lượt = các_số.flatMap((mục) => mục.mua)
      const vốn = các_lượt.length * giá.giá_mỗi_đài
      const lô = các_lượt.reduce((tổng, lượt) => tổng + lượt.lô, 0)
      return [
        dòng.ngày,
        { các_số, vốn, lời_lỗ: hôm_nay ? lô * giá.tiền_thưởng_mỗi_lô - vốn : null },
      ] as const
    }),
  )
}
const theo_đài_chỉ_2_lô = computed(() => tính_mua_theo_đài((lô) => lô === 2))
const theo_đài_từ_3_lô = computed(() => tính_mua_theo_đài((lô) => lô >= 3))
// Bấm vào dòng % của một nhóm (chỉ 1 lô, từ 3 lô, ...) để mở/đóng bảng chia theo tháng
const các_nhóm_đang_mở = ref<string[]>([])
const bật_tắt_nhóm = (nhãn: string) => {
  các_nhóm_đang_mở.value = các_nhóm_đang_mở.value.includes(nhãn)
    ? các_nhóm_đang_mở.value.filter((mục) => mục !== nhãn)
    : [...các_nhóm_đang_mở.value, nhãn]
}
const thống_kê_năm_trước = computed(() => {
  // ngày chưa có kết quả không tính vào thống kê
  const các_dòng = các_dòng_năm_trước_hiển_thị.value.filter((dòng) => !dòng.chưa_có_kết_quả)
  const tổng_số = các_dòng.reduce((tổng, dòng) => tổng + dòng.các_số.length, 0)
  const số_trùng = các_dòng.reduce((tổng, dòng) => tổng + dòng.số_trùng, 0)
  const nhóm_lô = (
    số: (dòng: Dòng_Năm_Trước) => number,
    ra_lại: (dòng: Dòng_Năm_Trước) => number,
    vốn: (dòng: Dòng_Năm_Trước) => number,
    lời_lỗ: (dòng: Dòng_Năm_Trước) => number | null,
  ) => {
    const tổng = các_dòng.reduce((t, dòng) => t + số(dòng), 0)
    const trùng = các_dòng.reduce((t, dòng) => t + ra_lại(dòng), 0)
    // chia theo tháng (khóa năm-tháng, xếp từ tháng đầu đến tháng cuối) để xem vốn và lời/lỗ từng tháng
    const theo_tháng_map = new Map<
      string,
      { nhãn: string; tổng_số: number; số_trùng: number; vốn: number; lời_lỗ: number }
    >()
    for (const dòng of các_dòng) {
      const [, tháng, năm] = dòng.ngày.split('/')
      const khóa = `${năm}-${tháng}`
      const mục = theo_tháng_map.get(khóa) ?? {
        nhãn: `Tháng ${tháng}/${năm}`,
        tổng_số: 0,
        số_trùng: 0,
        vốn: 0,
        lời_lỗ: 0,
      }
      mục.tổng_số += số(dòng)
      mục.số_trùng += ra_lại(dòng)
      mục.vốn += vốn(dòng)
      mục.lời_lỗ += lời_lỗ(dòng) ?? 0
      theo_tháng_map.set(khóa, mục)
    }
    const theo_tháng = [...theo_tháng_map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, mục]) => ({
        ...mục,
        tỉ_lệ: mục.tổng_số ? (mục.số_trùng / mục.tổng_số) * 100 : 0,
      }))
    return {
      tổng_số: tổng,
      số_trùng: trùng,
      tỉ_lệ: tổng ? (trùng / tổng) * 100 : 0,
      vốn: các_dòng.reduce((t, dòng) => t + vốn(dòng), 0),
      lời_lỗ: các_dòng.reduce((t, dòng) => t + (lời_lỗ(dòng) ?? 0), 0),
      theo_tháng,
    }
  }
  // nhóm mua theo đài: đơn vị đếm là lượt mua (1 số ở 1 đài), "ra lại" = lượt có lô
  const nhóm_theo_đài = (theo_ngày: ReturnType<typeof tính_mua_theo_đài>) => {
    const lượt = (dòng: Dòng_Năm_Trước) =>
      theo_ngày.get(dòng.ngày)?.các_số.flatMap((mục) => mục.mua) ?? []
    return nhóm_lô(
      (dòng) => lượt(dòng).length,
      (dòng) => lượt(dòng).filter((mục) => mục.lô > 0).length,
      (dòng) => theo_ngày.get(dòng.ngày)?.vốn ?? 0,
      (dòng) => theo_ngày.get(dòng.ngày)?.lời_lỗ ?? null,
    )
  }
  return {
    chỉ_2_lô_theo_đài: nhóm_theo_đài(theo_đài_chỉ_2_lô.value),
    từ_3_lô_theo_đài: nhóm_theo_đài(theo_đài_từ_3_lô.value),
    số_ngày: các_dòng.length,
    tổng_số,
    số_trùng,
    vốn: các_dòng.reduce((tổng, dòng) => tổng + dòng.vốn, 0),
    lời_lỗ: các_dòng.reduce((tổng, dòng) => tổng + (dòng.lời_lỗ ?? 0), 0),
    tỉ_lệ: tổng_số ? (số_trùng / tổng_số) * 100 : 0,
    // số ★ chia theo 1 sao, 2 sao, 3 sao (từ 3 lô); cùng dạng với các nhóm bên dưới
    sao: CÁC_NHÓM_SAO.map((nhóm) => ({
      nhãn: nhóm.nhãn.replace(' ra lại', ''),
      ...nhóm_lô(
        (dòng) => tính_nhóm_sao(dòng, nhóm.đúng).số,
        (dòng) => tính_nhóm_sao(dòng, nhóm.đúng).ra_lại,
        (dòng) => tính_nhóm_sao(dòng, nhóm.đúng).vốn,
        (dòng) => tính_nhóm_sao(dòng, nhóm.đúng).lời_lỗ,
      ),
    })),
    chỉ_1_lô: nhóm_lô(
      (dòng) => dòng.số_chỉ_1_lô,
      (dòng) => dòng.số_chỉ_1_lô_ra_lại,
      (dòng) => dòng.vốn_chỉ_1_lô,
      (dòng) => dòng.lời_lỗ_chỉ_1_lô,
    ),
    chỉ_2_lô: nhóm_lô(
      (dòng) => dòng.số_chỉ_2_lô,
      (dòng) => dòng.số_chỉ_2_lô_ra_lại,
      (dòng) => dòng.vốn_chỉ_2_lô,
      (dòng) => dòng.lời_lỗ_chỉ_2_lô,
    ),
    từ_3_lô: nhóm_lô(
      (dòng) => dòng.số_từ_3_lô,
      (dòng) => dòng.số_từ_3_lô_ra_lại,
      (dòng) => dòng.vốn_từ_3_lô,
      (dòng) => dòng.lời_lỗ_từ_3_lô,
    ),
    từ_4_lô: nhóm_lô(
      (dòng) => dòng.số_từ_4_lô,
      (dòng) => dòng.số_từ_4_lô_ra_lại,
      (dòng) => dòng.vốn_từ_4_lô,
      (dòng) => dòng.lời_lỗ_từ_4_lô,
    ),
    số_giữa: nhóm_lô(
      (dòng) => dòng.các_số_giữa.length,
      (dòng) => dòng.các_số_giữa.filter((mục) => mục.có).length,
      (dòng) => dòng.các_số_giữa.length * dòng.vốn_mỗi_số,
      (dòng) => dòng.lời_lỗ_số_giữa,
    ),
    số_lọc: nhóm_lô(
      (dòng) => các_số_khớp_lọc(dòng).length,
      (dòng) => các_số_khớp_lọc(dòng).filter((mục) => mục.có).length,
      (dòng) => các_số_khớp_lọc(dòng).length * dòng.vốn_mỗi_số,
      (dòng) => lời_lỗ_số_lọc(dòng),
    ),
    từ_5_lô: nhóm_lô(
      (dòng) => dòng.số_từ_5_lô,
      (dòng) => dòng.số_từ_5_lô_ra_lại,
      (dòng) => dòng.vốn_từ_5_lô,
      (dòng) => dòng.lời_lỗ_từ_5_lô,
    ),
  }
})

// Theo từng đài, tách theo thứ trong tuần: những số (2 hoặc 3 số cuối) ra nhiều nhất trong năm đang chọn
const SỐ_HAY_RA_MỖI_ĐÀI = ref<10 | 20 | 50 | 100>(10)
// 4 số cuối: chỉ các giải có từ 4 chữ số trở lên (16 giải, trừ giải 8 và giải 7); đầu = giải có đúng 4 chữ số (giải 6)
const số_chữ_số_theo_đài = ref<2 | 3 | 4>(2)
// lô = cả 18 số; đầu = giải 8 (2 số cuối) hoặc giải 7 (3 số cuối); cuối = giải đặc biệt; đầu_cuối = cả hai
const chế_độ_theo_đài = ref<'lô' | 'đầu' | 'cuối' | 'đầu_cuối'>('lô')
type Số_Hay_Ra = { số: string; số_lần: number }
type Đài_Hay_Ra = {
  đài: string
  thứ: number // 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7
  số_kỳ: number // số ngày đài này quay vào thứ đó trong năm
  các_số: Số_Hay_Ra[] // nhiều nhất trước; bằng nhau thì xếp theo số
  // thêm 2 dòng cho các độ dài còn lại (vd đang xem 2 số thì có 3 số và 4 số), cùng số lượng hiển thị và cách lọc
  dòng_thêm: { độ_dài: number; các_số: Số_Hay_Ra[] }[]
}
// Tên đài bị ghi nhầm trong sheet: (đài, thứ) -> tên đúng. Ví dụ thứ 5 phải là Bình Thuận (BTH) nhưng sheet ghi BT
// (trùng với Bến Tre quay thứ 3). Chỉ áp dụng cho lựa chọn 6.
const SỬA_TÊN_ĐÀI: { đài: string; thứ: number; thành: string }[] = [
  { đài: 'BT', thứ: 4, thành: 'BTH' },
]
const xếp_hay_ra = (đếm: Map<string, number>) =>
  [...đếm.entries()]
    .map(([số, số_lần]) => ({ số, số_lần }))
    .sort((a, b) => b.số_lần - a.số_lần || a.số.localeCompare(b.số))
    .slice(0, SỐ_HAY_RA_MỖI_ĐÀI.value)
const các_đài_hay_ra = computed<Đài_Hay_Ra[]>(() => {
  const độ_dài_chính = số_chữ_số_theo_đài.value
  const chế_độ = chế_độ_theo_đài.value
  const theo_đài_thứ = new Map<
    string,
    { đài: string; thứ: number; số_kỳ: number; đếm: Map<number, Map<string, number>> }
  >()
  for (const hàng of các_hàng.value) {
    const thứ = new Date(đổi_ngày_thành_số(hàng[1])).getUTCDay()
    const đài = SỬA_TÊN_ĐÀI.find((mục) => mục.đài === hàng[0] && mục.thứ === thứ)?.thành ?? hàng[0]
    const khóa = `${thứ}|${đài}`
    const nhóm = theo_đài_thứ.get(khóa) ?? {
      đài,
      thứ,
      số_kỳ: 0,
      đếm: new Map([2, 3, 4].map((độ_dài) => [độ_dài, new Map<string, number>()])),
    }
    nhóm.số_kỳ++
    for (const độ_dài of [2, 3, 4])
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < độ_dài) continue
      // nhận giải theo độ dài nên không phụ thuộc thứ tự trong sheet: đầu = giải 8 (2 chữ số) khi xem 2 số cuối,
      // giải 7 (3 chữ số) khi xem 3 số cuối; cuối = giải đặc biệt (6 chữ số)
      const là_đầu = giải.length === độ_dài
      const là_cuối = giải.length === 6
      if (chế_độ === 'đầu' && !là_đầu) continue
      if (chế_độ === 'cuối' && !là_cuối) continue
      if (chế_độ === 'đầu_cuối' && !là_đầu && !là_cuối) continue
      const số = giải.slice(-độ_dài)
      const đếm = nhóm.đếm.get(độ_dài)!
      đếm.set(số, (đếm.get(số) ?? 0) + 1)
    }
    theo_đài_thứ.set(khóa, nhóm)
  }
  return [...theo_đài_thứ.values()]
    .map((nhóm) => ({
      đài: nhóm.đài,
      thứ: nhóm.thứ,
      số_kỳ: nhóm.số_kỳ,
      các_số: xếp_hay_ra(nhóm.đếm.get(độ_dài_chính)!),
      dòng_thêm: [2, 3, 4]
        .filter((độ_dài) => độ_dài !== độ_dài_chính)
        .map((độ_dài) => ({ độ_dài, các_số: xếp_hay_ra(nhóm.đếm.get(độ_dài)!) })),
    }))
    .sort((a, b) => a.đài.localeCompare(b.đài))
})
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
// Số ngày có quay xổ số của từng thứ trong năm đang chọn (đếm theo ngày, không theo đài)
const số_ngày_quay_theo_thứ = computed(() => {
  const ngày_theo_thứ = new Map<number, Set<string>>()
  for (const hàng of các_hàng.value) {
    const thứ = new Date(đổi_ngày_thành_số(hàng[1])).getUTCDay()
    const tập = ngày_theo_thứ.get(thứ) ?? new Set<string>()
    tập.add(hàng[1])
    ngày_theo_thứ.set(thứ, tập)
  }
  return ngày_theo_thứ
})
// Lựa chọn 9: xem theo phần chục. Nhóm 0 = 00–09 (hiện là "00"), nhóm n = n0–n9 ("nx").
// Thống kê 2 số của giải 8 (giải có đúng 2 chữ số) và 2 số cuối của giải đặc biệt (giải có 6 chữ số) của từng đài.
const chục_đang_chọn = ref(0)
const THỨ_CÓ_DẤU_SAO = [2, 3, 5] // thứ 3, thứ 4 và thứ 6 (0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7) đánh dấu * trong ô chọn thứ
// Cách mua của 4 cột năm trước (giải 8, giải 7, giải đặc biệt 2 và 3 số cuối): 'mọi_đài' = mỗi số mua ở cả 3/4 đài của
// ngày hôm nay; 'đài_chính_nó' = mỗi số chỉ mua ở đúng đài của nó (đài năm trước có số đó), 1 lượt mỗi số
// 'trừ_đài_chính_nó' = mỗi số mua ở mọi đài hôm nay trừ đài của nó
const cách_mua_năm_trước = ref<'mọi_đài' | 'đài_chính_nó' | 'trừ_đài_chính_nó'>('mọi_đài')
const thứ_lọc_phần_chục = ref<'' | number>('') // '' = tất cả các thứ; 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7
const nhãn_phần_chục = (chục: number) =>
  chục === 0 ? '00 (00–09)' : `${chục}x (${chục}0–${chục}9)`
// Tiền tính bằng nghìn đồng, mua 1 số ở 1 đài cho 1 giải (giải 8 hoặc giải đặc biệt): 1k, trúng 80k hoặc 70k;
// mua cả đầu và cuối thì 2k mỗi đài (1 số, 3 đài, đầu + cuối = 1k × 3 × 2 = 6k)
type Kết_Quả_Đài_Phần_Chục = {
  đài: string
  giải_8: string
  đặc_biệt: string // 2 số cuối của giải đặc biệt
  giải_7: string // giải 7 (3 chữ số)
  đặc_biệt_3: string // 3 số cuối của giải đặc biệt
}
const lấy_hôm_nay = () => {
  const bây_giờ = new Date()
  return Date.UTC(bây_giờ.getFullYear(), bây_giờ.getMonth(), bây_giờ.getDate())
}
// Bấm vào một dòng của bảng tóm tắt phần chục để mở/đóng phần chia theo tháng
const các_chục_đang_mở = ref<number[]>([])
const bật_tắt_chục = (chục: number) => {
  các_chục_đang_mở.value = các_chục_đang_mở.value.includes(chục)
    ? các_chục_đang_mở.value.filter((mục) => mục !== chục)
    : [...các_chục_đang_mở.value, chục]
}
const thống_kê_phần_chục = computed(() => {
  const chục = chục_đang_chọn.value
  const trong_nhóm = (số: string) => Math.floor(Number(số) / 10) === chục
  const theo_ngày = new Map<string, Kết_Quả_Đài_Phần_Chục[]>()
  let tổng_giải_8 = 0
  let tổng_đặc_biệt = 0
  let trùng_giải_8 = 0
  let trùng_đặc_biệt = 0
  for (const hàng of các_hàng.value) {
    if (
      thứ_lọc_phần_chục.value !== '' &&
      new Date(đổi_ngày_thành_số(hàng[1])).getUTCDay() !== thứ_lọc_phần_chục.value
    ) {
      continue
    }
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const giải_8 = các_giải.find((giải) => giải.length === 2)
    const đặc_biệt = các_giải.find((giải) => giải.length === 6)?.slice(-2)
    if (giải_8 === undefined && đặc_biệt === undefined) continue
    const danh_sách = theo_ngày.get(hàng[1]) ?? []
    danh_sách.push({
      đài: hàng[0],
      giải_8: giải_8 ?? '',
      đặc_biệt: đặc_biệt ?? '',
      giải_7: các_giải.find((giải) => giải.length === 3) ?? '',
      đặc_biệt_3: các_giải.find((giải) => giải.length === 6)?.slice(-3) ?? '',
    })
    theo_ngày.set(hàng[1], danh_sách)
    if (giải_8 !== undefined) {
      tổng_giải_8++
      if (trong_nhóm(giải_8)) trùng_giải_8++
    }
    if (đặc_biệt !== undefined) {
      tổng_đặc_biệt++
      if (trong_nhóm(đặc_biệt)) trùng_đặc_biệt++
    }
  }
  // Số lô (2 số cuối của cả 18 số, cộng mọi đài) từng số đã ra trong mỗi ngày của năm đang chọn
  const lô_theo_ngày = new Map<string, Map<string, number>>()
  for (const hàng of các_hàng.value) {
    const đếm = lô_theo_ngày.get(hàng[1]) ?? new Map<string, number>()
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      đếm.set(số, (đếm.get(số) ?? 0) + 1)
    }
    lô_theo_ngày.set(hàng[1], đếm)
  }
  // Kết quả giải 8 và giải đặc biệt của mọi ngày (mọi năm) để tra cùng ngày/tháng của năm trước
  const mọi_ngày = new Map<string, Kết_Quả_Đài_Phần_Chục[]>()
  for (const hàng of tất_cả_hàng.value) {
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    const giải_8 = các_giải.find((giải) => giải.length === 2) ?? ''
    const đặc_biệt = các_giải.find((giải) => giải.length === 6)?.slice(-2) ?? ''
    const danh_sách = mọi_ngày.get(hàng[1]) ?? []
    danh_sách.push({
      đài: hàng[0],
      giải_8,
      đặc_biệt,
      giải_7: các_giải.find((giải) => giải.length === 3) ?? '',
      đặc_biệt_3: các_giải.find((giải) => giải.length === 6)?.slice(-3) ?? '',
    })
    mọi_ngày.set(hàng[1], danh_sách)
  }
  // Lời/lỗ: mua cả 10 số của nhóm cho giải 8 (hoặc giải đặc biệt) ở mọi đài của ngày; mỗi đài chỉ có 1 số của giải đó,
  // nên trúng = số đài có giải đó thuộc nhóm
  const giá = { giá_mỗi_đài: bảng_giá.value.một_giải, tiền_thưởng: bảng_giá.value.thưởng_2_số }
  // Mua các số (giải 8 và 2 số cuối giải đặc biệt, bỏ trùng) của cùng ngày năm trước, mỗi số mua đầu + cuối = 2k mỗi đài
  // ở mọi đài của ngày; mỗi lần 1 đài ra số đó ở giải 8 hoặc giải đặc biệt trúng 80k
  const GIÁ_MUA_SỐ_NĂM_TRƯỚC = 2 * bảng_giá.value.một_giải
  const tính_khớp = (
    các_đài_năm_trước: Kết_Quả_Đài_Phần_Chục[],
    các_đài_hôm_nay: Kết_Quả_Đài_Phần_Chục[],
    số_đài: number,
  ) => {
    const số_mua = new Set(
      các_đài_năm_trước.flatMap((mục) => [mục.giải_8, mục.đặc_biệt]).filter((số) => số !== ''),
    )
    const số_ra = các_đài_hôm_nay.flatMap((mục) => [mục.giải_8, mục.đặc_biệt])
    const khớp = [...số_mua].filter((số) => số_ra.includes(số)).length
    const trúng = số_ra.filter((số) => số !== '' && số_mua.has(số)).length
    const vốn = số_mua.size * số_đài * GIÁ_MUA_SỐ_NĂM_TRƯỚC
    return {
      khớp,
      tổng: số_mua.size,
      phần_trăm: số_mua.size ? (khớp / số_mua.size) * 100 : null,
      vốn,
      lời_lỗ: trúng * giá.tiền_thưởng - vốn,
    }
  }
  // Cùng các số năm trước nhưng mua lô: 15k mỗi số mỗi đài, mỗi lô trúng 80k (số ra ở giải nào cũng tính, ra mấy lần trúng mấy lô)
  const tính_lô = (
    các_đài_năm_trước: Kết_Quả_Đài_Phần_Chục[],
    đếm_lô: Map<string, number> | undefined,
    số_đài: number,
  ) => {
    const số_mua = new Set(
      các_đài_năm_trước.flatMap((mục) => [mục.giải_8, mục.đặc_biệt]).filter((số) => số !== ''),
    )
    const lô = [...số_mua].reduce((tổng, số) => tổng + (đếm_lô?.get(số) ?? 0), 0)
    const vốn = số_mua.size * số_đài * bảng_giá.value.lô
    // các số năm trước có ra hôm nay kèm số lô, ví dụ 05(2)
    const trúng = [...số_mua]
      .map((số) => ({ số, lô: đếm_lô?.get(số) ?? 0 }))
      .filter((mục) => mục.lô > 0)
    return { lô, trúng, vốn, lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn }
  }
  // Nghịch đảo: đảo 2 chữ số của giải 8 và 2 số cuối giải đặc biệt năm trước (83 -> 38, bỏ trùng), mua lô ở mọi đài của
  // ngày: 15k mỗi số mỗi đài, mỗi lô trúng 80k (số ra ở giải nào cũng tính)
  const tính_nghịch_đảo = (
    các_đài_năm_trước: Kết_Quả_Đài_Phần_Chục[],
    đếm_lô: Map<string, number> | undefined,
    số_đài: number,
  ) => {
    const số_mua = new Set(
      các_đài_năm_trước
        .flatMap((mục) => [mục.giải_8, mục.đặc_biệt])
        .filter((số) => số !== '')
        .map((số) => [...số].reverse().join('')),
    )
    const các_số = [...số_mua].map((số) => ({ số, lô: đếm_lô?.get(số) ?? 0 }))
    const lô = các_số.reduce((tổng, mục) => tổng + mục.lô, 0)
    const vốn = số_mua.size * số_đài * bảng_giá.value.lô
    return { các_số, lô, vốn, lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn }
  }
  // "Số đài nào mua đài đó": mỗi đài quay trong ngày lấy kỳ ở đúng ngày mốc năm trước ("đúng ngày" hoặc "đúng thứ"), mua
  // số giải 8 và 2 số cuối giải đặc biệt của kỳ đó chỉ ở đài đó: 15k mỗi số, mỗi lô trúng 80k
  const đài_theo_lúc = new Map<number, Map<string, string[]>>() // ngày -> đài -> các giải
  for (const hàng of tất_cả_hàng.value) {
    const lúc = đổi_ngày_thành_số(hàng[1])
    const thứ = new Date(lúc).getUTCDay()
    const đài = SỬA_TÊN_ĐÀI.find((mục) => mục.đài === hàng[0] && mục.thứ === thứ)?.thành ?? hàng[0]
    const các_đài = đài_theo_lúc.get(lúc) ?? new Map<string, string[]>()
    các_đài.set(đài, hàng[2].split(/\s+/).filter(Boolean))
    đài_theo_lúc.set(lúc, các_đài)
  }
  const các_lúc = [...đài_theo_lúc.keys()].sort((a, b) => b - a) // mới nhất trước
  // theo_tổng: thay vì mua 2 số đó, mua 1 số = (giải 8 + 2 số cuối giải đặc biệt) % 100 của kỳ đó
  const tính_chính_đài = (thời_điểm: number, theo_tổng = false) => {
    const hôm_đó = đài_theo_lúc.get(thời_điểm)
    const ngày_đó = new Date(thời_điểm)
    // chưa có kết quả: lấy các đài của cùng thứ gần nhất
    const lúc_cùng_thứ = các_lúc.find(
      (lúc) => lúc < thời_điểm && new Date(lúc).getUTCDay() === ngày_đó.getUTCDay(),
    )
    const tên_đài = [...((hôm_đó ?? đài_theo_lúc.get(lúc_cùng_thứ ?? 0))?.keys() ?? [])]
    const mốc = đổi_ngày_thành_số(lấy_ngày_năm_trước(đổi_thời_điểm_thành_ngày(thời_điểm)))
    // Kỳ lấy đúng ngày mốc năm trước: "đúng ngày" -> cùng ngày/tháng (30/11/2026 -> 30/11/2025); "đúng thứ" -> lùi 364
    // ngày nên lệch ngày (30/11/2026 -> 01/12/2025). Đài cùng tên ở ngày mốc thì lấy kỳ của đài đó; đài hôm nay không quay
    // ở ngày mốc (khác thứ nên khác đài) thì ghép theo vị trí với các đài còn lại của ngày mốc, theo thứ tự trong sheet
    const đài_mốc = đài_theo_lúc.get(mốc)
    const tên_đài_mốc = [...(đài_mốc?.keys() ?? [])]
    const gán_đài = new Map<string, string>() // đài hôm nay -> đài ở ngày mốc
    for (const đài of tên_đài) if (đài_mốc?.has(đài)) gán_đài.set(đài, đài)
    const đài_mốc_còn_lại = tên_đài_mốc.filter((tên) => !gán_đài.has(tên))
    for (const đài of tên_đài) {
      if (gán_đài.has(đài)) continue
      const tên = đài_mốc_còn_lại.shift()
      if (tên !== undefined) gán_đài.set(đài, tên)
    }
    const các_đài = tên_đài.flatMap((đài) => {
      const đài_lấy = gán_đài.get(đài)
      let giải_cũ: string[] | undefined
      let ngày_lấy: string
      if (đài_lấy !== undefined && đài_mốc) {
        giải_cũ = đài_mốc.get(đài_lấy)!
        // kỳ lấy: ngày mốc, kèm tên đài gốc khi khác đài hôm nay (ví dụ "30/11/2025 DL")
        ngày_lấy = `${đổi_thời_điểm_thành_ngày(mốc)}${đài_lấy !== đài ? ` ${đài_lấy}` : ''}`
      } else {
        // ngày mốc không còn đài nào để ghép (ví dụ thứ 7 có 4 đài mà ngày mốc chỉ có 3): lấy kỳ của chính đài đó gần mốc
        // nhất (lệch tối đa 7 ngày) để đài nào cũng có số
        let gần_nhất: number | undefined
        for (const lúc of các_lúc) {
          const lệch = Math.abs(lúc - mốc)
          if (lệch > 7 * MILI_GIÂY_MỖI_NGÀY || !đài_theo_lúc.get(lúc)!.has(đài)) continue
          if (gần_nhất === undefined || lệch < Math.abs(gần_nhất - mốc)) gần_nhất = lúc
        }
        if (gần_nhất === undefined) return []
        giải_cũ = đài_theo_lúc.get(gần_nhất)!.get(đài)!
        ngày_lấy = đổi_thời_điểm_thành_ngày(gần_nhất)
      }
      const đầu = giải_cũ.find((giải) => giải.length === 2)
      const cuối = giải_cũ.find((giải) => giải.length === 6)?.slice(-2)
      const số_mua = new Set(
        theo_tổng
          ? đầu && cuối
            ? [hai_chữ_số((Number(đầu) + Number(cuối)) % 100)]
            : []
          : [đầu, cuối].filter((số): số is string => !!số),
      )
      const giải_nay = hôm_đó?.get(đài) ?? []
      const các_số = [...số_mua].map((số) => ({
        số,
        lô: giải_nay.filter((giải) => giải.slice(-2) === số).length,
      }))
      return [{ đài, ngày_lấy, các_số }]
    })
    const các_số = các_đài.flatMap((mục) => mục.các_số)
    const vốn = hôm_đó ? các_số.length * bảng_giá.value.lô : 0
    const lô = các_số.reduce((tổng, mục) => tổng + mục.lô, 0)
    return { các_đài, lô, vốn, lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn }
  }
  // Lượt mua và lượt trúng của 1 ngày cho 1 cột "năm trước" (giải 8, giải 7, ĐB 2 hoặc 3 số cuối). 1 lượt = 1 số ở 1 đài.
  // 'mọi_đài': mỗi số (bỏ trùng) mua ở mọi đài hôm nay; 'đài_chính_nó': mỗi số chỉ mua ở 1 đài (cùng tên, không có thì ghép
  // theo vị trí). Trúng: giải của cột ở đài hôm nay trùng số đã mua, mỗi đài 1 lần
  const tính_lượt_năm_trước = (
    các_đài_nay: Kết_Quả_Đài_Phần_Chục[],
    các_đài_cũ: Kết_Quả_Đài_Phần_Chục[],
    lấy: (mục: Kết_Quả_Đài_Phần_Chục) => string,
  ) => {
    if (cách_mua_năm_trước.value !== 'mọi_đài') {
      // 'đài_chính_nó': mỗi số chỉ mua ở đài của nó; 'trừ_đài_chính_nó': mỗi số mua ở mọi đài hôm nay TRỪ đài của nó
      const trừ_đài_chính_nó = cách_mua_năm_trước.value === 'trừ_đài_chính_nó'
      const đài_nay_theo_tên = new Map(các_đài_nay.map((đài) => [đài.đài, đài]))
      const tên_cũ = [...new Set(các_đài_cũ.map((mục) => mục.đài))]
      const gán_đài = new Map<string, string>() // đài năm trước -> đài hôm nay
      for (const tên of tên_cũ) if (đài_nay_theo_tên.has(tên)) gán_đài.set(tên, tên)
      const đài_nay_còn_lại = các_đài_nay
        .map((đài) => đài.đài)
        .filter((tên) => ![...gán_đài.values()].includes(tên))
      for (const tên of tên_cũ) {
        if (gán_đài.has(tên)) continue
        const đài_gán = đài_nay_còn_lại.shift()
        if (đài_gán !== undefined) gán_đài.set(tên, đài_gán)
      }
      const đã_xét = new Set<string>()
      let lượt_mua = 0
      let trúng_ngày = 0
      const mục_trúng = new Set<string>() // các mục năm trước (đài|số) trúng ở đúng đài của nó, để tô màu
      for (const mục of các_đài_cũ) {
        const số = lấy(mục)
        const khóa = `${mục.đài}|${số}`
        if (số === '' || đã_xét.has(khóa)) continue
        đã_xét.add(khóa)
        const tên_đài_gán = gán_đài.get(mục.đài) ?? ''
        if (trừ_đài_chính_nó) {
          // mua ở các đài hôm nay khác đài của nó (không ghép được đài thì coi như mua ở mọi đài)
          for (const đài_nay of các_đài_nay) {
            if (đài_nay.đài === tên_đài_gán) continue
            lượt_mua++
            if (lấy(đài_nay) === số) {
              trúng_ngày++
              mục_trúng.add(khóa)
            }
          }
          continue
        }
        const đài_nay = đài_nay_theo_tên.get(tên_đài_gán)
        if (!đài_nay) continue
        lượt_mua++
        if (lấy(đài_nay) === số) {
          trúng_ngày++
          mục_trúng.add(khóa)
        }
      }
      return { lượt_mua, trúng_ngày, mục_trúng }
    }
    const số_đã_mua = new Set(các_đài_cũ.map((mục) => lấy(mục)).filter((số) => số !== ''))
    const giải_nay = new Set(các_đài_nay.map((mục) => lấy(mục)).filter((số) => số !== ''))
    return {
      lượt_mua: số_đã_mua.size * các_đài_nay.length,
      trúng_ngày: các_đài_nay.filter((mục) => số_đã_mua.has(lấy(mục))).length,
      // mua hết đài: số năm trước có ra ở bất kỳ đài nào hôm nay (đúng giải của cột) thì tô màu
      mục_trúng: new Set(
        các_đài_cũ
          .filter((mục) => lấy(mục) !== '' && giải_nay.has(lấy(mục)))
          .map((mục) => `${mục.đài}|${lấy(mục)}`),
      ),
    }
  }
  // Thêm 2 dòng hôm nay và ngày mai (nếu chưa có kết quả) để xem dự đoán trước; chỉ thêm khi thuộc năm/thứ đang lọc
  const các_mục_ngày = [...theo_ngày.entries()]
  const hôm_nay = lấy_hôm_nay()
  for (const thời_điểm of [hôm_nay, hôm_nay + MILI_GIÂY_MỖI_NGÀY]) {
    const ngày = đổi_thời_điểm_thành_ngày(thời_điểm)
    if (năm_lọc.value && ngày.slice(-4) !== năm_lọc.value) continue
    if (
      thứ_lọc_phần_chục.value !== '' &&
      new Date(thời_điểm).getUTCDay() !== thứ_lọc_phần_chục.value
    )
      continue
    if (các_mục_ngày.some(([có_ngày]) => đổi_ngày_thành_số(có_ngày) === thời_điểm)) continue
    các_mục_ngày.push([ngày, []])
  }
  const các_ngày = các_mục_ngày
    .map(([ngày, các_đài]) => {
      const chưa_có = các_đài.length === 0
      const số_đài_hôm_nay = chưa_có
        ? new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === 6
          ? 4
          : 3
        : các_đài.length
      const tính = (lấy: (mục: Kết_Quả_Đài_Phần_Chục) => string) => {
        const số_đài = các_đài.filter((mục) => lấy(mục) !== '').length
        const trúng = các_đài.filter((mục) => trong_nhóm(lấy(mục)) && lấy(mục) !== '').length
        const vốn = 10 * số_đài * giá.giá_mỗi_đài
        return { trúng, vốn, lời_lỗ: trúng * giá.tiền_thưởng - vốn }
      }
      const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
      const các_đài_năm_trước = mọi_ngày.get(ngày_năm_trước) ?? []
      // Dự đoán: các phần chục của giải 8 và giải đặc biệt (2 số cuối) của mọi đài cùng ngày năm trước, gộp trùng
      // (ví dụ 40, 52, 36 và 30, 62, 23 cho ra 2x, 3x, 4x, 5x, 6x); mua cả 10 số của các phần chục đó cho đầu và cuối
      // Thứ tự theo lần xuất hiện đầu tiên (giải 8 trước, giải đặc biệt sau); số lần = bao nhiêu số năm trước thuộc phần chục đó
      const số_lần_theo_chục = new Map<number, number>()
      // các số năm trước tạo ra phần chục đó, tách đầu (giải 8) và cuối (giải đặc biệt), theo thứ tự xuất hiện
      const số_năm_trước_theo_chục = new Map<number, { đầu: string[]; cuối: string[] }>()
      for (const { số, vị_trí } of các_đài_năm_trước.flatMap((mục) => [
        { số: mục.giải_8, vị_trí: 'đầu' as const },
        { số: mục.đặc_biệt, vị_trí: 'cuối' as const },
      ])) {
        if (số === '') continue
        const chục = Math.floor(Number(số) / 10)
        số_lần_theo_chục.set(chục, (số_lần_theo_chục.get(chục) ?? 0) + 1)
        const nguồn = số_năm_trước_theo_chục.get(chục) ?? { đầu: [], cuối: [] }
        nguồn[vị_trí].push(số)
        số_năm_trước_theo_chục.set(chục, nguồn)
      }
      const phần_chục_dự_đoán = [...số_lần_theo_chục.keys()]
      // Kết quả hôm đó theo phần chục: giải 8 của mọi đài trước, giải đặc biệt sau; mỗi kết quả (1 đài, 1 giải) đếm 1 lần,
      // phần chục nhiều kết quả nhất xếp trước, bằng nhau thì theo thứ tự xuất hiện (ví dụ 7x(2), 2x, 5x, 3x, 9x)
      const số_kết_quả_theo_chục = new Map<number, number>()
      for (const số of [
        ...các_đài.map((mục) => mục.giải_8),
        ...các_đài.map((mục) => mục.đặc_biệt),
      ]) {
        if (số === '') continue
        const chục = Math.floor(Number(số) / 10)
        số_kết_quả_theo_chục.set(chục, (số_kết_quả_theo_chục.get(chục) ?? 0) + 1)
      }
      const phần_chục_kết_quả = [...số_kết_quả_theo_chục.entries()]
        .map(([chục, số_lần]) => ({ chục, số_lần }))
        .sort((a, b) => b.số_lần - a.số_lần)
      const trong_dự_đoán = (số: string) =>
        số !== '' && phần_chục_dự_đoán.includes(Math.floor(Number(số) / 10))
      const số_đài_có_giải = chưa_có
        ? 2 * (new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === 6 ? 4 : 3) // chưa quay: thứ 7 là 4 đài, còn lại 3 đài
        : các_đài.filter((mục) => mục.giải_8 !== '').length +
          các_đài.filter((mục) => mục.đặc_biệt !== '').length
      const trúng_đầu = các_đài.filter((mục) => trong_dự_đoán(mục.giải_8)).length
      const trúng_cuối = các_đài.filter((mục) => trong_dự_đoán(mục.đặc_biệt)).length
      const vốn_dự_đoán = phần_chục_dự_đoán.length * 10 * số_đài_có_giải * giá.giá_mỗi_đài
      // Tách lời/lỗ dự đoán theo đầu (giải 8) và cuối (giải đặc biệt); đầu + cuối = lời/lỗ dự đoán
      const số_đài_ngày = chưa_có
        ? new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === 6
          ? 4
          : 3
        : 0
      const số_đài_có_đầu = chưa_có ? số_đài_ngày : các_đài.filter((mục) => mục.giải_8 !== '').length
      const số_đài_có_cuối = chưa_có
        ? số_đài_ngày
        : các_đài.filter((mục) => mục.đặc_biệt !== '').length
      const vốn_đầu = phần_chục_dự_đoán.length * 10 * số_đài_có_đầu * giá.giá_mỗi_đài
      const vốn_cuối = phần_chục_dự_đoán.length * 10 * số_đài_có_cuối * giá.giá_mỗi_đài
      // Cột đài chính và 3 cột đài phụ: đài đầu tiên của ngày trong sheet là đài chính, các đài sau là đài phụ (thứ 7 có 3, còn lại 2).
      // Giải 8 của từng đài ngày năm trước, mua lô ở mọi đài hôm nay: 15k mỗi đài (3 đài 45k, 4 đài 60k), mỗi lô
      // trúng 80k (số ra ở giải nào cũng tính)
      const đài_phụ = [0, 1, 2, 3].map((vị_trí) => {
        const nguồn = các_đài_năm_trước[vị_trí]
        if (!nguồn || nguồn.giải_8 === '') return null
        const lô = lô_theo_ngày.get(ngày)?.get(nguồn.giải_8) ?? 0
        const vốn = số_đài_hôm_nay * bảng_giá.value.lô
        // đài phụ 1 có thêm số đảo (38 -> 83), mua riêng cùng cách, không cộng vào số gốc
        const số_đảo = [...nguồn.giải_8].reverse().join('')
        const lô_đảo = lô_theo_ngày.get(ngày)?.get(số_đảo) ?? 0
        return {
          đài: nguồn.đài,
          số: nguồn.giải_8,
          lô,
          vốn,
          lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn,
          đảo:
            vị_trí === 1
              ? { số: số_đảo, lô: lô_đảo, vốn, lời_lỗ: lô_đảo * bảng_giá.value.thưởng_2_số - vốn }
              : null,
        }
      })
      return {
        đài_phụ,
        ngày,
        chưa_có,
        thời_điểm: đổi_ngày_thành_số(ngày),
        các_đài,
        ngày_năm_trước,
        các_đài_năm_trước,
        giải_8: tính((mục) => mục.giải_8),
        đặc_biệt: tính((mục) => mục.đặc_biệt),
        // 2 số của giải 8 và 2 số cuối của giải đặc biệt hôm đó (mọi đài), để tô màu số năm trước trùng
        số_ra: new Set(
          các_đài.flatMap((mục) => [mục.giải_8, mục.đặc_biệt]).filter((số) => số !== ''),
        ),
        // giải 7 (3 số) và 3 số cuối giải đặc biệt hôm đó (mọi đài), để tô màu số 3 chữ số năm trước trùng
        số_ra_3: new Set(
          các_đài.flatMap((mục) => [mục.giải_7, mục.đặc_biệt_3]).filter((số) => số !== ''),
        ),
        // mua theo từng cột năm trước trong ngày này: lượt mua, lượt trúng và lời/lỗ (thưởng 80k với 2 số, 600k với 3 số)
        mua_năm_trước: Object.fromEntries(
          (
            [
              ['giải_8', (mục: Kết_Quả_Đài_Phần_Chục) => mục.giải_8, bảng_giá.value.thưởng_2_số],
              ['giải_7', (mục: Kết_Quả_Đài_Phần_Chục) => mục.giải_7, bảng_giá.value.thưởng_3_số],
              ['đặc_biệt', (mục: Kết_Quả_Đài_Phần_Chục) => mục.đặc_biệt, bảng_giá.value.thưởng_2_số],
              [
                'đặc_biệt_3',
                (mục: Kết_Quả_Đài_Phần_Chục) => mục.đặc_biệt_3,
                bảng_giá.value.thưởng_3_số,
              ],
            ] as const
          ).map(([khóa, lấy, thưởng]) => {
            const { lượt_mua, trúng_ngày, mục_trúng } = tính_lượt_năm_trước(
              các_đài,
              các_đài_năm_trước,
              lấy,
            )
            return [
              khóa,
              {
                lượt: lượt_mua,
                trúng: trúng_ngày,
                mục_trúng,
                lời_lỗ: trúng_ngày * thưởng - lượt_mua * bảng_giá.value.một_giải,
              },
            ]
          }),
        ) as Record<
          'giải_8' | 'giải_7' | 'đặc_biệt' | 'đặc_biệt_3',
          { lượt: number; trúng: number; mục_trúng: Set<string>; lời_lỗ: number }
        >,
        khớp_năm_trước: tính_khớp(các_đài_năm_trước, các_đài, số_đài_hôm_nay),
        lô_năm_trước: tính_lô(các_đài_năm_trước, lô_theo_ngày.get(ngày), số_đài_hôm_nay),
        nghịch_đảo: tính_nghịch_đảo(các_đài_năm_trước, lô_theo_ngày.get(ngày), số_đài_hôm_nay),
        chính_đài: tính_chính_đài(đổi_ngày_thành_số(ngày)),
        tổng_đài: tính_chính_đài(đổi_ngày_thành_số(ngày), true),
        phần_chục_kết_quả,
        dự_đoán: {
          phần_chục: phần_chục_dự_đoán,
          // từng phần chục dự đoán: xanh nếu hôm nay giải 8 hoặc giải đặc biệt của đài nào đó rơi vào, đỏ nếu không
          chi_tiết: phần_chục_dự_đoán.map((chục) => ({
            chục,
            số_lần: số_lần_theo_chục.get(chục) ?? 1,
            số_năm_trước: số_năm_trước_theo_chục.get(chục) ?? { đầu: [], cuối: [] },
            trúng: các_đài.some((mục) =>
              [mục.giải_8, mục.đặc_biệt].some(
                (số) => số !== '' && Math.floor(Number(số) / 10) === chục,
              ),
            ),
          })),
          trúng_đầu,
          trúng_cuối,
          số_đài: các_đài.length,
          vốn: vốn_dự_đoán,
          lời_lỗ: (trúng_đầu + trúng_cuối) * giá.tiền_thưởng - vốn_dự_đoán,
          tiền_đầu: { vốn: vốn_đầu, lời_lỗ: trúng_đầu * giá.tiền_thưởng - vốn_đầu },
          tiền_cuối: { vốn: vốn_cuối, lời_lỗ: trúng_cuối * giá.tiền_thưởng - vốn_cuối },
        },
      }
    })
    .sort((a, b) => b.thời_điểm - a.thời_điểm)
  const cộng = (lấy: (ngày: (typeof các_ngày)[number]) => { vốn: number; lời_lỗ: number }) => ({
    vốn: các_ngày.filter((ngày) => !ngày.chưa_có).reduce((t, ngày) => t + lấy(ngày).vốn, 0),
    lời_lỗ: các_ngày.filter((ngày) => !ngày.chưa_có).reduce((t, ngày) => t + lấy(ngày).lời_lỗ, 0),
  })
  // Tổng lượt mua và số lượt trúng cho 4 cột "năm trước": giải 8, giải 7, giải đặc biệt 2 số cuối và 3 số cuối.
  // Cách mua: mỗi ngày lấy các số của cột ở ngày năm trước (bỏ trùng số trong ngày), mỗi số mua ở MỌI đài của ngày hôm
  // nay vì đài năm trước khác đài hôm nay; 1 lượt mua = 1 số ở 1 đài, giá một_giải (1k). Trúng: đài hôm nay có đúng giải
  // của cột trùng số đã mua (giải 8 trùng giải 8, giải 7 trùng giải 7, ĐB 2/3 số cuối trùng ĐB 2/3 số cuối), mỗi đài 1
  // lần, thưởng 80k (2 số) hoặc 600k (3 số). Tổng = số lượt mua = số số × số đài hôm nay (ví dụ 3 số × 3 đài = 9 lượt)
  const tổng_trúng_năm_trước = (lấy: (mục: Kết_Quả_Đài_Phần_Chục) => string, thưởng: number) => {
    let trúng = 0
    let tổng = 0
    // Vốn tích lũy qua các ngày (từ cũ đến mới): ngày nào có lượt trúng thì kết thúc 1 lượt và vốn tích lũy về 0 để bắt
    // đầu lượt mới (chi phí của chính ngày trúng vẫn tính). vốn_cao_nhất = vốn tích lũy lớn nhất trước khi trúng
    // (hoặc hiện tại nếu chưa trúng); vốn_hiện_tại = vốn đang tích lũy từ lần trúng gần nhất
    let vốn_chuỗi = 0
    let vốn_cao_nhất = 0
    let số_lượt_trúng = 0
    for (const ngày of [...các_ngày].sort((a, b) => a.thời_điểm - b.thời_điểm)) {
      if (ngày.chưa_có) continue
      const { lượt_mua, trúng_ngày } = tính_lượt_năm_trước(ngày.các_đài, ngày.các_đài_năm_trước, lấy)
      tổng += lượt_mua
      trúng += trúng_ngày
      vốn_chuỗi += lượt_mua * bảng_giá.value.một_giải
      vốn_cao_nhất = Math.max(vốn_cao_nhất, vốn_chuỗi)
      if (trúng_ngày > 0) {
        số_lượt_trúng++
        vốn_chuỗi = 0
      }
    }
    const vốn = tổng * bảng_giá.value.một_giải
    return {
      trúng,
      tổng,
      vốn,
      lời_lỗ: trúng * thưởng - vốn,
      vốn_cao_nhất,
      vốn_hiện_tại: vốn_chuỗi,
      số_lượt_trúng,
    }
  }
  const thưởng_2 = bảng_giá.value.thưởng_2_số
  const thưởng_3 = bảng_giá.value.thưởng_3_số
  const tổng_năm_trước = {
    giải_8: tổng_trúng_năm_trước((mục) => mục.giải_8, thưởng_2),
    giải_7: tổng_trúng_năm_trước((mục) => mục.giải_7, thưởng_3),
    đặc_biệt: tổng_trúng_năm_trước((mục) => mục.đặc_biệt, thưởng_2),
    đặc_biệt_3: tổng_trúng_năm_trước((mục) => mục.đặc_biệt_3, thưởng_3),
  }
  const tổng_giải_8_tiền = cộng((ngày) => ngày.giải_8)
  const tổng_đặc_biệt_tiền = cộng((ngày) => ngày.đặc_biệt)
  const tổng_dự_đoán_tiền = cộng((ngày) => ngày.dự_đoán)
  const tổng_dự_đoán_đầu_tiền = cộng((ngày) => ngày.dự_đoán.tiền_đầu)
  const tổng_dự_đoán_cuối_tiền = cộng((ngày) => ngày.dự_đoán.tiền_cuối)
  const tổng_khớp_tiền = cộng((ngày) => ngày.khớp_năm_trước)
  const tổng_lô_tiền = cộng((ngày) => ngày.lô_năm_trước)
  const tổng_nghịch_đảo_tiền = cộng((ngày) => ngày.nghịch_đảo)
  const tổng_chính_đài_tiền = cộng((ngày) => ngày.chính_đài)
  const tổng_tổng_đài_tiền = cộng((ngày) => ngày.tổng_đài)
  // Tổng theo từng phần chục 00–09, 1x … 9x trên các ngày đã có kết quả: số lần giải 8 và 2 số cuối giải đặc biệt
  // (mỗi đài mỗi ngày 1 lần) rơi vào phần chục đó; số ngày phần chục đó được dự đoán (theo năm trước) và trong đó
  // số ngày trúng (hôm đó giải 8 hoặc giải đặc biệt của đài nào đó rơi vào phần chục đó)
  const tổng_theo_chục = Array.from({ length: 10 }, (_, chục) => ({
    chục,
    giải_8: 0,
    đặc_biệt: 0,
    dự_đoán: 0,
    trúng: 0,
    có_kết_quả: 0, // số ngày phần chục đó có ít nhất 1 kết quả (giải 8 hoặc giải đặc biệt của đài nào đó)
    vốn: 0, // đầu + cuối: các ngày được dự đoán, mua cả 10 số của phần chục cho giải 8 và giải đặc biệt ở mọi đài
    lời_lỗ: 0,
  }))
  const số_ngày_đã_có = các_ngày.filter((ngày) => !ngày.chưa_có).length
  // cùng các số đó chia theo tháng (khóa năm-tháng) cho từng phần chục, để bấm vào dòng thì xem
  type Số_Liệu_Chục = { có_kết_quả: number; dự_đoán: number; trúng: number; vốn: number; lời_lỗ: number }
  const theo_tháng = Array.from(
    { length: 10 },
    () => new Map<string, Số_Liệu_Chục & { nhãn: string; số_ngày: number }>(),
  )
  for (const ngày of các_ngày) {
    if (ngày.chưa_có) continue
    const [, tháng, năm] = ngày.ngày.split('/')
    const khóa = `${năm}-${tháng}`
    const của_tháng = theo_tháng.map((bản_đồ) => {
      const mục = bản_đồ.get(khóa) ?? {
        nhãn: `Tháng ${tháng}/${năm}`,
        số_ngày: 0,
        có_kết_quả: 0,
        dự_đoán: 0,
        trúng: 0,
        vốn: 0,
        lời_lỗ: 0,
      }
      mục.số_ngày++
      bản_đồ.set(khóa, mục)
      return mục
    })
    for (const mục of ngày.phần_chục_kết_quả) {
      tổng_theo_chục[mục.chục].có_kết_quả++
      của_tháng[mục.chục].có_kết_quả++
    }
    for (const mục of ngày.các_đài) {
      if (mục.giải_8 !== '') tổng_theo_chục[Math.floor(Number(mục.giải_8) / 10)].giải_8++
      if (mục.đặc_biệt !== '') tổng_theo_chục[Math.floor(Number(mục.đặc_biệt) / 10)].đặc_biệt++
    }
    const các_số = ngày.các_đài
      .flatMap((đài) => [đài.giải_8, đài.đặc_biệt])
      .filter((số) => số !== '')
    const vốn = 10 * các_số.length * giá.giá_mỗi_đài
    for (const mục of ngày.dự_đoán.chi_tiết) {
      const số_lần_trúng = các_số.filter((số) => Math.floor(Number(số) / 10) === mục.chục).length
      for (const đích of [tổng_theo_chục[mục.chục], của_tháng[mục.chục]]) {
        đích.dự_đoán++
        if (mục.trúng) đích.trúng++
        đích.vốn += vốn
        đích.lời_lỗ += số_lần_trúng * giá.tiền_thưởng - vốn
      }
    }
  }
  const phần_trăm = (a: number, b: number) => (b ? (a / b) * 100 : 0)
  return {
    các_ngày,
    tiền_giải_8: tổng_giải_8_tiền,
    tiền_đặc_biệt: tổng_đặc_biệt_tiền,
    tiền_dự_đoán: tổng_dự_đoán_tiền,
    tổng_năm_trước,
    tiền_dự_đoán_đầu: tổng_dự_đoán_đầu_tiền,
    tiền_dự_đoán_cuối: tổng_dự_đoán_cuối_tiền,
    tổng_theo_chục: tổng_theo_chục.map((mục) => ({
      ...mục,
      theo_tháng: [...theo_tháng[mục.chục].entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([, tháng]) => tháng),
    })),
    số_ngày_đã_có,
    tiền_khớp: tổng_khớp_tiền,
    tổng_đảo_đài_phụ_1: các_ngày.reduce(
      (t, ngày) => {
        const đảo = ngày.chưa_có ? null : ngày.đài_phụ[1]?.đảo
        return đảo ? { lô: t.lô + đảo.lô, lời_lỗ: t.lời_lỗ + đảo.lời_lỗ } : t
      },
      { lô: 0, lời_lỗ: 0 },
    ),
    tổng_đài_phụ: [0, 1, 2, 3].map((i) =>
      các_ngày.reduce(
        (t, ngày) => {
          const mục = ngày.chưa_có ? null : ngày.đài_phụ[i]
          return mục
            ? { lô: t.lô + mục.lô, vốn: t.vốn + mục.vốn, lời_lỗ: t.lời_lỗ + mục.lời_lỗ }
            : t
        },
        { lô: 0, vốn: 0, lời_lỗ: 0 },
      ),
    ),
    tiền_lô: tổng_lô_tiền,
    tiền_nghịch_đảo: tổng_nghịch_đảo_tiền,
    tiền_chính_đài: tổng_chính_đài_tiền,
    tiền_tổng_đài: tổng_tổng_đài_tiền,
    tổng_giải_8,
    trùng_giải_8,
    tỉ_lệ_giải_8: phần_trăm(trùng_giải_8, tổng_giải_8),
    tổng_đặc_biệt,
    trùng_đặc_biệt,
    tỉ_lệ_đặc_biệt: phần_trăm(trùng_đặc_biệt, tổng_đặc_biệt),
  }
})
// Tô màu số năm trước trúng theo cách mua đang chọn (hết đài hoặc đài chính nó) của cột: mục_trúng = tập 'đài|số'
const kiểu_mục_trúng = (mục_trúng: Set<string>, đài: string, số: string) =>
  số !== '' && mục_trúng.has(`${đài}|${số}`) ? { fontWeight: 'bold', color: '#16a34a' } : {}
const chữ_phần_trăm_khớp = (kết_quả: { khớp: number; tổng: number; phần_trăm: number | null }) =>
  `${kết_quả.khớp}/${kết_quả.tổng} (${(kết_quả.phần_trăm ?? 0).toFixed(0)}%)`
const trong_phần_chục = (số: string) =>
  số !== '' && Math.floor(Number(số) / 10) === chục_đang_chọn.value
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

// Lựa chọn 12: dự đoán bằng giải 3 năm trước. Giải 3 có 2 số 5 chữ số mỗi đài; lấy 2 số cuối của giải 3 của mọi đài vào
// cùng ngày năm trước (3 đài ra 6 số, bỏ trùng), mua bao lô ở MỌI đài của ngày hôm nay: 1 số ở 1 đài = 1 lượt, giá lô
// (bảng_giá.lô, 15k), mỗi lô trong ngày có 2 số cuối trùng số đã mua trúng thưởng_2_số (80k); số ra nhiều lô thì trúng
// nhiều lần
type Dòng_Giải_3 = {
  ngày: string
  thời_điểm: number
  ngày_năm_trước: string
  các_số: { số: string; lô: number }[] // các số mua và số lô hôm nay của số đó
  số_đài: number // số đài của ngày hôm nay (chưa có kết quả thì ước tính: thứ 7 là 4, còn lại 3)
  chưa_có: boolean
  tổng_lô: number
  vốn: number
  lời_lỗ: number | null // null = chưa có kết quả
}
// Lọc theo thứ của ngày hôm nay: '' = tất cả; 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7
const thứ_lọc_giải_3 = ref<'' | number>('')
// Số chữ số lấy từ giải 3 năm trước: 2 = 2 số cuối (thưởng 80k), 3 = 3 số cuối (thưởng 600k); lô 3 số chỉ tính các giải
// có từ 3 chữ số trở lên
const số_chữ_số_giải_3 = ref<2 | 3>(2)
const thưởng_giải_3 = () =>
  số_chữ_số_giải_3.value === 2 ? bảng_giá.value.thưởng_2_số : bảng_giá.value.thưởng_3_số
const dòng_giải_3 = computed<Dòng_Giải_3[]>(() => {
  const độ_dài = số_chữ_số_giải_3.value
  const đúng_thứ = (ngày: string) =>
    thứ_lọc_giải_3.value === '' ||
    new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === thứ_lọc_giải_3.value
  const theo_ngày = new Map<string, { số_đài: number; đếm: Map<string, number>; các_hàng: string[][] }>()
  for (const hàng of tất_cả_hàng.value) {
    const nhóm = theo_ngày.get(hàng[1]) ?? { số_đài: 0, đếm: new Map<string, number>(), các_hàng: [] }
    nhóm.số_đài++
    nhóm.các_hàng.push(hàng)
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < độ_dài) continue
      const số = giải.slice(-độ_dài)
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], nhóm)
  }
  // 2 hoặc 3 số cuối giải 3 (5 chữ số, thứ tự trong sheet: giải 1, giải 2, giải 3 ×2, giải 4 ×7) của mọi đài vào 1 ngày
  const hai_số_giải_3 = (ngày: string) => {
    const tập = new Set<string>()
    for (const hàng of theo_ngày.get(ngày)?.các_hàng ?? []) {
      const năm_chữ_số = hàng[2].split(/\s+/).filter((giải) => giải.length === 5)
      for (const giải of năm_chữ_số.slice(2, 4)) tập.add(giải.slice(-độ_dài))
    }
    return [...tập].sort()
  }
  const dựng = (ngày: string, nhóm?: { số_đài: number; đếm: Map<string, number> }) => {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
    const số_mua = hai_số_giải_3(ngày_năm_trước)
    if (số_mua.length === 0) return null // năm trước chưa có dữ liệu ngày đó
    const số_đài = nhóm?.số_đài ?? (new Date(thời_điểm).getUTCDay() === 6 ? 4 : 3)
    const các_số = số_mua.map((số) => ({ số, lô: nhóm?.đếm.get(số) ?? 0 }))
    const tổng_lô = các_số.reduce((t, mục) => t + mục.lô, 0)
    const vốn = các_số.length * số_đài * bảng_giá.value.lô
    return {
      ngày,
      thời_điểm,
      ngày_năm_trước,
      các_số,
      số_đài,
      chưa_có: !nhóm,
      tổng_lô,
      vốn,
      lời_lỗ: nhóm ? tổng_lô * thưởng_giải_3() - vốn : null,
    }
  }
  const kết_quả: Dòng_Giải_3[] = []
  for (const [ngày, nhóm] of theo_ngày) {
    if (năm_lọc.value && ngày.slice(-4) !== năm_lọc.value) continue
    if (!đúng_thứ(ngày)) continue
    const dòng = dựng(ngày, nhóm)
    if (dòng) kết_quả.push(dòng)
  }
  // hôm nay (nếu chưa có kết quả) và ngày mai: chỉ hiện các số cần mua
  const hôm_nay = lấy_hôm_nay()
  for (const số_ngày_cộng of [0, 1]) {
    const ngày = đổi_thời_điểm_thành_ngày(hôm_nay + số_ngày_cộng * MILI_GIÂY_MỖI_NGÀY)
    if (theo_ngày.has(ngày) || (năm_lọc.value && năm_lọc.value !== ngày.slice(-4))) continue
    if (!đúng_thứ(ngày)) continue
    const dòng = dựng(ngày, undefined)
    if (dòng) kết_quả.push(dòng)
  }
  return kết_quả.sort((a, b) => b.thời_điểm - a.thời_điểm)
})
const thống_kê_giải_3 = computed(() => {
  const các_dòng = dòng_giải_3.value.filter((dòng) => !dòng.chưa_có)
  const vốn = các_dòng.reduce((t, dòng) => t + dòng.vốn, 0)
  const lô = các_dòng.reduce((t, dòng) => t + dòng.tổng_lô, 0)
  const lời_lỗ = lô * thưởng_giải_3() - vốn
  const số_ngày_trúng = các_dòng.filter((dòng) => dòng.tổng_lô > 0).length
  const số_ngày_lời = các_dòng.filter((dòng) => (dòng.lời_lỗ ?? 0) > 0).length
  return { số_ngày: các_dòng.length, số_ngày_trúng, số_ngày_lời, vốn, lô, lời_lỗ }
})

// Lựa chọn 14: dự đoán bằng số ở VỊ TRÍ 3 của cột giải 3 trong lựa chọn 0 (đếm từ trên xuống, bắt đầu từ 0). Cột đó là
// giải 3 của mọi đài vào cùng ngày năm trước, bỏ trùng và xếp tăng dần (3 đài = 6 số, index 0..5). Lấy 2 số cuối của số
// index 3, mua bao lô ở MỌI đài hôm nay: 1 số ở 1 đài = 1 lượt (bảng_giá.lô), mỗi lô hôm nay có 2 số cuối trùng trúng
// bảng_giá.thưởng_2_số (số ra nhiều lô thì trúng nhiều lần)
const VỊ_TRÍ_GIẢI_3_MUA = 3
const thứ_lọc_giải_3_vị_trí = ref<'' | number>('')
const dòng_giải_3_vị_trí = computed<Dòng_Giải_3[]>(() => {
  const theo_ngày = new Map<string, { các_hàng: string[][]; đếm: Map<string, number> }>()
  for (const hàng of tất_cả_hàng.value) {
    const nhóm = theo_ngày.get(hàng[1]) ?? { các_hàng: [], đếm: new Map<string, number>() }
    nhóm.các_hàng.push(hàng)
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < 2) continue
      const số = giải.slice(-2)
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], nhóm)
  }
  // Cột giải 3 của lựa chọn 0: giải 3 (2 số 5 chữ số) của mọi đài, bỏ trùng, xếp tăng dần; lấy số ở vị trí 3
  const số_giải_3_vị_trí = (ngày: string) => {
    const tập = new Set<string>()
    for (const hàng of theo_ngày.get(ngày)?.các_hàng ?? []) {
      const năm_chữ_số = hàng[2].split(/\s+/).filter((giải) => giải.length === 5)
      for (const giải of năm_chữ_số.slice(2, 4)) tập.add(giải)
    }
    return [...tập].sort()[VỊ_TRÍ_GIẢI_3_MUA]?.slice(-2) ?? ''
  }
  const dựng = (ngày: string, nhóm?: { các_hàng: string[][]; đếm: Map<string, number> }) => {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
    const số = số_giải_3_vị_trí(ngày_năm_trước)
    if (số === '') return null // năm trước chưa có dữ liệu ngày đó hoặc giải 3 không đủ số
    const số_đài = nhóm?.các_hàng.length ?? (new Date(thời_điểm).getUTCDay() === 6 ? 4 : 3)
    const các_số = [{ số, lô: nhóm?.đếm.get(số) ?? 0 }]
    const tổng_lô = các_số[0].lô
    const vốn = số_đài * bảng_giá.value.lô
    return {
      ngày,
      thời_điểm,
      ngày_năm_trước,
      các_số,
      số_đài,
      chưa_có: !nhóm,
      tổng_lô,
      vốn,
      lời_lỗ: nhóm ? tổng_lô * bảng_giá.value.thưởng_2_số - vốn : null,
    }
  }
  const đúng_thứ = (ngày: string) =>
    thứ_lọc_giải_3_vị_trí.value === '' ||
    new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === thứ_lọc_giải_3_vị_trí.value
  const kết_quả: Dòng_Giải_3[] = []
  for (const [ngày, nhóm] of theo_ngày) {
    if (năm_lọc.value && ngày.slice(-4) !== năm_lọc.value) continue
    if (!đúng_thứ(ngày)) continue
    const dòng = dựng(ngày, nhóm)
    if (dòng) kết_quả.push(dòng)
  }
  const hôm_nay = lấy_hôm_nay()
  for (const số_ngày_cộng of [0, 1]) {
    const ngày = đổi_thời_điểm_thành_ngày(hôm_nay + số_ngày_cộng * MILI_GIÂY_MỖI_NGÀY)
    if (theo_ngày.has(ngày) || (năm_lọc.value && năm_lọc.value !== ngày.slice(-4))) continue
    if (!đúng_thứ(ngày)) continue
    const dòng = dựng(ngày, undefined)
    if (dòng) kết_quả.push(dòng)
  }
  return kết_quả.sort((a, b) => b.thời_điểm - a.thời_điểm)
})
const thống_kê_giải_3_vị_trí = computed(() => {
  const các_dòng = dòng_giải_3_vị_trí.value.filter((dòng) => !dòng.chưa_có)
  const vốn = các_dòng.reduce((t, dòng) => t + dòng.vốn, 0)
  const lô = các_dòng.reduce((t, dòng) => t + dòng.tổng_lô, 0)
  return {
    số_ngày: các_dòng.length,
    số_ngày_trúng: các_dòng.filter((dòng) => dòng.tổng_lô > 0).length,
    số_ngày_lời: các_dòng.filter((dòng) => (dòng.lời_lỗ ?? 0) > 0).length,
    vốn,
    lô,
    lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn,
  }
})

// Lựa chọn 15: các ngày có lô nào (mọi giải, mọi đài) có 3 số cuối là 000, 111 … 999 (3 chữ số giống nhau);
// theo ô chọn năm ở trên (để trống = hiển thị hết các năm, chia theo từng năm)
const dòng_ba_số_giống = computed(() => {
  const theo_ngày = new Map<string, { đài: string; số: string }[]>()
  for (const hàng of các_hàng.value) {
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < 3 || !/^(\d)\1\1$/.test(giải.slice(-3))) continue
      const danh_sách = theo_ngày.get(hàng[1]) ?? []
      danh_sách.push({ đài: hàng[0], số: giải })
      theo_ngày.set(hàng[1], danh_sách)
    }
  }
  return [...theo_ngày]
    .map(([ngày, các_số]) => ({ ngày, thời_điểm: đổi_ngày_thành_số(ngày), các_số }))
    .sort((a, b) => b.thời_điểm - a.thời_điểm)
})
const ba_số_giống_theo_năm = computed(() => {
  const theo_năm = new Map<string, typeof dòng_ba_số_giống.value>()
  for (const dòng of dòng_ba_số_giống.value) {
    const năm = dòng.ngày.slice(-4)
    theo_năm.set(năm, [...(theo_năm.get(năm) ?? []), dòng])
  }
  return [...theo_năm]
    .map(([năm, các_dòng]) => ({
      năm,
      số_ngày: các_dòng.length,
      số_lô: các_dòng.reduce((t, dòng) => t + dòng.các_số.length, 0),
      các_dòng,
    }))
    .sort((x, y) => y.năm.localeCompare(x.năm))
})

// Lựa chọn 16: dựa vào NGÀY NĂM TRƯỚC (theo cách chọn "so năm trước"). Giải 3 của mọi đài vào ngày đó (3 đài = 6 số 5 chữ số,
// thứ 7 4 đài = 8 số): nếu có từ 2 số trở lên trùng 2 số cuối với nhau (ví dụ 16799 và 27899 cùng 99) thì ngày hôm nay được
// hiển thị, kèm 2 số cuối trùng và số lô của 2 số đó trong ngày hôm nay. Theo ô chọn năm (để trống = hết các năm)
type Dòng_Giải_3_Trùng_Đuôi = {
  ngày: string
  thời_điểm: number
  ngày_năm_trước: string
  chưa_có: boolean // ngày hôm nay chưa có kết quả
  số_đài: number // số đài hôm nay (chưa có kết quả thì ước tính: thứ 7 là 4, còn lại 3)
  tổng_lô: number // tổng số lô hôm nay trùng 2 số cuối các đuôi đã mua
  vốn: number // mua bao lô mỗi đuôi ở mọi đài hôm nay: số đuôi × số đài × bảng_giá.lô
  lời_lỗ: number | null // null = chưa có kết quả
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
    const vốn = nhóm.length * số_đài * bảng_giá.value.lô
    return {
      ngày,
      thời_điểm,
      ngày_năm_trước,
      chưa_có: !đếm,
      số_đài,
      tổng_lô,
      vốn,
      lời_lỗ: đếm && nhóm.length > 0 ? tổng_lô * bảng_giá.value.thưởng_2_số - vốn : null,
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
      const vốn = đã_có.reduce((t, dòng) => t + dòng.vốn, 0)
      const lô = đã_có.reduce((t, dòng) => t + dòng.tổng_lô, 0)
      return {
        năm,
        số_ngày: các_dòng.length,
        số_ngày_có_trùng: các_dòng.filter((dòng) => dòng.nhóm.length > 0).length,
        số_ngày_trúng: đã_có.filter((dòng) => dòng.tổng_lô > 0).length,
        số_ngày_lời: đã_có.filter((dòng) => (dòng.lời_lỗ ?? 0) > 0).length,
        vốn,
        lô,
        lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn,
        các_dòng,
      }
    })
    .sort((x, y) => y.năm.localeCompare(x.năm))
})

// Lựa chọn 17: mọi thứ trong tuần (có ô lọc thứ). Lấy 2 số cuối của giải 5, giải 7, giải 2 và giải 1 của mọi đài vào cùng ngày
// năm trước (theo cách chọn "so năm trước"), mỗi giải một cột (bỏ trùng trong cột). Mỗi giải mua bao lô RIÊNG (lời/lỗ riêng
// từng giải, số trùng giữa 2 giải thì mua ở cả 2) ở MỌI đài hôm nay: 1 số ở 1 đài = 1 lượt (bảng_giá.lô), mỗi lô hôm nay có
// 2 số cuối trùng trúng bảng_giá.thưởng_2_số.
// Theo ô chọn năm; gồm cả các ngày chưa đến từ hôm nay đến hết năm nay
type Khóa_Giải_17 = 'giải_5' | 'giải_7' | 'giải_2' | 'giải_1'
const CÁC_CỘT_GIẢI_17: { khóa: Khóa_Giải_17; nhãn: string }[] = [
  { khóa: 'giải_5', nhãn: 'Giải 5' },
  { khóa: 'giải_7', nhãn: 'Giải 7' },
  { khóa: 'giải_2', nhãn: 'Giải 2' },
  { khóa: 'giải_1', nhãn: 'Giải 1' },
]
type Dòng_Giải_17 = {
  ngày: string
  thời_điểm: number
  ngày_năm_trước: string
  các_cột: Record<Khóa_Giải_17, { số: string; lô: number }[]>
  chưa_có: boolean
  // kết quả mua riêng từng giải; lời_lỗ = null khi chưa có kết quả
  kết_quả: Record<Khóa_Giải_17, { lô: number; vốn: number; lời_lỗ: number | null }>
}
// Lọc theo thứ của ngày hôm nay: '' = tất cả; 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7
const thứ_lọc_giải_5 = ref<'' | number>('')
const dòng_giải_5_thứ_7 = computed<Dòng_Giải_17[]>(() => {
  const giải_theo_ngày = new Map<string, Record<Khóa_Giải_17, Set<string>>>()
  const theo_ngày = new Map<string, { số_đài: number; đếm: Map<string, number> }>()
  for (const hàng of tất_cả_hàng.value) {
    const nhóm = theo_ngày.get(hàng[1]) ?? { số_đài: 0, đếm: new Map<string, number>() }
    nhóm.số_đài++
    const các_giải = hàng[2].split(/\s+/).filter(Boolean)
    for (const giải of các_giải) {
      if (giải.length < 2) continue
      nhóm.đếm.set(giải.slice(-2), (nhóm.đếm.get(giải.slice(-2)) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], nhóm)
    // giải 5 là số 4 chữ số đầu tiên của đài (giải 6 là 3 số 4 chữ số tiếp theo); giải 7 là số 3 chữ số;
    // giải 1 và giải 2 là 2 số 5 chữ số đầu tiên (thứ tự trong sheet: giải 1, giải 2, giải 3 ×2, giải 4 ×7)
    const năm_chữ_số = các_giải.filter((giải) => giải.length === 5)
    const nguồn: Record<Khóa_Giải_17, string | undefined> = {
      giải_5: các_giải.find((giải) => giải.length === 4),
      giải_7: các_giải.find((giải) => giải.length === 3),
      giải_2: năm_chữ_số[1],
      giải_1: năm_chữ_số[0],
    }
    const của_ngày = giải_theo_ngày.get(hàng[1]) ?? {
      giải_5: new Set<string>(),
      giải_7: new Set<string>(),
      giải_2: new Set<string>(),
      giải_1: new Set<string>(),
    }
    for (const { khóa } of CÁC_CỘT_GIẢI_17) {
      const giải = nguồn[khóa]
      if (giải) của_ngày[khóa].add(giải.slice(-2))
    }
    giải_theo_ngày.set(hàng[1], của_ngày)
  }
  const đúng_thứ = (thời_điểm: number) =>
    thứ_lọc_giải_5.value === '' || new Date(thời_điểm).getUTCDay() === thứ_lọc_giải_5.value
  const dựng = (ngày: string): Dòng_Giải_17 | null => {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    if (!đúng_thứ(thời_điểm)) return null
    const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
    const năm_trước = giải_theo_ngày.get(ngày_năm_trước)
    if (!năm_trước) return null // năm trước chưa có dữ liệu ngày đó
    const nhóm = theo_ngày.get(ngày)
    const số_đài = nhóm?.số_đài ?? (new Date(thời_điểm).getUTCDay() === 6 ? 4 : 3)
    const lô_của = (số: string) => nhóm?.đếm.get(số) ?? 0
    const các_cột = {} as Dòng_Giải_17['các_cột']
    for (const { khóa } of CÁC_CỘT_GIẢI_17) {
      các_cột[khóa] = [...năm_trước[khóa]].sort().map((số) => ({ số, lô: lô_của(số) }))
    }
    const kết_quả = {} as Dòng_Giải_17['kết_quả']
    for (const { khóa } of CÁC_CỘT_GIẢI_17) {
      const lô = các_cột[khóa].reduce((t, mục) => t + mục.lô, 0)
      const vốn = các_cột[khóa].length * số_đài * bảng_giá.value.lô
      kết_quả[khóa] = { lô, vốn, lời_lỗ: nhóm ? lô * bảng_giá.value.thưởng_2_số - vốn : null }
    }
    return {
      ngày,
      thời_điểm,
      ngày_năm_trước,
      các_cột,
      chưa_có: !nhóm,
      kết_quả,
    }
  }
  const các_ngày = new Set<string>(
    tất_cả_hàng.value
      .map((hàng) => hàng[1])
      .filter((ngày) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value),
  )
  const hôm_nay = lấy_hôm_nay()
  const cuối_năm = Date.UTC(new Date(hôm_nay).getUTCFullYear(), 11, 31)
  for (let thời_điểm = hôm_nay; thời_điểm <= cuối_năm; thời_điểm += MILI_GIÂY_MỖI_NGÀY) {
    const ngày = đổi_thời_điểm_thành_ngày(thời_điểm)
    if (!năm_lọc.value || ngày.slice(-4) === năm_lọc.value) các_ngày.add(ngày)
  }
  return [...các_ngày]
    .map(dựng)
    .filter((dòng): dòng is Dòng_Giải_17 => dòng !== null)
    .sort((x, y) => y.thời_điểm - x.thời_điểm)
})
// Thống kê riêng từng giải (chỉ các ngày đã có kết quả)
const thống_kê_giải_5_thứ_7 = computed(() => {
  const các_dòng = dòng_giải_5_thứ_7.value.filter((dòng) => !dòng.chưa_có)
  return CÁC_CỘT_GIẢI_17.map(({ khóa, nhãn }) => ({
    nhãn,
    số_ngày: các_dòng.length,
    số_ngày_trúng: các_dòng.filter((dòng) => dòng.kết_quả[khóa].lô > 0).length,
    số_ngày_lời: các_dòng.filter((dòng) => (dòng.kết_quả[khóa].lời_lỗ ?? 0) > 0).length,
    vốn: các_dòng.reduce((t, dòng) => t + dòng.kết_quả[khóa].vốn, 0),
    lô: các_dòng.reduce((t, dòng) => t + dòng.kết_quả[khóa].lô, 0),
    lời_lỗ: các_dòng.reduce((t, dòng) => t + (dòng.kết_quả[khóa].lời_lỗ ?? 0), 0),
  }))
})

// Lựa chọn 13: dự đoán bằng các số của NGÀY LIỀN TRƯỚC (hôm nay thứ 3 thì lấy các số ngày thứ 2). Các số = 2 số cuối của cả
// 18 số của mọi đài hôm trước (bỏ trùng); mua bao lô mọi số đó ở MỌI đài hôm nay, 1 số ở 1 đài = 1 lượt (bảng_giá.lô, 15k),
// mỗi lô hôm nay có 2 số cuối trùng số đã mua trúng bảng_giá.thưởng_2_số (80k). Gom theo thứ của hôm nay để so sánh
type Dòng_Ngày_Trước_Theo_Thứ = {
  ngày: string
  thời_điểm: number
  ngày_trước: string
  các_số: { số: string; lô: number; lô_trước: number }[] // lô_trước = số lô của số đó ở ngày trước
  số_đài: number // số đài hôm nay (chưa có kết quả thì ước tính: thứ 7 là 4, còn lại 3)
  chưa_có: boolean
  tổng_lô: number
  vốn: number
  lời_lỗ: number | null
}
const thứ_lọc_ngày_trước_theo_thứ = ref<'' | number>('')
const tất_cả_dòng_ngày_trước_theo_thứ = computed<Dòng_Ngày_Trước_Theo_Thứ[]>(() => {
  const theo_ngày = new Map<string, { số_đài: number; đếm: Map<string, number> }>()
  for (const hàng of tất_cả_hàng.value) {
    const nhóm = theo_ngày.get(hàng[1]) ?? { số_đài: 0, đếm: new Map<string, number>() }
    nhóm.số_đài++
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < 2) continue
      const số = giải.slice(-2)
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], nhóm)
  }
  const dựng = (ngày: string, nhóm?: { số_đài: number; đếm: Map<string, number> }) => {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const ngày_trước = đổi_thời_điểm_thành_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY)
    const hôm_trước = theo_ngày.get(ngày_trước)
    if (!hôm_trước) return null // ngày liền trước không có dữ liệu: bỏ qua
    const các_số = [...hôm_trước.đếm.keys()]
      .sort()
      .map((số) => ({
        số,
        lô: nhóm?.đếm.get(số) ?? 0,
        lô_trước: hôm_trước.đếm.get(số) ?? 0,
      }))
    const số_đài = nhóm?.số_đài ?? (new Date(thời_điểm).getUTCDay() === 6 ? 4 : 3)
    const tổng_lô = các_số.reduce((t, mục) => t + mục.lô, 0)
    const vốn = các_số.length * số_đài * bảng_giá.value.lô
    return {
      ngày,
      thời_điểm,
      ngày_trước,
      các_số,
      số_đài,
      chưa_có: !nhóm,
      tổng_lô,
      vốn,
      lời_lỗ: nhóm ? tổng_lô * bảng_giá.value.thưởng_2_số - vốn : null,
    }
  }
  const kết_quả: Dòng_Ngày_Trước_Theo_Thứ[] = []
  for (const [ngày, nhóm] of theo_ngày) {
    if (năm_lọc.value && ngày.slice(-4) !== năm_lọc.value) continue
    const dòng = dựng(ngày, nhóm)
    if (dòng) kết_quả.push(dòng)
  }
  // hôm nay (nếu chưa có kết quả) và ngày mai: chỉ hiện các số cần mua
  const hôm_nay = lấy_hôm_nay()
  for (const số_ngày_cộng of [0, 1]) {
    const ngày = đổi_thời_điểm_thành_ngày(hôm_nay + số_ngày_cộng * MILI_GIÂY_MỖI_NGÀY)
    if (theo_ngày.has(ngày) || (năm_lọc.value && năm_lọc.value !== ngày.slice(-4))) continue
    const dòng = dựng(ngày, undefined)
    if (dòng) kết_quả.push(dòng)
  }
  return kết_quả.sort((a, b) => b.thời_điểm - a.thời_điểm)
})
const dòng_ngày_trước_theo_thứ = computed(() =>
  thứ_lọc_ngày_trước_theo_thứ.value === ''
    ? tất_cả_dòng_ngày_trước_theo_thứ.value
    : tất_cả_dòng_ngày_trước_theo_thứ.value.filter(
        (dòng) => new Date(dòng.thời_điểm).getUTCDay() === thứ_lọc_ngày_trước_theo_thứ.value,
      ),
)
// Tổng hợp theo thứ của hôm nay (thứ 2 … chủ nhật), chỉ các ngày đã có kết quả
const tổng_theo_thứ_ngày_trước = computed(() =>
  THỨ_THEO_TUẦN.map(({ thứ, nhãn }) => {
    const các_dòng = tất_cả_dòng_ngày_trước_theo_thứ.value.filter(
      (dòng) => !dòng.chưa_có && new Date(dòng.thời_điểm).getUTCDay() === thứ,
    )
    const vốn = các_dòng.reduce((t, dòng) => t + dòng.vốn, 0)
    const lô = các_dòng.reduce((t, dòng) => t + dòng.tổng_lô, 0)
    const số_số = các_dòng.reduce((t, dòng) => t + dòng.các_số.length, 0)
    const số_số_ra_lại = các_dòng.reduce(
      (t, dòng) => t + dòng.các_số.filter((mục) => mục.lô > 0).length,
      0,
    )
    return {
      nhãn,
      thứ_trước: THỨ_THEO_TUẦN.find((mục) => mục.thứ === (thứ + 6) % 7)?.nhãn ?? '',
      số_ngày: các_dòng.length,
      trung_bình_số: các_dòng.length ? số_số / các_dòng.length : 0,
      số_số_ra_lại,
      số_số,
      lô,
      vốn,
      lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn,
    }
  }),
)

// Lựa chọn 7: số đang xem, chọn từ 00 đến 99 (không lưu lại)
const số_đang_xem_theo_tuần = ref('00')
// Lọc theo thứ trong tuần: 0 = chủ nhật (mặc định), 1 = thứ 2 ... 6 = thứ 7. Chỉ dùng cho danh sách "số xanh tổng ngày
// của thứ"; bảng tuần và các dòng tổng luôn hiển thị đủ cả tuần
const thứ_lọc_số_theo_tuần = ref(0)
// Thứ tự trong ô chọn: chủ nhật trước (tuần bắt đầu từ chủ nhật)
const THỨ_BẮT_ĐẦU_TỪ_CHỦ_NHẬT = [
  ...THỨ_THEO_TUẦN.filter((mục) => mục.thứ === 0),
  ...THỨ_THEO_TUẦN.filter((mục) => mục.thứ !== 0),
]
const đúng_thứ_số_theo_tuần = (ngày: string) =>
  new Date(đổi_ngày_thành_số(ngày)).getUTCDay() === thứ_lọc_số_theo_tuần.value

// Bảng của số đang xem: mỗi dòng 1 tuần (bắt đầu từ chủ nhật, mới nhất trước), mỗi cột 1 ngày, ô = số lô của số đó
// trong ngày (cộng các đài). Ngày không có dữ liệu (đầu/cuối dữ liệu, tuần chưa trôi qua) hiện null.
const TÊN_NGÀY_TRONG_TUẦN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
// Lời/lỗ: mua số đó ở mọi đài của ngày, 15k mỗi đài, mỗi lô trúng 80k
type Dòng_Tuần = {
  nhãn: string
  các_ngày: ({ lô: number; lời_lỗ: number } | null)[]
  tổng: number
  vốn: number
  lời_lỗ: number
  lũy_kế: number // lời/lỗ cộng dồn từ 01/01 của năm đến hết ngày cuối cùng có dữ liệu của tuần (tính lại từ 0 mỗi năm)
}
const các_dòng_số_theo_tuần = computed<Dòng_Tuần[]>(() => {
  const số = số_đang_xem_theo_tuần.value
  const lô_theo_ngày = new Map<number, number>() // thời điểm (UTC) -> số lô; có khóa = ngày có dữ liệu
  const số_đài_theo_ngày = new Map<number, number>()
  for (const hàng of các_hàng.value) {
    const thời_điểm = đổi_ngày_thành_số(hàng[1])
    số_đài_theo_ngày.set(thời_điểm, (số_đài_theo_ngày.get(thời_điểm) ?? 0) + 1)
    let lô = lô_theo_ngày.get(thời_điểm) ?? 0
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.slice(-2).padStart(2, '0') === số) lô++
    }
    lô_theo_ngày.set(thời_điểm, lô)
  }
  // Lời/lỗ cộng dồn từ đầu năm theo từng ngày (xếp từ cũ đến mới, về 0 khi sang năm mới)
  const lũy_kế_theo_ngày = new Map<number, number>()
  let năm_đang_cộng = -1
  let cộng_dồn = 0
  for (const thời_điểm of [...lô_theo_ngày.keys()].sort((a, b) => a - b)) {
    const năm = new Date(thời_điểm).getUTCFullYear()
    if (năm !== năm_đang_cộng) {
      năm_đang_cộng = năm
      cộng_dồn = 0
    }
    cộng_dồn +=
      lô_theo_ngày.get(thời_điểm)! * bảng_giá.value.thưởng_2_số - số_đài_theo_ngày.get(thời_điểm)! * bảng_giá.value.lô
    lũy_kế_theo_ngày.set(thời_điểm, cộng_dồn)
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
        const vốn = số_đài_theo_ngày.get(thời_điểm)! * bảng_giá.value.lô
        return { lô, vốn, lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn }
      })
      let ngày_cuối_có_dữ_liệu = -1
      for (let i = 6; i >= 0; i--) {
        if (các_ngày[i] !== null) {
          ngày_cuối_có_dữ_liệu = i
          break
        }
      }
      return {
        lũy_kế: lũy_kế_theo_ngày.get(đầu_tuần + ngày_cuối_có_dữ_liệu * MILI_GIÂY_MỖI_NGÀY) ?? 0,
        vốn: các_ngày.reduce((t, ngày) => t + (ngày?.vốn ?? 0), 0),
        lời_lỗ: các_ngày.reduce((t, ngày) => t + (ngày?.lời_lỗ ?? 0), 0),
        nhãn: `${đổi_thời_điểm_thành_ngày(đầu_tuần).slice(0, 5)} – ${đổi_thời_điểm_thành_ngày(đầu_tuần + 6 * MILI_GIÂY_MỖI_NGÀY).slice(0, 5)}/${đổi_thời_điểm_thành_ngày(đầu_tuần + 6 * MILI_GIÂY_MỖI_NGÀY).slice(-4)}`,
        các_ngày,
        tổng: các_ngày.reduce((t, ngày) => t + (ngày?.lô ?? 0), 0),
      }
    })
})

// Tổng lô và lời/lỗ theo từng thứ (CN, T2 … T7) cộng qua mọi tuần đang hiển thị, để đặt ở dòng tổng trên header
const tổng_theo_thứ_của_tuần = computed(() =>
  Array.from({ length: 7 }, (_, vị_trí) =>
    các_dòng_số_theo_tuần.value.reduce(
      (t, dòng) => ({
        lô: t.lô + (dòng.các_ngày[vị_trí]?.lô ?? 0),
        lời_lỗ: t.lời_lỗ + (dòng.các_ngày[vị_trí]?.lời_lỗ ?? 0),
      }),
      { lô: 0, lời_lỗ: 0 },
    ),
  ),
)
// Số xanh tổng ngày của thứ đang lọc: như "số xanh" nhưng chỉ cộng các ngày của thứ đó (mua mỗi ngày của thứ đó ở mọi
// đài, 15k mỗi đài, trúng 80k mỗi lô); ★ = số xanh ở từng năm có dữ liệu của thứ đó (cần ít nhất 2 năm). Lời nhiều nhất trước.
const các_số_xanh_theo_thứ = computed(() => {
  type Nhóm_Năm = { số_đài_ngày: number; đếm: Map<string, number> }
  const theo_năm = new Map<string, Nhóm_Năm>()
  for (const hàng of tất_cả_hàng.value) {
    if (!đúng_thứ_số_theo_tuần(hàng[1])) continue
    const năm = lấy_năm(hàng)
    const nhóm = theo_năm.get(năm) ?? { số_đài_ngày: 0, đếm: new Map<string, number>() }
    nhóm.số_đài_ngày++ // mỗi hàng = 1 đài của 1 ngày
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_năm.set(năm, nhóm)
  }
  const lời_lỗ = (nhóm: Nhóm_Năm, số: string) =>
    (nhóm.đếm.get(số) ?? 0) * bảng_giá.value.thưởng_2_số - nhóm.số_đài_ngày * bảng_giá.value.lô
  const các_năm_xét = [...theo_năm.keys()].sort()
  const các_năm_hiển_thị = năm_lọc.value ? [năm_lọc.value] : các_năm_xét
  const danh_sách = TẤT_CẢ_SỐ.map((số) => ({
    số,
    lô: các_năm_hiển_thị.reduce((t, năm) => t + (theo_năm.get(năm)?.đếm.get(số) ?? 0), 0),
    lời_lỗ: các_năm_hiển_thị.reduce(
      (t, năm) => t + (theo_năm.has(năm) ? lời_lỗ(theo_năm.get(năm)!, số) : 0),
      0,
    ),
    mọi_năm:
      các_năm_xét.length >= 2 && các_năm_xét.every((năm) => lời_lỗ(theo_năm.get(năm)!, số) > 0),
  }))
    .filter((mục) => mục.lời_lỗ > 0)
    .sort((a, b) => b.lời_lỗ - a.lời_lỗ || a.số.localeCompare(b.số))
  return { danh_sách, các_năm: các_năm_xét }
})
const tổng_số_theo_tuần = computed(() =>
  các_dòng_số_theo_tuần.value.reduce(
    (t, dòng) => ({
      lô: t.lô + dòng.tổng,
      vốn: t.vốn + dòng.vốn,
      lời_lỗ: t.lời_lỗ + dòng.lời_lỗ,
    }),
    { lô: 0, vốn: 0, lời_lỗ: 0 },
  ),
)

// Các số "xanh": số 00-99 có tổng lời/lỗ dương trong năm đang chọn (mua mọi đài mỗi ngày), lời nhiều nhất trước
const các_số_xanh_theo_tuần = computed(() => {
  const đếm = new Map<string, number>()
  for (const hàng of các_hàng.value) {
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      đếm.set(số, (đếm.get(số) ?? 0) + 1)
    }
  }
  const vốn = các_hàng.value.length * bảng_giá.value.lô // mỗi hàng = 1 đài của 1 ngày
  return TẤT_CẢ_SỐ.map((số) => ({
    số,
    lô: đếm.get(số) ?? 0,
    lời_lỗ: (đếm.get(số) ?? 0) * bảng_giá.value.thưởng_2_số - vốn,
  }))
    .filter((mục) => mục.lời_lỗ > 0)
    .sort((a, b) => b.lời_lỗ - a.lời_lỗ || a.số.localeCompare(b.số))
})
// Số xanh ở mọi năm: số có tổng lời/lỗ dương (mua mọi đài mỗi ngày, 15k, trúng 80k mỗi lô) trong TỪNG năm có dữ liệu,
// tính độc lập với ô "năm" đang chọn; cần ít nhất 2 năm để so
const số_xanh_mọi_năm = computed(() => {
  const theo_năm = new Map<string, { số_đài_ngày: number; đếm: Map<string, number> }>()
  for (const hàng of tất_cả_hàng.value) {
    const năm = lấy_năm(hàng)
    const nhóm = theo_năm.get(năm) ?? { số_đài_ngày: 0, đếm: new Map<string, number>() }
    nhóm.số_đài_ngày++ // mỗi hàng = 1 đài của 1 ngày
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_năm.set(năm, nhóm)
  }
  const các_năm_xét = [...theo_năm.keys()].sort()
  const kết_quả = new Set<string>()
  if (các_năm_xét.length < 2) return { số: kết_quả, các_năm: các_năm_xét }
  for (const số of TẤT_CẢ_SỐ) {
    const xanh_mọi_năm = các_năm_xét.every((năm) => {
      const nhóm = theo_năm.get(năm)!
      return (nhóm.đếm.get(số) ?? 0) * bảng_giá.value.thưởng_2_số - nhóm.số_đài_ngày * bảng_giá.value.lô > 0
    })
    if (xanh_mọi_năm) kết_quả.add(số)
  }
  return { số: kết_quả, các_năm: các_năm_xét }
})

// Lựa chọn 8: dự đoán bằng ngày liền trước (01/01 dùng 31/12 năm trước; ngày trước không có dữ liệu thì bỏ qua):
// những số (2 số cuối) đã ra hôm trước, hôm nay có ra lại không. Mua các số đó ở mọi đài của ngày hôm nay.
type Dòng_Ngày_Trước = {
  ngày: string
  ngày_trước: string
  thời_điểm: number
  nhãn_xem_trước: string // 'hôm nay' | 'ngày mai' cho dòng xem trước, '' cho dòng đã có kết quả
  kết_quả_nay: { số: string; lô: number; trong_dự_đoán: boolean }[]
  kết_quả_trước: { số: string; lô_trước: number; có: boolean; lô_nay: number }[]
  số_trùng: number
  vốn: number
  lời_lỗ: number | null // null = chưa có kết quả
  chưa_có_kết_quả: boolean
  số_đài: number // số đài của ngày hiện tại (0 nếu chưa có kết quả)
  tổng_trước: string // (tổng các số khác nhau của ngày trước) % 100, 2 chữ số
  có_tổng_trước: boolean | null // null = chưa có kết quả
  lô_tổng_trước: number
  theo_đài: Tổng_Theo_Đài[]
  lời_lỗ_theo_đài: number | null // null = chưa có kết quả
  vốn_theo_đài: number // 0 khi chưa có kết quả
  // Nghịch đảo của "tổng theo từng đài % 100" (đảo 2 chữ số: 38 -> 83), cùng cách mua
  theo_đài_đảo: Tổng_Theo_Đài[]
  lời_lỗ_theo_đài_đảo: number | null
  vốn_theo_đài_đảo: number
  // Dự đoán bằng giải 8 / giải đặc biệt (2 số cuối) của từng đài ngày hôm qua: mỗi số mua ở mọi đài của ngày hôm nay
  dự_đoán_giải_8: Mục_Dự_Đoán_Hôm_Qua
  dự_đoán_giải_8_đảo: Mục_Dự_Đoán_Hôm_Qua // nghịch đảo (đảo 2 chữ số) của các số trên
  dự_đoán_đặc_biệt: Mục_Dự_Đoán_Hôm_Qua
  dự_đoán_đặc_biệt_đảo: Mục_Dự_Đoán_Hôm_Qua
}
// Mỗi đài quay trong ngày 1 số (thứ 7 là 4 số, thứ khác 3 số): (tổng các số khác nhau của kỳ quay trước đó
// của chính đài đó) % 100
// Cách mua: 'từng_đài' = mỗi số chỉ mua ở đúng đài của nó; 'mọi_đài' = mỗi số mua ở cả 3/4 đài của ngày
const cách_mua_theo_đài = ref<'từng_đài' | 'mọi_đài'>('từng_đài')
type Mục_Dự_Đoán_Hôm_Qua = {
  các_đài: { đài: string; số: string; có: boolean | null; lô: number }[] // đài hôm qua, số của đài đó; có = hôm nay có ra
  vốn: number // 0 khi chưa có kết quả
  lời_lỗ: number | null // null = chưa có kết quả
}
type Tổng_Theo_Đài = {
  đài: string
  ngày_trước: string // kỳ quay trước của đài
  số: string
  có: boolean | null
  lô: number // số lô của số đó ở đài đó (hoặc cộng mọi đài khi mua mọi đài)
}
const các_dòng_ngày_trước = computed<Dòng_Ngày_Trước[]>(() => {
  const giá = giá_so_sánh(2)
  const theo_ngày = new Map<string, { số_đài: number; đếm: Map<string, number> }>()
  const đài_theo_thời_điểm = new Map<number, Map<string, Map<string, number>>>() // ngày -> đài -> số -> lô
  const giải_theo_thời_điểm = new Map<number, Map<string, { giải_8: string; đặc_biệt: string }>>() // ngày -> đài -> giải 8, ĐB (2 số cuối)
  for (const hàng of tất_cả_hàng.value) {
    const lúc = đổi_ngày_thành_số(hàng[1])
    const thứ = new Date(lúc).getUTCDay()
    const đài = SỬA_TÊN_ĐÀI.find((mục) => mục.đài === hàng[0] && mục.thứ === thứ)?.thành ?? hàng[0]
    const các_giải_hàng = hàng[2].split(/\s+/).filter(Boolean)
    const giải_các_đài =
      giải_theo_thời_điểm.get(lúc) ?? new Map<string, { giải_8: string; đặc_biệt: string }>()
    giải_các_đài.set(đài, {
      giải_8: các_giải_hàng.find((giải) => giải.length === 2) ?? '',
      đặc_biệt: các_giải_hàng.find((giải) => giải.length === 6)?.slice(-2) ?? '',
    })
    giải_theo_thời_điểm.set(lúc, giải_các_đài)
    const các_đài = đài_theo_thời_điểm.get(lúc) ?? new Map<string, Map<string, number>>()
    const đếm_đài = các_đài.get(đài) ?? new Map<string, number>()
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < 2) continue
      đếm_đài.set(giải.slice(-2), (đếm_đài.get(giải.slice(-2)) ?? 0) + 1)
    }
    các_đài.set(đài, đếm_đài)
    đài_theo_thời_điểm.set(lúc, các_đài)
    const nhóm = theo_ngày.get(hàng[1]) ?? { số_đài: 0, đếm: new Map<string, number>() }
    nhóm.số_đài++
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < 2) continue
      const số = giải.slice(-2)
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], nhóm)
  }

  const các_lúc = [...đài_theo_thời_điểm.keys()].sort((a, b) => b - a) // mới nhất trước
  const tính_theo_đài = (thời_điểm: number, nghịch_đảo = false): Tổng_Theo_Đài[] => {
    const hôm_nay = đài_theo_thời_điểm.get(thời_điểm)
    // chưa có kết quả: lấy các đài của cùng thứ gần nhất
    const lúc_cùng_thứ = các_lúc.find(
      (lúc) => lúc < thời_điểm && new Date(lúc).getUTCDay() === new Date(thời_điểm).getUTCDay(),
    )
    const tên_đài = [...(hôm_nay ?? đài_theo_thời_điểm.get(lúc_cùng_thứ ?? 0))?.keys() ?? []]
    return tên_đài.sort().flatMap((đài) => {
      const lúc_trước = các_lúc.find(
        (lúc) => lúc < thời_điểm && đài_theo_thời_điểm.get(lúc)!.has(đài),
      )
      if (lúc_trước === undefined) return []
      const tổng = [...đài_theo_thời_điểm.get(lúc_trước)!.get(đài)!.keys()].reduce(
        (t, số) => t + Number(số),
        0,
      )
      const số_gốc = hai_chữ_số(tổng % 100)
      const số = nghịch_đảo ? [...số_gốc].reverse().join('') : số_gốc
      const các_đài_tính =
        cách_mua_theo_đài.value === 'mọi_đài'
          ? [...(hôm_nay?.values() ?? [])]
          : [hôm_nay?.get(đài)]
      const lô = các_đài_tính.reduce((t, đếm) => t + (đếm?.get(số) ?? 0), 0)
      return [
        {
          đài,
          ngày_trước: đổi_thời_điểm_thành_ngày(lúc_trước),
          số,
          có: hôm_nay ? lô > 0 : null,
          lô,
        },
      ]
    })
  }

  // Dự đoán bằng giải 8 (hoặc giải đặc biệt 2 số cuối) của từng đài ngày hôm qua: mỗi số mua ở mọi đài của ngày hôm nay,
  // 15k mỗi số mỗi đài, mỗi lô trúng 80k (lô đếm trên cả 18 số hôm nay); số trùng giữa các đài chỉ mua 1 lần
  const tính_dự_đoán_hôm_qua = (
    thời_điểm: number,
    nhóm_nay: { số_đài: number; đếm: Map<string, number> } | undefined,
    lấy: 'giải_8' | 'đặc_biệt',
    nghịch_đảo = false,
  ): Mục_Dự_Đoán_Hôm_Qua => {
    const hôm_qua = giải_theo_thời_điểm.get(thời_điểm - MILI_GIÂY_MỖI_NGÀY)
    const các_đài = [...(hôm_qua?.entries() ?? [])]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([đài, giải]) => ({
        đài,
        số: nghịch_đảo ? [...giải[lấy]].reverse().join('') : giải[lấy],
      }))
      .filter((mục) => mục.số !== '')
      .map((mục) => {
        const lô = nhóm_nay?.đếm.get(mục.số) ?? 0
        return { ...mục, có: nhóm_nay ? lô > 0 : null, lô }
      })
    const số_mua = [...new Set(các_đài.map((mục) => mục.số))]
    const vốn = nhóm_nay ? số_mua.length * nhóm_nay.số_đài * giá.giá_mỗi_đài : 0
    const lô_tổng = số_mua.reduce((t, số) => t + (nhóm_nay?.đếm.get(số) ?? 0), 0)
    return {
      các_đài,
      vốn,
      lời_lỗ: nhóm_nay ? lô_tổng * giá.tiền_thưởng_mỗi_lô - vốn : null,
    }
  }

  const dựng = (
    ngày: string,
    nhóm_nay: { số_đài: number; đếm: Map<string, number> } | undefined,
    nhãn_xem_trước: string,
  ): Dòng_Ngày_Trước | null => {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const ngày_trước = đổi_thời_điểm_thành_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY)
    const trước = theo_ngày.get(ngày_trước)
    if (!trước) return null // ngày trước không có dữ liệu: bỏ qua
    const hôm_nay = nhóm_nay?.đếm
    const kết_quả_trước = [...trước.đếm.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([số, lô_trước]) => ({
        số,
        lô_trước,
        có: hôm_nay?.has(số) ?? false,
        lô_nay: hôm_nay?.get(số) ?? 0,
      }))
    const vốn = kết_quả_trước.length * (nhóm_nay?.số_đài ?? 0) * giá.giá_mỗi_đài
    const thưởng =
      kết_quả_trước.reduce((tổng, mục) => tổng + mục.lô_nay, 0) * giá.tiền_thưởng_mỗi_lô
    const tổng_trước = hai_chữ_số(
      kết_quả_trước.reduce((tổng, mục) => tổng + Number(mục.số), 0) % 100,
    )
    const theo_đài = tính_theo_đài(thời_điểm)
    const số_đài_mua_mỗi_số =
      cách_mua_theo_đài.value === 'mọi_đài' ? (nhóm_nay?.số_đài ?? 0) : 1
    const vốn_theo_đài = nhóm_nay ? theo_đài.length * số_đài_mua_mỗi_số * giá.giá_mỗi_đài : 0
    const theo_đài_đảo = tính_theo_đài(thời_điểm, true)
    const vốn_theo_đài_đảo = nhóm_nay
      ? theo_đài_đảo.length * số_đài_mua_mỗi_số * giá.giá_mỗi_đài
      : 0
    return {
      theo_đài,
      vốn_theo_đài,
      lời_lỗ_theo_đài: nhóm_nay
        ? theo_đài.reduce((t, mục) => t + mục.lô, 0) * giá.tiền_thưởng_mỗi_lô - vốn_theo_đài
        : null,
      dự_đoán_giải_8: tính_dự_đoán_hôm_qua(thời_điểm, nhóm_nay, 'giải_8'),
      dự_đoán_giải_8_đảo: tính_dự_đoán_hôm_qua(thời_điểm, nhóm_nay, 'giải_8', true),
      dự_đoán_đặc_biệt: tính_dự_đoán_hôm_qua(thời_điểm, nhóm_nay, 'đặc_biệt'),
      dự_đoán_đặc_biệt_đảo: tính_dự_đoán_hôm_qua(thời_điểm, nhóm_nay, 'đặc_biệt', true),
      theo_đài_đảo,
      vốn_theo_đài_đảo,
      lời_lỗ_theo_đài_đảo: nhóm_nay
        ? theo_đài_đảo.reduce((t, mục) => t + mục.lô, 0) * giá.tiền_thưởng_mỗi_lô -
          vốn_theo_đài_đảo
        : null,
      ngày,
      ngày_trước,
      thời_điểm,
      nhãn_xem_trước,
      kết_quả_nay: hôm_nay
        ? [...hôm_nay.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([số, lô]) => ({ số, lô, trong_dự_đoán: trước.đếm.has(số) }))
        : [],
      kết_quả_trước,
      số_trùng: kết_quả_trước.filter((mục) => mục.có).length,
      vốn,
      lời_lỗ: nhóm_nay ? thưởng - vốn : null,
      chưa_có_kết_quả: !nhóm_nay,
      số_đài: nhóm_nay?.số_đài ?? 0,
      tổng_trước,
      có_tổng_trước: hôm_nay ? hôm_nay.has(tổng_trước) : null,
      lô_tổng_trước: hôm_nay?.get(tổng_trước) ?? 0,
    }
  }

  const kết_quả: Dòng_Ngày_Trước[] = []
  for (const [ngày, nhóm] of theo_ngày) {
    if (năm_lọc.value && ngày.slice(-4) !== năm_lọc.value) continue
    const dòng = dựng(ngày, nhóm, '')
    if (dòng) kết_quả.push(dòng)
  }
  // Hôm nay (nếu chưa có kết quả) và ngày mai: hiện các số của ngày liền trước để xem trước
  for (const [nhãn, số_ngày_cộng] of [
    ['hôm nay', 0],
    ['ngày mai', 1],
  ] as const) {
    const bây_giờ = new Date()
    bây_giờ.setDate(bây_giờ.getDate() + số_ngày_cộng)
    const ngày = `${hai_chữ_số(bây_giờ.getDate())}/${hai_chữ_số(bây_giờ.getMonth() + 1)}/${bây_giờ.getFullYear()}`
    if (theo_ngày.has(ngày) || (năm_lọc.value && năm_lọc.value !== ngày.slice(-4))) continue
    const dòng = dựng(ngày, undefined, nhãn)
    if (dòng) kết_quả.push(dòng)
  }
  return kết_quả.sort((a, b) => b.thời_điểm - a.thời_điểm)
})
// Lọc theo tổng số các số của ngày trước đó (y trong cột "Ra lại" x/y); '' = tất cả
const lọc_tổng_trước = ref<number | ''>('')
// Tổng số trước đó nhỏ nhất / lớn nhất trong năm đang chọn (hoặc tất cả các năm), chỉ tính ngày đã có kết quả
// Lọc theo thứ của ngày hiện tại: '' = tất cả; 0 = chủ nhật, 1 = thứ 2 ... 6 = thứ 7
const thứ_lọc_ngày_trước = ref<'' | number>('')
const các_dòng_ngày_trước_theo_thứ = computed(() =>
  các_dòng_ngày_trước.value.filter(
    (dòng) =>
      thứ_lọc_ngày_trước.value === '' ||
      new Date(dòng.thời_điểm).getUTCDay() === thứ_lọc_ngày_trước.value,
  ),
)
const khoảng_tổng_trước = computed(() => {
  const các_tổng = các_dòng_ngày_trước_theo_thứ.value
    .filter((dòng) => !dòng.chưa_có_kết_quả)
    .map((dòng) => dòng.kết_quả_trước.length)
  return các_tổng.length
    ? { nhỏ_nhất: Math.min(...các_tổng), lớn_nhất: Math.max(...các_tổng) }
    : null
})
// Các giá trị "tổng số trước đó" đang có (kèm số ngày) để chọn trong ô chọn
const các_giá_trị_tổng_trước = computed(() => {
  const số_ngày = new Map<number, number>()
  for (const dòng of các_dòng_ngày_trước_theo_thứ.value) {
    if (dòng.chưa_có_kết_quả) continue
    const tổng = dòng.kết_quả_trước.length
    số_ngày.set(tổng, (số_ngày.get(tổng) ?? 0) + 1)
  }
  return [...số_ngày.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([giá_trị, số]) => ({ giá_trị, số_ngày: số }))
})
const chọn_tổng_trước = (giá_trị: number) => {
  lọc_tổng_trước.value = giá_trị
}
const các_dòng_ngày_trước_hiển_thị = computed(() => {
  const giá_trị = lọc_tổng_trước.value
  return các_dòng_ngày_trước_theo_thứ.value.filter(
    (dòng) => giá_trị === '' || dòng.kết_quả_trước.length === giá_trị,
  )
})
const thống_kê_ngày_trước = computed(() => {
  const các_dòng = các_dòng_ngày_trước_hiển_thị.value.filter((dòng) => !dòng.chưa_có_kết_quả)
  const tổng_số = các_dòng.reduce((tổng, dòng) => tổng + dòng.kết_quả_trước.length, 0)
  const số_trùng = các_dòng.reduce((tổng, dòng) => tổng + dòng.số_trùng, 0)
  const tổng_dự_đoán_hôm_qua = (lấy: (dòng: Dòng_Ngày_Trước) => Mục_Dự_Đoán_Hôm_Qua) => ({
    số_có: các_dòng.reduce((t, dòng) => t + lấy(dòng).các_đài.filter((mục) => mục.có).length, 0),
    số_dự_đoán: các_dòng.reduce((t, dòng) => t + lấy(dòng).các_đài.length, 0),
    vốn: các_dòng.reduce((t, dòng) => t + lấy(dòng).vốn, 0),
    lời_lỗ: các_dòng.reduce((t, dòng) => t + (lấy(dòng).lời_lỗ ?? 0), 0),
  })
  const số_ngày_có_tổng = các_dòng.filter((dòng) => dòng.có_tổng_trước).length
  const vốn_tổng_trước = các_dòng.reduce(
    (tổng, dòng) => tổng + dòng.số_đài * giá_so_sánh(2).giá_mỗi_đài,
    0,
  )
  return {
    số_ngày: các_dòng.length,
    tổng_số,
    số_trùng,
    vốn: các_dòng.reduce((tổng, dòng) => tổng + dòng.vốn, 0),
    lời_lỗ: các_dòng.reduce((tổng, dòng) => tổng + (dòng.lời_lỗ ?? 0), 0),
    tỉ_lệ: tổng_số ? (số_trùng / tổng_số) * 100 : 0,
    theo_đài: {
      số_có: các_dòng.reduce((t, dòng) => t + dòng.theo_đài.filter((mục) => mục.có).length, 0),
      số_dự_đoán: các_dòng.reduce((t, dòng) => t + dòng.theo_đài.length, 0),
      vốn: các_dòng.reduce((t, dòng) => t + dòng.vốn_theo_đài, 0),
      lời_lỗ: các_dòng.reduce((t, dòng) => t + (dòng.lời_lỗ_theo_đài ?? 0), 0),
    },
    dự_đoán_giải_8: tổng_dự_đoán_hôm_qua((dòng) => dòng.dự_đoán_giải_8),
    dự_đoán_giải_8_đảo: tổng_dự_đoán_hôm_qua((dòng) => dòng.dự_đoán_giải_8_đảo),
    dự_đoán_đặc_biệt: tổng_dự_đoán_hôm_qua((dòng) => dòng.dự_đoán_đặc_biệt),
    dự_đoán_đặc_biệt_đảo: tổng_dự_đoán_hôm_qua((dòng) => dòng.dự_đoán_đặc_biệt_đảo),
    theo_đài_đảo: {
      số_có: các_dòng.reduce(
        (t, dòng) => t + dòng.theo_đài_đảo.filter((mục) => mục.có).length,
        0,
      ),
      số_dự_đoán: các_dòng.reduce((t, dòng) => t + dòng.theo_đài_đảo.length, 0),
      vốn: các_dòng.reduce((t, dòng) => t + dòng.vốn_theo_đài_đảo, 0),
      lời_lỗ: các_dòng.reduce((t, dòng) => t + (dòng.lời_lỗ_theo_đài_đảo ?? 0), 0),
    },
    // cột "tổng các số trước đó % 100": mua 1 số đó ở mọi đài của ngày
    tổng_trước: {
      số_có: số_ngày_có_tổng,
      tỉ_lệ: các_dòng.length ? (số_ngày_có_tổng / các_dòng.length) * 100 : 0,
      vốn: vốn_tổng_trước,
      lời_lỗ:
        các_dòng.reduce((tổng, dòng) => tổng + dòng.lô_tổng_trước, 0) *
          giá_so_sánh(2).tiền_thưởng_mỗi_lô -
        vốn_tổng_trước,
    },
  }
})

const các_đài_theo_thứ = computed(() =>
  THỨ_THEO_TUẦN.map(({ thứ, nhãn }) => ({
    nhãn,
    số_ngày: số_ngày_quay_theo_thứ.value.get(thứ)?.size ?? 0,
    các_đài: các_đài_hay_ra.value.filter((mục) => mục.thứ === thứ),
  })).filter((nhóm) => nhóm.các_đài.length > 0),
)

// Mỗi số từ 00 đến 99: mỗi lần số đó ra, ngày hôm sau có ra nữa không
const TẤT_CẢ_SỐ = Array.from({ length: 100 }, (_, i) => hai_chữ_số(i))
// Chỉ xét các lần số đó ra đúng N lô trong ngày (cộng các đài); '' = không lọc, '4+' = từ 4 lô trở lên
const lọc_số_lô = ref<'' | '1' | '2' | '3' | '4+'>('')
const đúng_số_lô = (lô: number) =>
  !lọc_số_lô.value || (lọc_số_lô.value === '4+' ? lô >= 4 : lô === Number(lọc_số_lô.value))

type Lần_Ra_Hôm_Sau = {
  ngày: string
  lô: number // số lô hôm đó (cộng các đài)
  ngày_kế: string
  có: boolean | null // null = ngày kế chưa có kết quả
  lô_kế: number
  số_đài_kế: number // số đài ngày kế (chưa có kết quả thì thứ 7 là 4 đài, còn lại 3 đài)
  vốn: number // mua số đó ở mọi đài của ngày kế: 15k mỗi đài
  lời_lỗ: number | null // null = ngày kế chưa có kết quả; mỗi lô trúng 80k
}
type Kết_Quả_Hôm_Sau = {
  số: string
  các_lần: Lần_Ra_Hôm_Sau[] // mới nhất trước
  số_lần_có_kết_quả: number
  số_lần_ra_lại: number
  lô_ngày_kế: number
  vốn: number // cộng các lần đã có kết quả
  lời_lỗ: number
}

const kết_quả_hôm_sau = computed<Kết_Quả_Hôm_Sau[]>(() => {
  const theo_ngày = new Map<number, { ngày: string; số_đài: number; đếm: Map<string, number> }>()
  for (const hàng of tất_cả_hàng.value) {
    const thời_điểm = đổi_ngày_thành_số(hàng[1])
    const nhóm = theo_ngày.get(thời_điểm) ?? {
      ngày: hàng[1],
      số_đài: 0,
      đếm: new Map<string, number>(),
    }
    nhóm.số_đài++
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      const số = giải.slice(-2).padStart(2, '0')
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(thời_điểm, nhóm)
  }
  const các_ngày = [...theo_ngày.keys()].sort((a, b) => b - a) // mới nhất trước

  return TẤT_CẢ_SỐ.map((số) => {
    const các_lần: Lần_Ra_Hôm_Sau[] = []
    for (const thời_điểm of các_ngày) {
      const nhóm = theo_ngày.get(thời_điểm)!
      const lô = nhóm.đếm.get(số) ?? 0
      if (lô === 0 || !đúng_số_lô(lô)) continue
      if (năm_lọc.value && nhóm.ngày.slice(-4) !== năm_lọc.value) continue
      const kế = theo_ngày.get(thời_điểm + MILI_GIÂY_MỖI_NGÀY)
      const lô_kế = kế?.đếm.get(số) ?? 0
      const số_đài_kế =
        kế?.số_đài ?? (new Date(thời_điểm + MILI_GIÂY_MỖI_NGÀY).getUTCDay() === 6 ? 4 : 3)
      const vốn = số_đài_kế * bảng_giá.value.lô
      các_lần.push({
        ngày: nhóm.ngày,
        lô,
        ngày_kế: đổi_thời_điểm_thành_ngày(thời_điểm + MILI_GIÂY_MỖI_NGÀY),
        có: kế ? lô_kế > 0 : null,
        lô_kế,
        số_đài_kế,
        vốn,
        lời_lỗ: kế ? lô_kế * bảng_giá.value.thưởng_2_số - vốn : null,
      })
    }
    const đã_có = các_lần.filter((lần) => lần.có !== null)
    return {
      số,
      các_lần,
      số_lần_có_kết_quả: đã_có.length,
      số_lần_ra_lại: đã_có.filter((lần) => lần.có).length,
      lô_ngày_kế: đã_có.reduce((tổng, lần) => tổng + lần.lô_kế, 0),
      vốn: đã_có.reduce((tổng, lần) => tổng + lần.vốn, 0),
      lời_lỗ: đã_có.reduce((tổng, lần) => tổng + (lần.lời_lỗ ?? 0), 0),
    }
  })
})

// Lựa chọn 5: chỉ hiện các số mới ra = các số đã ra trong ngày mới nhất có dữ liệu (cộng mọi đài)
const hiển_thị_số_hôm_sau = ref<'tất_cả' | 'mới_ra'>('tất_cả')
const số_mới_ra = computed(() => {
  let thời_điểm_mới_nhất = -Infinity
  let ngày_mới_nhất = ''
  for (const hàng of tất_cả_hàng.value) {
    const thời_điểm = đổi_ngày_thành_số(hàng[1])
    if (thời_điểm > thời_điểm_mới_nhất) {
      thời_điểm_mới_nhất = thời_điểm
      ngày_mới_nhất = hàng[1]
    }
  }
  const các_số = new Set<string>()
  for (const hàng of tất_cả_hàng.value) {
    if (hàng[1] !== ngày_mới_nhất) continue
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      các_số.add(giải.slice(-2).padStart(2, '0'))
    }
  }
  return { ngày: ngày_mới_nhất, các_số }
})
const kết_quả_hôm_sau_hiển_thị = computed(() =>
  hiển_thị_số_hôm_sau.value === 'mới_ra'
    ? kết_quả_hôm_sau.value.filter((mục) => số_mới_ra.value.các_số.has(mục.số))
    : kết_quả_hôm_sau.value,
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
// Lựa chọn 10: mỗi ngày (cộng các đài, 2 số cuối) có những số lộn nào (cả ab và ba cùng ra, vd 12 và 21)
// và số cặp nào (00, 11 ... 99). Mua các số đó của ngày liền trước ở mọi đài của ngày, 15k mỗi đài, trúng 80k mỗi lô.
type Mua_Lộn_Cặp = {
  số_mua: string[]
  trúng: { số: string; lô: number }[]
  vốn: number
  lời_lỗ: number | null // null = chưa có kết quả hoặc không có dữ liệu ngày trước
}
type Dòng_Lộn_Cặp = {
  ngày: string
  thời_điểm: number
  nhãn_xem_trước: string // 'hôm nay' | 'ngày mai' cho dòng xem trước, '' cho dòng đã có kết quả
  các_lộn: string[] // '12-21'
  các_cặp: string[]
  lô_lộn: number // tổng số lô trong ngày của các số lộn
  lô_cặp: number // tổng số lô trong ngày của các số cặp
  mua_lộn: Mua_Lộn_Cặp
  mua_cặp: Mua_Lộn_Cặp
  lời_lỗ: number | null
  mua_10_cặp: Mua_Lộn_Cặp // mua đủ 00, 11 ... 99 mỗi ngày, không cần ngày trước
  ngày_năm_trước: string
  mua_lộn_năm_trước: Mua_Lộn_Cặp
  mua_cặp_năm_trước: Mua_Lộn_Cặp
}
// Thêm: mua các số lộn / số cặp đã ra ở ngày năm trước (đúng ngày hoặc đúng thứ) ở mọi đài của ngày
const MƯỜI_SỐ_CẶP = Array.from({ length: 10 }, (_, i) => `${i}${i}`)
const tìm_lộn = (đếm: Map<string, number>) =>
  TẤT_CẢ_SỐ.filter((số) => số[0] < số[1] && đếm.has(số) && đếm.has(số[1] + số[0])).map(
    (số) => [số, số[1] + số[0]],
  )
const tìm_cặp = (đếm: Map<string, number>) =>
  TẤT_CẢ_SỐ.filter((số) => số[0] === số[1] && đếm.has(số))
const các_dòng_lộn_cặp = computed<Dòng_Lộn_Cặp[]>(() => {
  const theo_ngày = new Map<string, { số_đài: number; đếm: Map<string, number> }>()
  for (const hàng of tất_cả_hàng.value) {
    const nhóm = theo_ngày.get(hàng[1]) ?? { số_đài: 0, đếm: new Map<string, number>() }
    nhóm.số_đài++
    for (const giải of hàng[2].split(/\s+/).filter(Boolean)) {
      if (giải.length < 2) continue
      const số = giải.slice(-2)
      nhóm.đếm.set(số, (nhóm.đếm.get(số) ?? 0) + 1)
    }
    theo_ngày.set(hàng[1], nhóm)
  }

  const dựng = (ngày: string, nhãn_xem_trước: string): Dòng_Lộn_Cặp => {
    const thời_điểm = đổi_ngày_thành_số(ngày)
    const nay = theo_ngày.get(ngày)
    const trước = theo_ngày.get(đổi_thời_điểm_thành_ngày(thời_điểm - MILI_GIÂY_MỖI_NGÀY))
    const mua = (số_mua: string[], tính = !!trước): Mua_Lộn_Cặp => {
      if (!nay || !tính) return { số_mua, trúng: [], vốn: 0, lời_lỗ: null }
      const trúng = số_mua
        .filter((số) => nay.đếm.has(số))
        .map((số) => ({ số, lô: nay.đếm.get(số)! }))
      const vốn = số_mua.length * nay.số_đài * bảng_giá.value.lô
      const lô = trúng.reduce((t, mục) => t + mục.lô, 0)
      return { số_mua, trúng, vốn, lời_lỗ: lô * bảng_giá.value.thưởng_2_số - vốn }
    }
    const mua_lộn = mua(trước ? tìm_lộn(trước.đếm).flat() : [])
    const mua_cặp = mua(trước ? tìm_cặp(trước.đếm) : [])
    const tổng_lô = (các_số: string[]) => các_số.reduce((t, số) => t + (nay?.đếm.get(số) ?? 0), 0)
    const ngày_năm_trước = lấy_ngày_năm_trước(ngày)
    const năm_trước = theo_ngày.get(ngày_năm_trước)
    return {
      ngày_năm_trước,
      mua_lộn_năm_trước: mua(năm_trước ? tìm_lộn(năm_trước.đếm).flat() : [], !!năm_trước),
      mua_cặp_năm_trước: mua(năm_trước ? tìm_cặp(năm_trước.đếm) : [], !!năm_trước),
      lô_lộn: nay ? tổng_lô(tìm_lộn(nay.đếm).flat()) : 0,
      lô_cặp: nay ? tổng_lô(tìm_cặp(nay.đếm)) : 0,
      ngày,
      thời_điểm,
      nhãn_xem_trước,
      các_lộn: nay ? tìm_lộn(nay.đếm).map((hai_số) => hai_số.join('-')) : [],
      các_cặp: nay ? tìm_cặp(nay.đếm) : [],
      mua_lộn,
      mua_cặp,
      lời_lỗ: nay && trước ? mua_lộn.lời_lỗ! + mua_cặp.lời_lỗ! : null,
      mua_10_cặp: mua(MƯỜI_SỐ_CẶP, true),
    }
  }

  const kết_quả = [...theo_ngày.keys()]
    .filter((ngày) => !năm_lọc.value || ngày.slice(-4) === năm_lọc.value)
    .map((ngày) => dựng(ngày, ''))
  // Hôm nay (nếu chưa có kết quả) và ngày mai: hiện các số sẽ mua, chỉ khi ngày liền trước đã có kết quả
  for (const [nhãn, số_ngày_cộng] of [
    ['hôm nay', 0],
    ['ngày mai', 1],
  ] as const) {
    const bây_giờ = new Date()
    bây_giờ.setDate(bây_giờ.getDate() + số_ngày_cộng)
    const ngày = `${hai_chữ_số(bây_giờ.getDate())}/${hai_chữ_số(bây_giờ.getMonth() + 1)}/${bây_giờ.getFullYear()}`
    const ngày_trước = đổi_thời_điểm_thành_ngày(đổi_ngày_thành_số(ngày) - MILI_GIÂY_MỖI_NGÀY)
    if (theo_ngày.has(ngày) || !theo_ngày.has(ngày_trước)) continue
    if (năm_lọc.value && năm_lọc.value !== ngày.slice(-4)) continue
    kết_quả.push(dựng(ngày, nhãn))
  }
  return kết_quả.sort((a, b) => b.thời_điểm - a.thời_điểm)
})
// Lọc theo thứ của ngày: '' = tất cả; 0 = chủ nhật ... 6 = thứ 7. Dòng tổng cộng theo các ngày đang lọc
const thứ_lọc_lộn_cặp = ref<'' | number>('')
const các_dòng_lộn_cặp_theo_thứ = computed(() =>
  các_dòng_lộn_cặp.value.filter(
    (dòng) =>
      thứ_lọc_lộn_cặp.value === '' ||
      new Date(dòng.thời_điểm).getUTCDay() === thứ_lọc_lộn_cặp.value,
  ),
)
const tổng_lộn_cặp = computed(() =>
  các_dòng_lộn_cặp_theo_thứ.value.reduce(
    (t, dòng) => ({
      lộn: t.lộn + (dòng.mua_lộn.lời_lỗ ?? 0),
      cặp: t.cặp + (dòng.mua_cặp.lời_lỗ ?? 0),
      tất_cả: t.tất_cả + (dòng.lời_lỗ ?? 0),
      lô_lộn: t.lô_lộn + dòng.lô_lộn,
      lô_cặp: t.lô_cặp + dòng.lô_cặp,
      mười_cặp: t.mười_cặp + (dòng.mua_10_cặp.lời_lỗ ?? 0),
      lộn_năm_trước: t.lộn_năm_trước + (dòng.mua_lộn_năm_trước.lời_lỗ ?? 0),
      cặp_năm_trước: t.cặp_năm_trước + (dòng.mua_cặp_năm_trước.lời_lỗ ?? 0),
    }),
    {
      lộn: 0,
      cặp: 0,
      tất_cả: 0,
      lô_lộn: 0,
      lô_cặp: 0,
      mười_cặp: 0,
      lộn_năm_trước: 0,
      cặp_năm_trước: 0,
    },
  ),
)
</script>

<template>
  <div :style="{ padding: '12px' }">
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
          <option value="dự_đoán_ngày">2. Dự đoán theo ngày trong năm</option>
          <option value="thống_kê_quay_lại">3. Thống kê dự đoán số quay lại (số + 1)</option>
          <option value="năm_trước">4. Phân tích cùng ngày của năm trước</option>
          <option value="ngày_hôm_sau">5. Số lô ra, ngày hôm sau có ra nữa không</option>
          <option value="theo_đài">6. Theo đài: số hay ra trong năm</option>
          <option value="số_theo_tuần">7. Một số theo tuần: số lô mỗi ngày</option>
          <option value="ngày_trước">8. Dự đoán bằng ngày trước đó</option>
          <option value="phần_chục">9. Xem theo phần chục: giải 8 và giải đặc biệt</option>
          <option value="lộn_và_cặp">10. Số lộn và số cặp mỗi ngày</option>
          <option value="khoảng_cách_số">11. Khoảng cách giữa các lần ra: giải 8 và giải đặc biệt</option>
          <option value="giải_3_năm_trước">
            12. Dự đoán bằng giải 3 năm trước (2 số cuối), mua bao lô mọi đài
          </option>
          <option value="ngày_trước_theo_thứ">
            13. Dự đoán bằng các số ngày trước đó (thứ 3 lấy thứ 2…), theo từng thứ
          </option>
          <option value="giải_3_vị_trí">
            14. Dự đoán bằng giải 3 vị trí 3 của option 0 (2 số cuối), mua bao lô mọi đài
          </option>
          <option value="ba_số_giống">15. Ngày có lô kết thúc bằng 000, 111 … 999</option>
          <option value="giải_3_trùng_đuôi">
            * 16. Giải 3 năm trước có từ 2 số trùng 2 số cuối (3 đài = 6 số giải 3)
          </option>
          <option value="giải_5_thứ_7">
            17. Mua bao lô theo 2 số cuối giải 5, 7, 2, 1 năm trước, lọc theo thứ
          </option>
          <option value="dữ_liệu_gốc">Dữ liệu gốc</option>
        </select>
        năm
        <select v-model="năm_lọc">
          <option value="">tất cả</option>
          <option v-for="năm in các_năm" :key="năm" :value="năm">{{ năm }}</option>
        </select>
        giá
        <select v-model="loại_giá">
          <option v-for="(giá, loại) in BẢNG_GIÁ" :key="loại" :value="loại">
            lô {{ chữ_k(giá.lô) }}, đầu/cuối {{ chữ_k(giá.một_giải) }}, trúng
            {{ chữ_k(giá.thưởng_2_số) }} (3 số {{ chữ_k(giá.thưởng_3_số) }})
          </option>
        </select>
        <template
          v-if="['cần_mua', 'năm_trước', 'phần_chục', 'lộn_và_cặp', 'giải_3_vị_trí', 'giải_3_trùng_đuôi', 'giải_5_thứ_7'].includes(lựa_chọn)"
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
            :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '15px' }"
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
          xếp theo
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
        </div>
        <table
          :style="{
            marginTop: '8px',
            borderCollapse: 'collapse',
            fontFamily: 'monospace',
            fontSize: '15px',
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
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 0 2px 14px',
                      fontWeight: 'bold',
                      color: tháng.lô >= tháng.lô_cần ? '#16a34a' : '#dc2626',
                    }"
                  >
                    {{ tháng.lô }}/{{ tháng.lô_cần }}
                  </td>
                </tr>
              </template>
            </template>
          </tbody>
        </table>
      </template>

      <template v-else-if="lựa_chọn === 'ngày_trước_theo_thứ'">
        <div :style="{ marginTop: '6px' }">
          Lấy các số (2 số cuối của cả 18 số, mọi đài) của ngày liền trước để dự đoán 2 số cuối hôm nay: thứ 3
          lấy thứ 2, thứ 4 lấy thứ 3… Mua bao lô các số đó ở mọi đài, {{ chữ_k(bảng_giá.lô) }} mỗi số mỗi
          đài, mỗi lô trúng {{ chữ_k(bảng_giá.thưởng_2_số) }}
          {{ năm_lọc ? `(năm ${năm_lọc})` : '(tất cả các năm)' }}
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Hôm nay</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Lấy số của</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Số ngày</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Số mua TB</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Số ra lại</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lô trúng</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn</th>
                <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Lời/lỗ</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="mục in tổng_theo_thứ_ngày_trước" :key="mục.nhãn">
                <td :style="{ padding: '2px 14px 2px 0', fontWeight: 'bold' }">{{ mục.nhãn }}</td>
                <td :style="{ padding: '2px 14px' }">{{ mục.thứ_trước }}</td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">{{ mục.số_ngày }}</td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ mục.trung_bình_số.toFixed(1) }}
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ mục.số_số_ra_lại }}/{{ mục.số_số }}
                  <template v-if="mục.số_số > 0">
                    ({{ ((mục.số_số_ra_lại / mục.số_số) * 100).toFixed(0) }}%)</template
                  >
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">{{ mục.lô }}</td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ mục.vốn.toLocaleString('vi-VN') }}k
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 0 2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(mục.lời_lỗ),
                  }"
                >
                  {{ hiện_tiền(mục.lời_lỗ) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div :style="{ marginTop: '10px' }">
          lọc thứ
          <select v-model="thứ_lọc_ngày_trước_theo_thứ">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
        </div>
        <div v-if="dòng_ngày_trước_theo_thứ.length === 0" :style="{ marginTop: '6px' }">
          Chưa có dữ liệu để dự đoán.
        </div>
        <div v-else :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Lấy số của ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px', whiteSpace: 'nowrap' }">
                  Các số ngày trước (×n = số lô ngày trước; xanh = hôm nay có ra, (n) = số lô hôm nay)
                </th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Đài</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lô trúng</th>
                <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Lời/lỗ</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dòng in dòng_ngày_trước_theo_thứ" :key="dòng.ngày">
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ dòng.ngày }}<template v-if="dòng.chưa_có"> (chưa có kết quả)</template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ tên_thứ(dòng.thời_điểm) }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ dòng.ngày_trước }}
                  ({{ tên_thứ(đổi_ngày_thành_số(dòng.ngày_trước)) }})
                </td>
                <td
                  :style="{
                    padding: '2px 14px',
                    verticalAlign: 'top',
                    whiteSpace: 'nowrap',
                  }"
                >
                  <span
                    v-for="mục in dòng.các_số"
                    :key="mục.số"
                    :style="{
                      display: 'inline-block',
                      width: '9ch',
                      marginRight: '6px',
                      color: dòng.chưa_có ? 'inherit' : mục.lô > 0 ? '#16a34a' : '#dc2626',
                      fontWeight: mục.lô > 0 ? 'bold' : 'normal',
                    }"
                  >
                    {{ mục.số }}<small>×{{ mục.lô_trước }}</small
                    ><template v-if="mục.lô > 0">({{ mục.lô }})</template>
                  </span>
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                  {{ dòng.số_đài }}
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                  {{ dòng.vốn.toLocaleString('vi-VN') }}k
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                  {{ dòng.chưa_có ? '—' : dòng.tổng_lô }}
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 0 2px 14px',
                    verticalAlign: 'top',
                    fontWeight: 'bold',
                    color: dòng.lời_lỗ === null ? 'inherit' : màu_tiền(dòng.lời_lỗ),
                  }"
                >
                  {{ dòng.lời_lỗ === null ? '—' : hiện_tiền(dòng.lời_lỗ) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'giải_3_năm_trước'">
        <div :style="{ marginTop: '6px' }">
          lấy
          <select v-model.number="số_chữ_số_giải_3">
            <option :value="2">2 số cuối</option>
            <option :value="3">3 số cuối</option>
          </select>
          giải 3 năm trước (mọi đài) → mua bao lô ở mọi đài hôm nay, {{ chữ_k(bảng_giá.lô) }} mỗi số mỗi
          đài, mỗi lô trúng
          {{ chữ_k(số_chữ_số_giải_3 === 2 ? bảng_giá.thưởng_2_số : bảng_giá.thưởng_3_số) }}
          {{ năm_lọc ? `(năm ${năm_lọc})` : '(tất cả các năm)' }}
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <select v-model="thứ_lọc_giải_3">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
        </div>
        <div :style="{ marginTop: '4px' }">
          {{ thống_kê_giải_3.số_ngày }} ngày — trúng {{ thống_kê_giải_3.số_ngày_trúng }} ngày, lời
          {{ thống_kê_giải_3.số_ngày_lời }} ngày — {{ thống_kê_giải_3.lô }} lô — vốn
          {{ thống_kê_giải_3.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
          <b :style="{ color: màu_tiền(thống_kê_giải_3.lời_lỗ) }">{{
            hiện_tiền(thống_kê_giải_3.lời_lỗ)
          }}</b>
        </div>
        <div v-if="dòng_giải_3.length === 0" :style="{ marginTop: '6px' }">
          Chưa có dữ liệu năm trước để dự đoán.
        </div>
        <div v-else :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Số lấy từ (năm trước)</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Số mua ({{ số_chữ_số_giải_3 }} số cuối giải 3 năm trước)
                </th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Đài</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lô trúng</th>
                <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Lời/lỗ</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dòng in dòng_giải_3" :key="dòng.ngày">
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }}<template v-if="dòng.chưa_có"> (chưa có kết quả)</template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ tên_thứ(dòng.thời_điểm) }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày_năm_trước }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', fontWeight: 'bold' }">
                  <span
                    v-for="mục in dòng.các_số"
                    :key="mục.số"
                    :style="{
                      marginRight: '8px',
                      color: dòng.chưa_có ? 'inherit' : mục.lô > 0 ? '#16a34a' : '#dc2626',
                    }"
                  >
                    {{ mục.số }}<template v-if="mục.lô > 0">({{ mục.lô }})</template>
                  </span>
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">{{ dòng.số_đài }}</td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ dòng.vốn.toLocaleString('vi-VN') }}k
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ dòng.chưa_có ? '—' : dòng.tổng_lô }}
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 0 2px 14px',
                    fontWeight: 'bold',
                    color: dòng.lời_lỗ === null ? 'inherit' : màu_tiền(dòng.lời_lỗ),
                  }"
                >
                  {{ dòng.lời_lỗ === null ? '—' : hiện_tiền(dòng.lời_lỗ) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'giải_3_vị_trí'">
        <div :style="{ marginTop: '6px' }">
          lấy 2 số cuối của số ở vị trí {{ VỊ_TRÍ_GIẢI_3_MUA }} trong cột giải 3 của option 0 (index từ 0) →
          mua bao lô ở mọi đài hôm nay, {{ chữ_k(bảng_giá.lô) }} mỗi đài, mỗi lô trúng
          {{ chữ_k(bảng_giá.thưởng_2_số) }}
          {{ năm_lọc ? `(năm ${năm_lọc})` : '(tất cả các năm)' }}
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <select v-model="thứ_lọc_giải_3_vị_trí">
            <option value="">tất cả</option>
            <!-- chủ nhật đánh dấu * -->
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}{{ mục.thứ === 0 ? ' *' : '' }}
            </option>
          </select>
        </div>
        <div :style="{ marginTop: '4px' }">
          {{ thống_kê_giải_3_vị_trí.số_ngày }} ngày — trúng {{ thống_kê_giải_3_vị_trí.số_ngày_trúng }} ngày,
          lời {{ thống_kê_giải_3_vị_trí.số_ngày_lời }} ngày — {{ thống_kê_giải_3_vị_trí.lô }} lô — vốn
          {{ thống_kê_giải_3_vị_trí.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
          <b :style="{ color: màu_tiền(thống_kê_giải_3_vị_trí.lời_lỗ) }">{{
            hiện_tiền(thống_kê_giải_3_vị_trí.lời_lỗ)
          }}</b>
        </div>
        <div v-if="dòng_giải_3_vị_trí.length === 0" :style="{ marginTop: '6px' }">
          Chưa có dữ liệu năm trước để dự đoán.
        </div>
        <div v-else :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Số lấy từ (năm trước)</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Số mua</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Đài</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lô trúng</th>
                <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Lời/lỗ</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dòng in dòng_giải_3_vị_trí" :key="dòng.ngày">
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày }}<template v-if="dòng.chưa_có"> (chưa có kết quả)</template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ tên_thứ(dòng.thời_điểm) }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ dòng.ngày_năm_trước }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', fontWeight: 'bold' }">
                  <span
                    v-for="mục in dòng.các_số"
                    :key="mục.số"
                    :style="{
                      color: dòng.chưa_có ? 'inherit' : mục.lô > 0 ? '#16a34a' : '#dc2626',
                    }"
                  >
                    {{ mục.số }}<template v-if="mục.lô > 0">({{ mục.lô }})</template>
                  </span>
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">{{ dòng.số_đài }}</td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ dòng.vốn.toLocaleString('vi-VN') }}k
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ dòng.chưa_có ? '—' : dòng.tổng_lô }}
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 0 2px 14px',
                    fontWeight: 'bold',
                    color: dòng.lời_lỗ === null ? 'inherit' : màu_tiền(dòng.lời_lỗ),
                  }"
                >
                  {{ dòng.lời_lỗ === null ? '—' : hiện_tiền(dòng.lời_lỗ) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'ba_số_giống'">
        <div :style="{ marginTop: '6px' }">
          theo năm:
          <span v-for="mục in ba_số_giống_theo_năm" :key="mục.năm" :style="{ marginRight: '12px' }">
            {{ mục.năm }}: <b>{{ mục.số_ngày }}</b> ngày, <b>{{ mục.số_lô }}</b> lô
          </span>
        </div>
        <div v-if="dòng_ba_số_giống.length === 0" :style="{ marginTop: '6px' }">
          Không có ngày nào.
        </div>
        <div v-for="mục_năm in dòng_ba_số_giống.length ? ba_số_giống_theo_năm : []" :key="mục_năm.năm" :style="{ marginTop: '12px' }">
          <b>Năm {{ mục_năm.năm }} — {{ mục_năm.số_ngày }} ngày — tổng {{ mục_năm.số_lô }} lô</b>
          <div :style="{ overflowX: 'auto', marginTop: '4px' }">
            <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
              <thead>
                <tr>
                  <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Đài - số</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="dòng in mục_năm.các_dòng" :key="dòng.ngày">
                  <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">{{ dòng.ngày }}</td>
                  <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                    {{ tên_thứ(dòng.thời_điểm) }}
                  </td>
                  <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                    <span v-for="(mục, i) in dòng.các_số" :key="i" :style="{ marginRight: '12px' }">
                      {{ mục.đài }}: {{ mục.số.slice(0, -3)
                      }}<b :style="{ color: '#16a34a' }">{{ mục.số.slice(-3) }}</b>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'giải_3_trùng_đuôi'">
        <div :style="{ marginTop: '6px' }">
          giải 3 năm trước (mọi đài) có từ 2 số trùng 2 số cuối → mua bao lô 2 số đó ở mọi đài hôm nay,
          {{ chữ_k(bảng_giá.lô) }} mỗi số mỗi đài, mỗi lô trúng {{ chữ_k(bảng_giá.thưởng_2_số) }}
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
          ({{ mục_năm.số_ngày_có_trùng }} ngày có 2 số trùng) — trúng {{ mục_năm.số_ngày_trúng }} ngày, lời {{ mục_năm.số_ngày_lời }} ngày —
          {{ mục_năm.lô }} lô — vốn {{ mục_năm.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
          <b :style="{ color: màu_tiền(mục_năm.lời_lỗ) }">{{ hiện_tiền(mục_năm.lời_lỗ) }}</b>
          <div :style="{ overflowX: 'auto', marginTop: '4px' }">
            <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
              <thead>
                <tr>
                  <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày hiện tại</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Ngày năm trước</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                    Giải 3 năm trước (2 số cuối trùng tô màu, kèm lô hôm nay)
                  </th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Đài</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lô trúng</th>
                  <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Lời/lỗ</th>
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
                    {{ dòng.vốn.toLocaleString('vi-VN') }}k
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.chưa_có ? '—' : dòng.tổng_lô }}
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 0 2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color: dòng.lời_lỗ === null ? 'inherit' : màu_tiền(dòng.lời_lỗ),
                    }"
                  >
                    {{ dòng.lời_lỗ === null ? '—' : hiện_tiền(dòng.lời_lỗ) }}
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

      <template v-else-if="lựa_chọn === 'giải_5_thứ_7'">
        <div :style="{ marginTop: '6px' }">
          lấy 2 số cuối giải 5, giải 7, giải 2, giải 1 của mọi đài năm trước → mua bao lô các số đó ở
          mọi đài hôm nay, {{ chữ_k(bảng_giá.lô) }} mỗi số mỗi đài (mỗi giải mua riêng, lời/lỗ riêng từng giải),
          mỗi lô trúng {{ chữ_k(bảng_giá.thưởng_2_số) }}
          {{ năm_lọc ? `(năm ${năm_lọc})` : '(tất cả các năm)' }}
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <select v-model="thứ_lọc_giải_5">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
        </div>
        <div v-for="mục in thống_kê_giải_5_thứ_7" :key="mục.nhãn" :style="{ marginTop: '4px' }">
          <b>{{ mục.nhãn }}</b>: {{ mục.số_ngày }} ngày — trúng {{ mục.số_ngày_trúng }} ngày, lời
          {{ mục.số_ngày_lời }} ngày — {{ mục.lô }} lô — vốn {{ mục.vốn.toLocaleString('vi-VN') }}k —
          lời/lỗ: <b :style="{ color: màu_tiền(mục.lời_lỗ) }">{{ hiện_tiền(mục.lời_lỗ) }}</b>
        </div>
        <div v-if="dòng_giải_5_thứ_7.length === 0" :style="{ marginTop: '6px' }">
          Chưa có dữ liệu năm trước để dự đoán.
        </div>
        <div v-else :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Số lấy từ (năm trước)</th>
                <th
                  v-for="cột in CÁC_CỘT_GIẢI_17"
                  :key="cột.khóa"
                  :style="{ textAlign: 'left', padding: '2px 14px' }"
                >
                  {{ cột.nhãn }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dòng in dòng_giải_5_thứ_7" :key="dòng.ngày">
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ dòng.ngày }}<template v-if="dòng.chưa_có"> (chưa có kết quả)</template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ tên_thứ(dòng.thời_điểm) }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  {{ dòng.ngày_năm_trước }}
                  ({{ tên_thứ(đổi_ngày_thành_số(dòng.ngày_năm_trước)) }})
                </td>
                <td
                  v-for="cột in CÁC_CỘT_GIẢI_17"
                  :key="cột.khóa"
                  :style="{
                    padding: '2px 14px',
                    whiteSpace: 'nowrap',
                    fontWeight: 'bold',
                    verticalAlign: 'top',
                  }"
                >
                  <span
                    v-for="mục in dòng.các_cột[cột.khóa]"
                    :key="mục.số"
                    :style="{
                      marginRight: '8px',
                      color: dòng.chưa_có ? 'inherit' : mục.lô > 0 ? '#16a34a' : '#dc2626',
                    }"
                  >
                    {{ mục.số }}<template v-if="mục.lô > 0">({{ mục.lô }})</template>
                  </span>
                  <div
                    v-if="!dòng.chưa_có"
                    :style="{
                      fontWeight: 'normal',
                      color: màu_tiền(dòng.kết_quả[cột.khóa].lời_lỗ ?? 0),
                    }"
                  >
                    {{ dòng.kết_quả[cột.khóa].lô }} lô: {{ hiện_tiền(dòng.kết_quả[cột.khóa].lời_lỗ ?? 0) }}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'khoảng_cách_số'">
        <div :style="{ marginTop: '6px' }">
          chọn số
          <select v-model="số_khoảng_cách">
            <option v-for="số in TẤT_CẢ_SỐ" :key="số" :value="số">{{ số }}</option>
          </select>
          , giải
          <select v-model="giải_khoảng_cách">
            <option value="giải_8">giải 8</option>
            <option value="đặc_biệt">giải đặc biệt (2 số cuối)</option>
            <option value="cả_hai">giải 8 + giải đặc biệt</option>
          </select>
        </div>
        <div :style="{ marginTop: '6px' }">
          Số xanh ({{ giải_khoảng_cách === 'giải_8' ? 'giải 8' : giải_khoảng_cách === 'đặc_biệt' ? 'giải đặc biệt' : 'giải 8 + giải đặc biệt' }},
          lời/lỗ dương {{ năm_lọc ? `năm ${năm_lọc}` : 'tất cả các năm' }}):
          {{ các_số_xanh_khoảng_cách.danh_sách.length }} số
          <button
            v-for="mục in các_số_xanh_khoảng_cách.danh_sách"
            :key="mục.số"
            type="button"
            :style="{
              marginLeft: '6px',
              marginTop: '4px',
              fontFamily: 'monospace',
              color: màu_tiền(mục.lời_lỗ),
              fontWeight: mục.số === số_khoảng_cách ? 'bold' : 'normal',
            }"
            @click="số_khoảng_cách = mục.số"
          >
            <span v-if="mục.mọi_năm" :style="{ color: '#f59e0b', fontWeight: 'bold' }"
              >{{ mục.số }}★</span
            ><template v-else>{{ mục.số }}</template>
            {{ hiện_tiền(mục.lời_lỗ) }}
          </button>
          <div v-if="các_số_xanh_khoảng_cách.các_năm.length >= 2" :style="{ marginTop: '4px' }">
            ★ = số xanh ở mọi năm ({{ các_số_xanh_khoảng_cách.các_năm.join(', ') }}):
            {{ các_số_xanh_khoảng_cách.danh_sách.filter((mục) => mục.mọi_năm).length }} số
          </div>
        </div>
        <div v-if="khoảng_cách_theo_năm.length === 0" :style="{ marginTop: '6px' }">
          Số {{ số_khoảng_cách }} chưa ra lần nào ở lựa chọn này.
        </div>
        <div
          v-for="mục in khoảng_cách_theo_năm"
          :key="mục.năm"
          :style="{ marginTop: '10px', overflowX: 'auto' }"
        >
          <b>{{ mục.năm }}</b> — ra {{ mục.số_ngày_ra }} ngày; khoảng cách trung bình
          {{ mục.trung_bình.toFixed(1) }} ngày, lớn nhất {{ mục.lớn_nhất }}, nhỏ nhất
          {{ mục.nhỏ_nhất }}; từ lần ra cuối đến hết dữ liệu năm đó: {{ mục.chưa_ra_đến_nay }} ngày
          <div :style="{ marginTop: '2px' }">
            Mua mỗi ngày — vốn {{ mục.vốn.toLocaleString('vi-VN') }}k — thưởng
            {{ mục.thưởng.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(mục.lời_lỗ) }">{{ hiện_tiền(mục.lời_lỗ) }}</b>
          </div>
          <table
            :style="{
              marginTop: '4px',
              borderCollapse: 'collapse',
              fontFamily: 'monospace',
              fontSize: '14px',
            }"
          >
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày ra</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Khoảng cách (ngày)</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Đài · giải</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn (quãng này)</th>
                <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Lời/lỗ (quãng này)</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="lần in mục.các_lần" :key="lần.ngày">
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">{{ lần.ngày }}</td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ tên_thứ(lần.thời_điểm) }}
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', fontWeight: 'bold' }">
                  {{ lần.khoảng_cách }}
                  <small v-if="lần.từ_đầu_năm" :style="{ fontWeight: 'normal' }">(từ 01/01)</small>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">{{ lần.nguồn }}</td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ lần.vốn.toLocaleString('vi-VN') }}k
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 0 2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(lần.lời_lỗ),
                  }"
                >
                  {{ hiện_tiền(lần.lời_lỗ) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'dự_đoán_ngày'">
        <div :style="{ marginTop: '6px' }">
          Số = (thứ tự ngày trong năm) % 100. Số ngược = (số ngày còn lại đến 31/12) % 100. Có = số
          đó ra ở bất kỳ đài nào trong ngày (3 đài, thứ 7 là 4 đài).
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <select v-model="thứ_lọc_dự_đoán">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
        </div>
        <div
          v-for="cột in [
            { nhãn: 'Số', dữ_liệu: thống_kê_chuỗi_không.số },
            { nhãn: 'Số ngược', dữ_liệu: thống_kê_chuỗi_không.ngược },
          ]"
          :key="cột.nhãn"
          :style="{ marginTop: '4px' }"
        >
          {{ cột.nhãn }}: lâu nhất phải không <b>{{ cột.dữ_liệu.lớn_nhất }}</b> lần liên tiếp mới
          có<template v-if="cột.dữ_liệu.ngày"> (có vào {{ cột.dữ_liệu.ngày }})</template
          ><template v-if="cột.dữ_liệu.hiện_tại !== null"
            >; hiện đã không <b>{{ cột.dữ_liệu.hiện_tại }}</b> lần</template
          >
        </div>
        <div :style="{ overflowX: 'auto' }">
          <table
            :style="{
              marginTop: '6px',
              borderCollapse: 'collapse',
              fontFamily: 'monospace',
              fontSize: '14px',
            }"
          >
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Tháng</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Số ngày</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn</th>
                <th
                  v-for="cột in CÁC_CỘT_THỐNG_KÊ_DỰ_ĐOÁN"
                  :key="cột.nhãn"
                  :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'bottom' }"
                >
                  {{ cột.nhãn }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="nhóm in thống_kê_dự_đoán" :key="nhóm.nhãn">
                <td :style="{ padding: '2px 14px 2px 0', verticalAlign: 'top' }">
                  {{ nhóm.nhãn }}
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                  {{ nhóm.số_ngày }}
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                  {{ vốn(nhóm).toLocaleString('vi-VN') }}k
                </td>
                <td
                  v-for="cột in CÁC_CỘT_THỐNG_KÊ_DỰ_ĐOÁN"
                  :key="cột.nhãn"
                  :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }"
                >
                  <div>có {{ cột.có(nhóm) }} · {{ cột.lô(nhóm) }} lô</div>
                  <div :style="{ fontWeight: 'bold', color: màu_tiền(cột.lời_lỗ(nhóm)) }">
                    {{ hiện_tiền(cột.lời_lỗ(nhóm)) }}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div :style="{ overflowX: 'auto' }">
          <table
            :style="{
              marginTop: '8px',
              borderCollapse: 'collapse',
              fontFamily: 'monospace',
              fontSize: '15px',
            }"
          >
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Thứ</th>
                <th :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">Số</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Có/không</th>
                <th :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  Số ngược (ngày còn lại đến 31/12) % 100
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Có/không</th>
                <th :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  (Số + tháng + ngày) % 100
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Có/không</th>
                <th :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  |Số − tháng − ngày| % 100
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Có/không</th>
                <th :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  (Năm + tháng + ngày) % Số
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Có/không</th>
                <th :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  (Năm + tháng + ngày) % Số ngược
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Có/không</th>
                <th :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  (% Số + % Số ngược) % 100
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 0 2px 0' }">Có/không</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dòng in các_dòng_dự_đoán" :key="dòng.ngày">
                <td :style="{ padding: '2px 14px 2px 0' }">
                  {{ dòng.ngày }} ({{ dòng.số_đài }} đài)
                </td>
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">
                  {{ tên_thứ(dòng.thời_điểm) }}
                </td>
                <td
                  :style="{ textAlign: 'center', padding: '2px 8px 2px 14px', fontWeight: 'bold' }"
                >
                  {{ dòng.số }}
                </td>
                <td :style="{ padding: '2px 14px 2px 0', color: màu_có(dòng.có_số) }">
                  {{ chữ_có_theo_chuỗi(dòng.có_số, dòng.lô_số, dòng.chuỗi_không_số) }}
                </td>
                <td :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  {{ dòng.ngược }}
                </td>
                <td :style="{ padding: '2px 14px 2px 0', color: màu_có(dòng.có_ngược) }">
                  {{ chữ_có_theo_chuỗi(dòng.có_ngược, dòng.lô_ngược, dòng.chuỗi_không_ngược) }}
                </td>
                <td :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  {{ dòng.cộng_ngày }}
                </td>
                <td :style="{ padding: '2px 14px 2px 0', color: màu_có(dòng.có_cộng_ngày) }">
                  {{ chữ_có(dòng.có_cộng_ngày, dòng.lô_cộng_ngày) }}
                </td>
                <td :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  {{ dòng.trừ_ngày }}
                </td>
                <td :style="{ padding: '2px 14px 2px 0', color: màu_có(dòng.có_trừ_ngày) }">
                  {{ chữ_có(dòng.có_trừ_ngày, dòng.lô_trừ_ngày) }}
                </td>
                <td :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  {{ dòng.chia_tới === null ? '—' : hai_chữ_số(dòng.chia_tới) }}
                </td>
                <td :style="{ padding: '2px 14px 2px 0', color: màu_có(dòng.có_chia_tới) }">
                  {{ chữ_có(dòng.có_chia_tới, dòng.lô_chia_tới) }}
                </td>
                <td :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  {{ dòng.chia_lui === null ? '—' : hai_chữ_số(dòng.chia_lui) }}
                </td>
                <td :style="{ padding: '2px 14px 2px 0', color: màu_có(dòng.có_chia_lui) }">
                  {{ chữ_có(dòng.có_chia_lui, dòng.lô_chia_lui) }}
                </td>
                <td :style="{ textAlign: 'center', padding: '2px 8px 2px 14px' }">
                  {{ dòng.tổng_chia === null ? '—' : hai_chữ_số(dòng.tổng_chia) }}
                </td>
                <td :style="{ padding: '2px 0', color: màu_có(dòng.có_tổng_chia) }">
                  {{ chữ_có(dòng.có_tổng_chia, dòng.lô_tổng_chia) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'thống_kê_quay_lại'">
        <div :style="{ marginTop: '6px' }">
          Mỗi ngày lấy 2 số vừa ra mà quay lại sau lớn nhất trong ngày đó, dự đoán số + 1 và số + 2
          cho ngày hôm sau; có = số dự đoán ra ở bất kỳ đài nào hôm sau
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc
          <select v-model="lọc_hạng_quay_lại">
            <option value="">cả hạng 1 và hạng 2</option>
            <option value="1">quay lại hạng 1 (lớn nhất trong ngày)</option>
            <option value="2">quay lại hạng 2 (lớn thứ nhì trong ngày)</option>
          </select>
          dự đoán
          <select v-model="lọc_cộng_quay_lại">
            <option value="">số + 1 và số + 2</option>
            <option value="1">chỉ số + 1</option>
            <option value="2">chỉ số + 2</option>
          </select>
          thứ (ngày kế)
          <select v-model="thứ_lọc_quay_lại">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
        </div>
        <div v-if="lọc_cộng_quay_lại !== '2'" :style="{ marginTop: '4px' }">
          Số + 1: {{ thống_kê_quay_lại.số_lượt }} lượt đã có kết quả — có:
          {{ thống_kê_quay_lại.số_có }} — lô: {{ thống_kê_quay_lại.lô }} — vốn:
          {{ thống_kê_quay_lại.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
          <b :style="{ color: màu_tiền(thống_kê_quay_lại.lời_lỗ) }">{{
            hiện_tiền(thống_kê_quay_lại.lời_lỗ)
          }}</b>
        </div>
        <div v-if="lọc_cộng_quay_lại !== '1'" :style="{ marginTop: '4px' }">
          Số + 2: có: {{ thống_kê_quay_lại.cộng_2.số_có }} — lô: {{ thống_kê_quay_lại.cộng_2.lô }} —
          lời/lỗ:
          <b :style="{ color: màu_tiền(thống_kê_quay_lại.cộng_2.lời_lỗ) }">{{
            hiện_tiền(thống_kê_quay_lại.cộng_2.lời_lỗ)
          }}</b>
        </div>
        <table
          :style="{
            marginTop: '8px',
            borderCollapse: 'collapse',
            fontFamily: 'monospace',
            fontSize: '15px',
          }"
        >
          <thead>
            <tr>
              <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày ra</th>
              <th :style="{ textAlign: 'center', padding: '2px 14px' }">Số</th>
              <th :style="{ textAlign: 'right', padding: '2px 14px' }">Quay lại sau</th>
              <th :style="{ textAlign: 'center', padding: '2px 14px' }">Hạng</th>
              <th
                v-if="lọc_cộng_quay_lại !== '2'"
                :style="{ textAlign: 'center', padding: '2px 14px' }"
              >
                Dự đoán (+1)
              </th>
              <th :style="{ textAlign: 'left', padding: '2px 14px' }">Ngày kế</th>
              <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
              <th
                v-if="lọc_cộng_quay_lại !== '2'"
                :style="{ textAlign: 'left', padding: '2px 14px' }"
              >
                Có/không
              </th>
              <th
                v-if="lọc_cộng_quay_lại !== '2'"
                :style="{ textAlign: 'right', padding: '2px 14px' }"
              >
                Lời/lỗ
              </th>
              <th
                v-if="lọc_cộng_quay_lại !== '1'"
                :style="{ textAlign: 'center', padding: '2px 14px' }"
              >
                Dự đoán (+2)
              </th>
              <th
                v-if="lọc_cộng_quay_lại !== '1'"
                :style="{ textAlign: 'left', padding: '2px 14px' }"
              >
                Có/không (+2)
              </th>
              <th
                v-if="lọc_cộng_quay_lại !== '1'"
                :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }"
              >
                Lời/lỗ (+2)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="lượt in các_lượt_quay_lại" :key="lượt.ngày + lượt.số">
              <td :style="{ padding: '2px 14px 2px 0' }">{{ lượt.ngày }}</td>
              <td :style="{ textAlign: 'center', padding: '2px 14px' }">{{ lượt.số }}</td>
              <td :style="{ textAlign: 'right', padding: '2px 14px' }">{{ lượt.quay_lại_sau }}</td>
              <td :style="{ textAlign: 'center', padding: '2px 14px' }">{{ lượt.hạng }}</td>
              <td
                v-if="lọc_cộng_quay_lại !== '2'"
                :style="{ textAlign: 'center', padding: '2px 14px', fontWeight: 'bold' }"
              >
                {{ lượt.dự_đoán }}
              </td>
              <td :style="{ padding: '2px 14px' }">{{ lượt.ngày_kế }}</td>
              <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                {{ tên_thứ(lượt.thời_điểm + MILI_GIÂY_MỖI_NGÀY) }}
              </td>
              <td
                v-if="lọc_cộng_quay_lại !== '2'"
                :style="{ padding: '2px 14px', color: màu_có(lượt.có) }"
              >
                {{ chữ_có(lượt.có, lượt.lô) }}
              </td>
              <td
                v-if="lọc_cộng_quay_lại !== '2'"
                :style="{
                  textAlign: 'right',
                  padding: '2px 14px',
                  color: lượt.có === null ? 'inherit' : màu_tiền(tiền_lượt(lượt)),
                }"
              >
                {{ lượt.có === null ? '—' : hiện_tiền(tiền_lượt(lượt)) }}
              </td>
              <td
                v-if="lọc_cộng_quay_lại !== '1'"
                :style="{ textAlign: 'center', padding: '2px 14px', fontWeight: 'bold' }"
              >
                {{ lượt.dự_đoán_2 }}
              </td>
              <td
                v-if="lọc_cộng_quay_lại !== '1'"
                :style="{ padding: '2px 14px', color: màu_có(lượt.có_2) }"
              >
                {{ chữ_có(lượt.có_2, lượt.lô_2) }}
              </td>
              <td
                v-if="lọc_cộng_quay_lại !== '1'"
                :style="{
                  textAlign: 'right',
                  padding: '2px 0 2px 14px',
                  color: lượt.có_2 === null ? 'inherit' : màu_tiền(tiền_lượt_2(lượt)),
                }"
              >
                {{ lượt.có_2 === null ? '—' : hiện_tiền(tiền_lượt_2(lượt)) }}
              </td>
            </tr>
          </tbody>
        </table>
      </template>

      <template v-else-if="lựa_chọn === 'năm_trước'">
        <div :style="{ marginTop: '6px' }">
          so sánh
          <select v-model.number="số_chữ_số_so_sánh">
            <option :value="2">
              2 số cuối ({{ chữ_k(giá_so_sánh(2).giá_mỗi_đài) }}/đài, trúng 1 lô
              {{ giá_so_sánh(2).tiền_thưởng_mỗi_lô }}k)
            </option>
            <option :value="3">
              3 số cuối ({{ chữ_k(giá_so_sánh(3).giá_mỗi_đài) }}/đài, trúng 1 lô
              {{ giá_so_sánh(3).tiền_thưởng_mỗi_lô }}k)
            </option>
          </select>
          của các giải; lời/lỗ = mua tất cả các số năm trước ở mọi đài của ngày
        </div>
        <div v-if="các_dòng_năm_trước.length === 0" :style="{ marginTop: '6px' }">
          Chưa có dữ liệu năm trước để so sánh (cần tab năm
          {{ năm_lọc ? Number(năm_lọc) - 1 : 'trước' }} trong dữ liệu).
        </div>
        <template v-else>
          <div :style="{ marginTop: '6px' }">
            Mỗi ngày so với
            {{
              kiểu_năm_trước === 'đúng_thứ'
                ? 'ngày cùng thứ năm trước (lùi 364 ngày)'
                : 'cùng ngày/tháng của năm trước'
            }}: những số đã ra hôm đó năm trước, năm nay
            có ra lại không (xanh = có ra lại, đỏ = không; (n) = số lô năm trước).
          </div>
          <div :style="{ marginTop: '4px' }">
            {{ thống_kê_năm_trước.số_ngày }} ngày — {{ thống_kê_năm_trước.số_trùng }} /
            {{ thống_kê_năm_trước.tổng_số }} số ra lại ({{ thống_kê_năm_trước.tỉ_lệ.toFixed(1) }}%)
            — vốn {{ thống_kê_năm_trước.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(thống_kê_năm_trước.lời_lỗ) }">{{
              hiện_tiền(thống_kê_năm_trước.lời_lỗ)
            }}</b>
          </div>
          <div :style="{ overflowX: 'auto', marginTop: '4px' }">
            <table
              :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }"
            >
              <thead>
                <tr>
                  <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Nhóm</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">%</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Vốn</th>
                  <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">Lời/lỗ</th>
                </tr>
              </thead>
              <tbody>
                <template
                  v-for="nhóm in [
                    ...thống_kê_năm_trước.sao.map((mục) => ({ nhãn: mục.nhãn, dữ_liệu: mục })),
                    { nhãn: 'Chỉ 1 lô', dữ_liệu: thống_kê_năm_trước.chỉ_1_lô },
                    { nhãn: 'Chỉ 2 lô', dữ_liệu: thống_kê_năm_trước.chỉ_2_lô },
                    { nhãn: 'Chỉ 2 lô theo đài', dữ_liệu: thống_kê_năm_trước.chỉ_2_lô_theo_đài },
                    { nhãn: 'Từ 3 lô', dữ_liệu: thống_kê_năm_trước.từ_3_lô },
                    { nhãn: 'Từ 3 lô theo đài', dữ_liệu: thống_kê_năm_trước.từ_3_lô_theo_đài },
                    { nhãn: 'Từ 4 lô', dữ_liệu: thống_kê_năm_trước.từ_4_lô },
                    { nhãn: 'Từ 5 lô', dữ_liệu: thống_kê_năm_trước.từ_5_lô },
                    { nhãn: 'Số giữa', dữ_liệu: thống_kê_năm_trước.số_giữa },
                    ...(có_bộ_lọc_đang_bật
                      ? [{ nhãn: 'Số lọc', dữ_liệu: thống_kê_năm_trước.số_lọc }]
                      : []),
                  ]"
                  :key="nhóm.nhãn"
                >
                  <tr
                    :style="{ cursor: 'pointer' }"
                    title="Bấm để xem chia theo tháng"
                    @click="bật_tắt_nhóm(nhóm.nhãn)"
                  >
                    <td :style="{ padding: '2px 14px 2px 0', fontWeight: 'bold' }">
                      {{ các_nhóm_đang_mở.includes(nhóm.nhãn) ? '▾' : '▸' }} {{ nhóm.nhãn }}
                    </td>
                    <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                      {{ nhóm.dữ_liệu.số_trùng }}/{{ nhóm.dữ_liệu.tổng_số }}
                    </td>
                    <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                      {{ nhóm.dữ_liệu.tỉ_lệ.toFixed(1) }}%
                    </td>
                    <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                      {{ nhóm.dữ_liệu.vốn.toLocaleString('vi-VN') }}k
                    </td>
                    <td
                      :style="{
                        textAlign: 'right',
                        padding: '2px 0 2px 14px',
                        fontWeight: 'bold',
                        color: màu_tiền(nhóm.dữ_liệu.lời_lỗ),
                      }"
                    >
                      {{ hiện_tiền(nhóm.dữ_liệu.lời_lỗ) }}
                    </td>
                  </tr>
                  <template v-if="các_nhóm_đang_mở.includes(nhóm.nhãn)">
                    <tr
                      v-for="tháng in nhóm.dữ_liệu.theo_tháng"
                      :key="tháng.nhãn"
                      :style="{ opacity: 0.8 }"
                    >
                      <td :style="{ padding: '2px 14px 2px 16px' }">{{ tháng.nhãn }}</td>
                      <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                        {{ tháng.số_trùng }}/{{ tháng.tổng_số }}
                      </td>
                      <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                        {{ tháng.tỉ_lệ.toFixed(1) }}%
                      </td>
                      <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                        {{ tháng.vốn.toLocaleString('vi-VN') }}k
                      </td>
                      <td
                        :style="{
                          textAlign: 'right',
                          padding: '2px 0 2px 14px',
                          color: màu_tiền(tháng.lời_lỗ),
                        }"
                      >
                        {{ hiện_tiền(tháng.lời_lỗ) }}
                      </td>
                    </tr>
                  </template>
                </template>
              </tbody>
            </table>
          </div>
          <div :style="{ marginTop: '8px' }">
            lọc thứ
            <select v-model="thứ_lọc_năm_trước">
              <option value="">tất cả</option>
              <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
                {{ mục.nhãn }}
              </option>
            </select>
            , lọc số năm trước
            <input
              v-model="nhập_bộ_lọc_số"
              :placeholder="số_chữ_số_so_sánh === 2 ? '30(2)' : '300(2)'"
              :style="{ width: '70px', borderColor: lỗi_bộ_lọc_số ? '#dc2626' : undefined }"
              @keydown.enter="thêm_bộ_lọc_số"
              @input="lỗi_bộ_lọc_số = false"
            />
            <button type="button" @click="thêm_bộ_lọc_số">Thêm</button>
            <select v-model="chế_độ_lọc_số" :style="{ marginLeft: '6px' }">
              <option value="hoặc">hoặc (có ít nhất 1 số)</option>
              <option value="và">và (có đủ các số)</option>
            </select>
            <span v-if="lỗi_bộ_lọc_số" :style="{ color: '#dc2626', marginLeft: '6px' }">
              sai cú pháp, nhập {{ số_chữ_số_so_sánh === 2 ? '30(2)' : '300(2)' }} (số và số lô năm
              trước) hoặc chỉ số
            </span>
            <span
              v-for="(bộ_lọc, vị_trí) in các_bộ_lọc_số"
              :key="nhãn_bộ_lọc(bộ_lọc)"
              :style="{ marginLeft: '6px', whiteSpace: 'nowrap' }"
            >
              <button
                type="button"
                :style="{
                  fontFamily: 'monospace',
                  fontWeight: bộ_lọc.bật ? 'bold' : 'normal',
                  background: bộ_lọc.bật ? '#bfdbfe' : undefined,
                }"
                @click="bộ_lọc.bật = !bộ_lọc.bật"
              >
                {{ nhãn_bộ_lọc(bộ_lọc) }}
              </button>
              <button type="button" title="Xóa" @click="các_bộ_lọc_số.splice(vị_trí, 1)">×</button>
            </span>
          </div>
          <div v-if="các_bộ_lọc_số.some((mục) => mục.bật)" :style="{ marginTop: '4px' }">
            đang lọc: chỉ hiện các ngày năm trước có
            {{
              các_bộ_lọc_số
                .filter((mục) => mục.bật)
                .map(nhãn_bộ_lọc)
                .join(` ${chế_độ_lọc_số} `)
            }}
          </div>
          <div :style="{ overflowX: 'auto', marginTop: '8px' }">
            <table
              :style="{
                borderCollapse: 'collapse',
                fontFamily: 'monospace',
                fontSize: '14px',
              }"
            >
              <thead>
                <tr>
                  <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                  <template v-if="có_bộ_lọc_đang_bật">
                    <th :style="{ textAlign: 'right', padding: '2px 14px' }">Số lọc ra lại</th>
                    <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (số lọc)</th>
                  </template>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Cùng ngày năm trước</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Chỉ 1 lô ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (chỉ 1 lô)</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Chỉ 2 lô ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (chỉ 2 lô)</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Chỉ 2 lô theo đài</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Từ 3 lô ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (từ 3 lô)</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Từ 3 lô theo đài</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Từ 4 lô ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (từ 4 lô)</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Từ 5 lô ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (từ 5 lô)</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Số giữa</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (số giữa)</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                    Số ngày hôm trước ra lại hôm nay
                  </th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Số ★ ra lại</th>
                  <th
                    v-for="nhóm in CÁC_NHÓM_SAO"
                    :key="nhóm.nhãn"
                    :style="{ textAlign: 'right', padding: '2px 14px' }"
                  >
                    {{ nhóm.nhãn }}
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Các số năm trước
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="dòng in các_dòng_năm_trước_hiển_thị" :key="dòng.ngày">
                  <td :style="{ padding: '2px 14px 2px 0', verticalAlign: 'top' }">
                    {{ dòng.ngày
                    }}<template v-if="dòng.chưa_có_kết_quả"> ({{ dòng.nhãn_xem_trước }})</template>
                  </td>
                  <td :style="{ padding: '2px 14px', verticalAlign: 'top' }">
                    {{ tên_thứ(dòng.thời_điểm) }}
                  </td>
                  <template v-if="có_bộ_lọc_đang_bật">
                    <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                      {{ các_số_khớp_lọc(dòng).filter((mục) => mục.có).length }}/{{
                        các_số_khớp_lọc(dòng).length
                      }}
                      ({{
                        các_số_khớp_lọc(dòng)
                          .map((mục) => `${mục.số}${mục.có ? `(${mục.lô_nay})` : ''}`)
                          .join(', ')
                      }})
                    </td>
                    <td
                      :style="{
                        textAlign: 'right',
                        padding: '2px 14px',
                        verticalAlign: 'top',
                        fontWeight: 'bold',
                        color:
                          lời_lỗ_số_lọc(dòng) === null ? 'inherit' : màu_tiền(lời_lỗ_số_lọc(dòng)!),
                      }"
                    >
                      {{ lời_lỗ_số_lọc(dòng) === null ? '—' : hiện_tiền(lời_lỗ_số_lọc(dòng)!) }}
                    </td>
                  </template>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_trùng }}/{{ dòng.các_số.length }}
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color: dòng.lời_lỗ === null ? 'inherit' : màu_tiền(dòng.lời_lỗ),
                    }"
                  >
                    {{ dòng.lời_lỗ === null ? '—' : hiện_tiền(dòng.lời_lỗ) }}
                  </td>
                  <td :style="{ padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.ngày_năm_trước }} ({{ tên_thứ(đổi_ngày_thành_số(dòng.ngày_năm_trước)) }})
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_chỉ_1_lô_ra_lại }}/{{ dòng.số_chỉ_1_lô }}
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color:
                        dòng.lời_lỗ_chỉ_1_lô === null ? 'inherit' : màu_tiền(dòng.lời_lỗ_chỉ_1_lô),
                    }"
                  >
                    {{ dòng.lời_lỗ_chỉ_1_lô === null ? '—' : hiện_tiền(dòng.lời_lỗ_chỉ_1_lô) }}
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_chỉ_2_lô_ra_lại }}/{{ dòng.số_chỉ_2_lô }}
                    <template v-if="dòng.số_chỉ_2_lô > 0">
                      (<template
                        v-for="(mục, vị_trí) in dòng.các_số.filter((mục) => mục.lô_trước === 2)"
                        :key="mục.số"
                        ><template v-if="vị_trí > 0">, </template
                        ><span
                          :style="{
                            color: dòng.chưa_có_kết_quả
                              ? 'inherit'
                              : mục.có
                                ? '#16a34a'
                                : '#dc2626',
                            fontWeight: 'bold',
                          }"
                          >{{ mục.số }}<template v-if="mục.lô_nay > 0">({{ mục.lô_nay }})</template></span
                        ></template
                      >)
                    </template>
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color:
                        dòng.lời_lỗ_chỉ_2_lô === null ? 'inherit' : màu_tiền(dòng.lời_lỗ_chỉ_2_lô),
                    }"
                  >
                    {{ dòng.lời_lỗ_chỉ_2_lô === null ? '—' : hiện_tiền(dòng.lời_lỗ_chỉ_2_lô) }}
                  </td>
                  <td
                    :style="{ padding: '2px 14px', verticalAlign: 'top', whiteSpace: 'nowrap' }"
                  >
                    <template v-for="mục in [theo_đài_chỉ_2_lô.get(dòng.ngày)]" :key="dòng.ngày">
                      <template v-if="!mục || mục.các_số.length === 0">—</template>
                      <template v-else>
                        <div v-for="mục_số in mục.các_số" :key="mục_số.số">
                          <b>{{ mục_số.số }}</b
                          >:
                          <span
                            v-for="lượt in mục_số.mua"
                            :key="lượt.đài"
                            :style="{
                              marginRight: '6px',
                              color: dòng.chưa_có_kết_quả ? 'inherit' : màu_có(lượt.lô > 0),
                            }"
                          >
                            {{ lượt.đài }}<template v-if="lượt.lô > 0">({{ lượt.lô }})</template>
                          </span>
                        </div>
                        <b v-if="mục.lời_lỗ !== null" :style="{ color: màu_tiền(mục.lời_lỗ) }">{{
                          hiện_tiền(mục.lời_lỗ)
                        }}</b>
                      </template>
                    </template>
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_từ_3_lô_ra_lại }}/{{ dòng.số_từ_3_lô }}
                    <template v-if="dòng.số_từ_3_lô > 0">
                      (<template
                        v-for="(mục, vị_trí) in dòng.các_số.filter((mục) => mục.lô_trước >= 3)"
                        :key="mục.số"
                        ><template v-if="vị_trí > 0">, </template
                        ><span
                          :style="{
                            color: dòng.chưa_có_kết_quả
                              ? 'inherit'
                              : mục.có
                                ? '#16a34a'
                                : '#dc2626',
                          }"
                          >{{ mục.số
                          }}<template v-if="mục.lô_nay > 0">({{ mục.lô_nay }})</template></span
                        ></template
                      >)
                    </template>
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color:
                        dòng.lời_lỗ_từ_3_lô === null ? 'inherit' : màu_tiền(dòng.lời_lỗ_từ_3_lô),
                    }"
                  >
                    {{ dòng.lời_lỗ_từ_3_lô === null ? '—' : hiện_tiền(dòng.lời_lỗ_từ_3_lô) }}
                  </td>
                  <td
                    :style="{ padding: '2px 14px', verticalAlign: 'top', whiteSpace: 'nowrap' }"
                  >
                    <template v-for="mục in [theo_đài_từ_3_lô.get(dòng.ngày)]" :key="dòng.ngày">
                      <template v-if="!mục || mục.các_số.length === 0">—</template>
                      <template v-else>
                        <div v-for="mục_số in mục.các_số" :key="mục_số.số">
                          <b>{{ mục_số.số }}</b
                          >:
                          <span
                            v-for="lượt in mục_số.mua"
                            :key="lượt.đài"
                            :style="{
                              marginRight: '6px',
                              color: dòng.chưa_có_kết_quả ? 'inherit' : màu_có(lượt.lô > 0),
                            }"
                          >
                            {{ lượt.đài }}<template v-if="lượt.lô > 0">({{ lượt.lô }})</template>
                          </span>
                        </div>
                        <b v-if="mục.lời_lỗ !== null" :style="{ color: màu_tiền(mục.lời_lỗ) }">{{
                          hiện_tiền(mục.lời_lỗ)
                        }}</b>
                      </template>
                    </template>
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_từ_4_lô_ra_lại }}/{{ dòng.số_từ_4_lô }}
                    <template v-if="dòng.số_từ_4_lô > 0">
                      (<template
                        v-for="(mục, vị_trí) in dòng.các_số.filter((mục) => mục.lô_trước >= 4)"
                        :key="mục.số"
                        ><template v-if="vị_trí > 0">, </template
                        ><span
                          :style="{
                            color: dòng.chưa_có_kết_quả
                              ? 'inherit'
                              : mục.có
                                ? '#16a34a'
                                : '#dc2626',
                          }"
                          >{{ mục.số
                          }}<template v-if="mục.lô_nay > 0">({{ mục.lô_nay }})</template></span
                        ></template
                      >)
                    </template>
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color:
                        dòng.lời_lỗ_từ_4_lô === null ? 'inherit' : màu_tiền(dòng.lời_lỗ_từ_4_lô),
                    }"
                  >
                    {{ dòng.lời_lỗ_từ_4_lô === null ? '—' : hiện_tiền(dòng.lời_lỗ_từ_4_lô) }}
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_từ_5_lô_ra_lại }}/{{ dòng.số_từ_5_lô }}
                    <template v-if="dòng.số_từ_5_lô > 0">
                      (<template
                        v-for="(mục, vị_trí) in dòng.các_số.filter((mục) => mục.lô_trước >= 5)"
                        :key="mục.số"
                        ><template v-if="vị_trí > 0">, </template
                        ><span
                          :style="{
                            color: dòng.chưa_có_kết_quả
                              ? 'inherit'
                              : mục.có
                                ? '#16a34a'
                                : '#dc2626',
                          }"
                          >{{ mục.số
                          }}<template v-if="mục.lô_nay > 0">({{ mục.lô_nay }})</template></span
                        ></template
                      >)
                    </template>
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color:
                        dòng.lời_lỗ_từ_5_lô === null ? 'inherit' : màu_tiền(dòng.lời_lỗ_từ_5_lô),
                    }"
                  >
                    {{ dòng.lời_lỗ_từ_5_lô === null ? '—' : hiện_tiền(dòng.lời_lỗ_từ_5_lô) }}
                  </td>
                  <td :style="{ padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.các_số_giữa.filter((mục) => mục.có).length }}/{{
                      dòng.các_số_giữa.length
                    }}
                    <template v-if="dòng.các_số_giữa.length > 0">
                      (<template v-for="(mục, vị_trí) in dòng.các_số_giữa" :key="mục.số"
                        ><template v-if="vị_trí > 0">, </template
                        ><span
                          :style="{
                            color: dòng.chưa_có_kết_quả
                              ? 'inherit'
                              : mục.có
                                ? '#16a34a'
                                : '#dc2626',
                          }"
                          >{{ mục.số
                          }}<template v-if="mục.lô_nay > 0">({{ mục.lô_nay }})</template></span
                        ></template
                      >)
                    </template>
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color:
                        dòng.lời_lỗ_số_giữa === null ? 'inherit' : màu_tiền(dòng.lời_lỗ_số_giữa),
                    }"
                  >
                    {{ dòng.lời_lỗ_số_giữa === null ? '—' : hiện_tiền(dòng.lời_lỗ_số_giữa) }}
                  </td>
                  <td
                    :style="{
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      width: '260px',
                      minWidth: '260px',
                      whiteSpace: 'normal',
                    }"
                  >
                    <template
                      v-for="nhóm_hôm_trước in [
                        { nhãn: '1 lô', đúng: (lô: number) => lô === 1 },
                        { nhãn: '2 lô', đúng: (lô: number) => lô === 2 },
                        { nhãn: '≥3 lô', đúng: (lô: number) => lô >= 3 },
                      ]"
                      :key="nhóm_hôm_trước.nhãn"
                    >
                      <div
                        v-if="dòng.hôm_trước.some((mục) => nhóm_hôm_trước.đúng(mục.lô_trước))"
                      >
                        <small>{{ nhóm_hôm_trước.nhãn }}:</small>
                        <span
                          v-for="mục in dòng.hôm_trước.filter((mục) =>
                            nhóm_hôm_trước.đúng(mục.lô_trước),
                          )"
                          :key="mục.số"
                          :style="{
                            marginLeft: '6px',
                            fontWeight: 'bold',
                            color: dòng.chưa_có_kết_quả
                              ? 'inherit'
                              : mục.có
                                ? '#16a34a'
                                : '#dc2626',
                          }"
                          >{{ mục.số
                          }}<template v-if="mục.lô_nay > 0">({{ mục.lô_nay }})</template></span
                        >
                      </div>
                    </template>
                    <template v-if="dòng.hôm_trước.length === 0">—</template>
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.các_số.filter((mục) => mục.mọi_năm && mục.có).length }}/{{
                      dòng.các_số.filter((mục) => mục.mọi_năm).length
                    }}
                  </td>
                  <td
                    v-for="nhóm in CÁC_NHÓM_SAO"
                    :key="nhóm.nhãn"
                    :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }"
                  >
                    {{ tính_nhóm_sao(dòng, nhóm.đúng).ra_lại }}/{{
                      tính_nhóm_sao(dòng, nhóm.đúng).số
                    }}
                    <div
                      v-if="tính_nhóm_sao(dòng, nhóm.đúng).lời_lỗ !== null"
                      :style="{
                        fontWeight: 'bold',
                        color: màu_tiền(tính_nhóm_sao(dòng, nhóm.đúng).lời_lỗ!),
                      }"
                    >
                      {{ hiện_tiền(tính_nhóm_sao(dòng, nhóm.đúng).lời_lỗ!) }}
                    </div>
                  </td>
                  <td :style="{ padding: '2px 0 2px 14px' }">
                    <span
                      v-for="mục in dòng.các_số"
                      :key="mục.số"
                      :style="{
                        color: dòng.chưa_có_kết_quả ? 'inherit' : mục.có ? '#16a34a' : '#dc2626',
                        marginRight: '6px',
                        textDecoration: khớp_bộ_lọc_đang_bật(mục) ? 'underline' : 'none',
                        fontWeight: khớp_bộ_lọc_đang_bật(mục) ? 'bold' : 'normal',
                      }"
                    >
                      {{ mục.số }}<template v-if="mục.lô_trước > 1">({{ mục.lô_trước }})</template
                      ><template v-if="mục.mọi_năm"
                        ><span title="Số này cũng ra vào cùng ngày của mọi năm trước nữa">★</span></template
                      >
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </template>

      <template v-else-if="lựa_chọn === 'theo_đài'">
        <div :style="{ marginTop: '6px' }">
          xem
          <select v-model.number="số_chữ_số_theo_đài">
            <option :value="2">2 số cuối</option>
            <option :value="3">3 số cuối</option>
            <option :value="4">4 số cuối</option>
          </select>
          — mỗi đài hiện
          <select v-model.number="SỐ_HAY_RA_MỖI_ĐÀI">
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="50">50</option>
            <option :value="100">100</option>
          </select>
          số ra nhiều nhất
          {{ năm_lọc ? `trong năm ${năm_lọc}` : 'trong tất cả các năm' }}; số (n) = n lô
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc
          <select v-model="chế_độ_theo_đài">
            <option value="lô">
              lô ({{ số_chữ_số_theo_đài === 4 ? 'cả 16 giải' : 'cả 18 số' }})
            </option>
            <option value="đầu">đầu (2 số: giải 8, 3 số: giải 7, 4 số: giải 6)</option>
            <option value="cuối">cuối (giải đặc biệt)</option>
            <option value="đầu_cuối">đầu + cuối</option>
          </select>
        </div>
        <div v-for="nhóm in các_đài_theo_thứ" :key="nhóm.nhãn" :style="{ marginTop: '10px' }">
          <b>{{ nhóm.nhãn }}</b> ({{ nhóm.số_ngày }} lần quay)
          <div :style="{ overflowX: 'auto' }">
            <table
              :style="{
                borderCollapse: 'collapse',
                fontFamily: 'monospace',
                fontSize: '14px',
              }"
            >
              <thead>
                <tr>
                  <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Đài</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Số kỳ</th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">Các số hay ra</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="mục in nhóm.các_đài" :key="mục.đài">
                  <td
                    :style="{ padding: '2px 14px 2px 0', fontWeight: 'bold', verticalAlign: 'top' }"
                  >
                    {{ mục.đài }}
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ mục.số_kỳ }}
                  </td>
                  <td :style="{ padding: '2px 0 2px 14px' }">
                    <span
                      v-for="mục_số in mục.các_số"
                      :key="mục_số.số"
                      :style="{ marginRight: '10px' }"
                    >
                      <b>{{ mục_số.số }}</b> ({{ mục_số.số_lần }})
                    </span>
                    <div
                      v-for="dòng in mục.dòng_thêm"
                      :key="dòng.độ_dài"
                      :style="{ marginTop: '2px', opacity: 0.85 }"
                    >
                      {{ dòng.độ_dài }} số:
                      <template v-if="dòng.các_số.length === 0">—</template>
                      <span
                        v-for="mục_số in dòng.các_số"
                        :key="mục_số.số"
                        :style="{ marginRight: '10px' }"
                      >
                        <b>{{ mục_số.số }}</b> ({{ mục_số.số_lần }})
                      </span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'số_theo_tuần'">
        <div :style="{ marginTop: '6px' }">
          Số xanh (tổng lời/lỗ dương {{ năm_lọc ? `năm ${năm_lọc}` : 'tất cả các năm' }}):
          {{ các_số_xanh_theo_tuần.length }} số
          <button
            v-for="mục in các_số_xanh_theo_tuần"
            :key="mục.số"
            type="button"
            :title="`${mục.lô} lô`"
            :style="{
              marginLeft: '6px',
              marginTop: '4px',
              fontFamily: 'monospace',
              color: màu_tiền(mục.lời_lỗ),
              fontWeight: mục.số === số_đang_xem_theo_tuần ? 'bold' : 'normal',
            }"
            @click="số_đang_xem_theo_tuần = mục.số"
          >
            <span
              v-if="số_xanh_mọi_năm.số.has(mục.số)"
              :style="{ color: '#f59e0b', fontWeight: 'bold' }"
              >{{ mục.số }}★</span
            ><template v-else>{{ mục.số }}</template>
            {{ hiện_tiền(mục.lời_lỗ) }}
          </button>
        </div>
        <div :style="{ marginTop: '6px' }">
          lọc thứ
          <select v-model="thứ_lọc_số_theo_tuần">
            <option v-for="mục in THỨ_BẮT_ĐẦU_TỪ_CHỦ_NHẬT" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
        </div>
        <div :style="{ marginTop: '6px' }">
          Số xanh tổng ngày
          {{ THỨ_THEO_TUẦN.find((mục) => mục.thứ === thứ_lọc_số_theo_tuần)?.nhãn }} (tổng lời/lỗ dương
          {{ năm_lọc ? `năm ${năm_lọc}` : 'tất cả các năm' }}):
          {{ các_số_xanh_theo_thứ.danh_sách.length }} số
          <button
            v-for="mục in các_số_xanh_theo_thứ.danh_sách"
            :key="mục.số"
            type="button"
            :title="`${mục.lô} lô`"
            :style="{
              marginLeft: '6px',
              marginTop: '4px',
              fontFamily: 'monospace',
              color: màu_tiền(mục.lời_lỗ),
              fontWeight: mục.số === số_đang_xem_theo_tuần ? 'bold' : 'normal',
            }"
            @click="số_đang_xem_theo_tuần = mục.số"
          >
            <span v-if="mục.mọi_năm" :style="{ color: '#f59e0b', fontWeight: 'bold' }"
              >{{ mục.số }}★</span
            ><template v-else>{{ mục.số }}</template>
            {{ hiện_tiền(mục.lời_lỗ) }}
          </button>
        </div>
        <div :style="{ marginTop: '6px' }">
          chọn số
          <select v-model="số_đang_xem_theo_tuần">
            <option v-for="số in TẤT_CẢ_SỐ" :key="số" :value="số">{{ số }}</option>
          </select>
        </div>
        <template v-if="số_đang_xem_theo_tuần">
          <div :style="{ marginTop: '6px' }">
            Tổng: {{ tổng_số_theo_tuần.lô }} lô — vốn
            {{ tổng_số_theo_tuần.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(tổng_số_theo_tuần.lời_lỗ) }">{{
              hiện_tiền(tổng_số_theo_tuần.lời_lỗ)
            }}</b>
          </div>
          <div :style="{ overflowX: 'auto', marginTop: '8px' }">
            <table
              :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }"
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
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ tuần</th>
                  <th :style="{ textAlign: 'right', padding: '2px 0 2px 14px' }">
                    Lũy kế từ đầu năm
                  </th>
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
                    <small :style="{ fontWeight: 'bold', color: màu_tiền(mục.lời_lỗ) }">{{
                      hiện_tiền(mục.lời_lỗ)
                    }}</small>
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
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      fontWeight: 'bold',
                      color: màu_tiền(tổng_số_theo_tuần.lời_lỗ),
                      borderBottom: '1px solid currentColor',
                    }"
                  >
                    {{ hiện_tiền(tổng_số_theo_tuần.lời_lỗ) }}
                  </td>
                  <td :style="{ borderBottom: '1px solid currentColor' }"></td>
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
                      <small :style="{ color: màu_tiền(ngày.lời_lỗ) }">{{
                        hiện_tiền(ngày.lời_lỗ)
                      }}</small>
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
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      fontWeight: 'bold',
                      color: màu_tiền(dòng.lời_lỗ),
                    }"
                  >
                    {{ hiện_tiền(dòng.lời_lỗ) }}
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 0 2px 14px',
                      fontWeight: 'bold',
                      color: màu_tiền(dòng.lũy_kế),
                    }"
                  >
                    {{ hiện_tiền(dòng.lũy_kế) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </template>

      <template v-else-if="lựa_chọn === 'ngày_trước'">
        <div v-if="các_dòng_ngày_trước.length === 0" :style="{ marginTop: '6px' }">
          Chưa có dữ liệu để so sánh.
        </div>
        <template v-else>
          <div :style="{ marginTop: '6px' }">
            thứ
            <select v-model="thứ_lọc_ngày_trước">
              <option value="">tất cả</option>
              <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
                {{ mục.nhãn }}
              </option>
            </select>
            , lọc tổng số trước đó
            <select v-model="lọc_tổng_trước">
              <option value="">tất cả</option>
              <option v-for="mục in các_giá_trị_tổng_trước" :key="mục.giá_trị" :value="mục.giá_trị">
                {{ mục.giá_trị }} số ({{ mục.số_ngày }} ngày)
              </option>
            </select>
            <template v-if="khoảng_tổng_trước">
              <button type="button" @click="chọn_tổng_trước(khoảng_tổng_trước.nhỏ_nhất)">
                Nhỏ nhất ({{ khoảng_tổng_trước.nhỏ_nhất }})
              </button>
              <button type="button" @click="chọn_tổng_trước(khoảng_tổng_trước.lớn_nhất)">
                Lớn nhất ({{ khoảng_tổng_trước.lớn_nhất }})
              </button>
            </template>
            <button
              v-if="lọc_tổng_trước !== ''"
              type="button"
              @click="lọc_tổng_trước = ''"
            >
              Xóa lọc
            </button>
          </div>
          <div :style="{ marginTop: '4px' }">
            {{ thống_kê_ngày_trước.số_ngày }} ngày — {{ thống_kê_ngày_trước.số_trùng }} /
            {{ thống_kê_ngày_trước.tổng_số }} số ra lại ({{
              thống_kê_ngày_trước.tỉ_lệ.toFixed(1)
            }}%) — vốn {{ thống_kê_ngày_trước.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(thống_kê_ngày_trước.lời_lỗ) }">{{
              hiện_tiền(thống_kê_ngày_trước.lời_lỗ)
            }}</b>
          </div>
          <div :style="{ marginTop: '4px' }">
            Tổng các số trước đó % 100 — {{ thống_kê_ngày_trước.tổng_trước.số_có }} /
            {{ thống_kê_ngày_trước.số_ngày }} ngày có ({{
              thống_kê_ngày_trước.tổng_trước.tỉ_lệ.toFixed(1)
            }}%) — vốn {{ thống_kê_ngày_trước.tổng_trước.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(thống_kê_ngày_trước.tổng_trước.lời_lỗ) }">{{
              hiện_tiền(thống_kê_ngày_trước.tổng_trước.lời_lỗ)
            }}</b>
          </div>
          <div :style="{ marginTop: '4px' }">
            Tổng theo từng đài,
            <select v-model="cách_mua_theo_đài">
              <option value="từng_đài">mua theo từng đài (mỗi số ở đúng đài của nó)</option>
              <option value="mọi_đài">mua mỗi số ở cả 3/4 đài</option>
            </select>
            — {{ thống_kê_ngày_trước.theo_đài.số_có }} /
            {{ thống_kê_ngày_trước.theo_đài.số_dự_đoán }} số có — vốn
            {{ thống_kê_ngày_trước.theo_đài.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(thống_kê_ngày_trước.theo_đài.lời_lỗ) }">{{
              hiện_tiền(thống_kê_ngày_trước.theo_đài.lời_lỗ)
            }}</b>
          </div>
          <div :style="{ marginTop: '4px' }">
            Nghịch đảo tổng theo từng đài —{{ thống_kê_ngày_trước.theo_đài_đảo.số_có }} /
            {{ thống_kê_ngày_trước.theo_đài_đảo.số_dự_đoán }} số có — vốn
            {{ thống_kê_ngày_trước.theo_đài_đảo.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(thống_kê_ngày_trước.theo_đài_đảo.lời_lỗ) }">{{
              hiện_tiền(thống_kê_ngày_trước.theo_đài_đảo.lời_lỗ)
            }}</b>
          </div>
          <div
            v-for="cột in [
              { nhãn: 'Dự đoán giải 8 hôm qua', dữ_liệu: thống_kê_ngày_trước.dự_đoán_giải_8 },
              {
                nhãn: 'Nghịch đảo dự đoán giải 8 hôm qua',
                dữ_liệu: thống_kê_ngày_trước.dự_đoán_giải_8_đảo,
              },
              {
                nhãn: 'Dự đoán giải đặc biệt (2 số cuối) hôm qua',
                dữ_liệu: thống_kê_ngày_trước.dự_đoán_đặc_biệt,
              },
              {
                nhãn: 'Nghịch đảo dự đoán giải đặc biệt (2 số cuối) hôm qua',
                dữ_liệu: thống_kê_ngày_trước.dự_đoán_đặc_biệt_đảo,
              },
            ]"
            :key="cột.nhãn"
            :style="{ marginTop: '4px' }"
          >
            {{ cột.nhãn }} — {{ cột.dữ_liệu.số_có }} / {{ cột.dữ_liệu.số_dự_đoán }} số có — vốn
            {{ cột.dữ_liệu.vốn.toLocaleString('vi-VN') }}k — lời/lỗ:
            <b :style="{ color: màu_tiền(cột.dữ_liệu.lời_lỗ) }">{{
              hiện_tiền(cột.dữ_liệu.lời_lỗ)
            }}</b>
          </div>
          <div :style="{ overflowX: 'auto', marginTop: '8px' }">
            <table
              :style="{
                borderCollapse: 'collapse',
                fontFamily: 'monospace',
                fontSize: '14px',
                tableLayout: 'auto',
              }"
            >
              <thead>
                <tr>
                  <th
                    :style="{ textAlign: 'left', padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }"
                  >
                    Ngày hiện tại
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px' }">Ngày trước đó</th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px', minWidth: '300px' }">
                    Kết quả hiện tại
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 14px', minWidth: '300px' }">
                    Kết quả trước đó
                  </th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Ra lại</th>
                  <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ</th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Tổng các số trước đó % 100
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Tổng theo từng đài % 100
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Nghịch đảo tổng theo từng đài
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Dự đoán giải 8 hôm qua
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Nghịch đảo dự đoán giải 8 hôm qua
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Dự đoán giải đặc biệt (2 số cuối) hôm qua
                  </th>
                  <th :style="{ textAlign: 'left', padding: '2px 0 2px 14px' }">
                    Nghịch đảo dự đoán giải đặc biệt (2 số cuối) hôm qua
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="dòng in các_dòng_ngày_trước_hiển_thị" :key="dòng.ngày">
                  <td :style="{ padding: '2px 14px 2px 0', verticalAlign: 'top' }">
                    {{ dòng.ngày
                    }}<template v-if="dòng.chưa_có_kết_quả"> ({{ dòng.nhãn_xem_trước }})</template>
                  </td>
                  <td
                    :style="{ padding: '2px 14px', verticalAlign: 'top', whiteSpace: 'nowrap' }"
                  >
                    {{ tên_thứ(dòng.thời_điểm) }}
                  </td>
                  <td :style="{ padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.ngày_trước }}
                  </td>
                  <td
                    :style="{
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      width: '300px',
                      minWidth: '300px',
                      maxWidth: '300px',
                      whiteSpace: 'normal',
                      wordBreak: 'break-word',
                    }"
                  >
                    <template v-if="dòng.chưa_có_kết_quả">—</template>
                    <template v-else>
                      <span
                        v-for="mục in dòng.kết_quả_nay"
                        :key="mục.số"
                        :style="{
                          marginRight: '6px',
                          fontWeight: mục.trong_dự_đoán ? 'bold' : 'normal',
                          color: mục.trong_dự_đoán ? '#16a34a' : 'inherit',
                        }"
                      >
                        {{ mục.số }}<template v-if="mục.lô > 1">({{ mục.lô }})</template>
                      </span>
                    </template>
                  </td>
                  <td
                    :style="{
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      width: '300px',
                      minWidth: '300px',
                      maxWidth: '300px',
                      whiteSpace: 'normal',
                      wordBreak: 'break-word',
                    }"
                  >
                    <span
                      v-for="mục in dòng.kết_quả_trước"
                      :key="mục.số"
                      :style="{
                        marginRight: '6px',
                        color: dòng.chưa_có_kết_quả ? 'inherit' : mục.có ? '#16a34a' : '#dc2626',
                      }"
                    >
                      {{ mục.số }}<template v-if="mục.lô_trước > 1">({{ mục.lô_trước }})</template>
                    </span>
                  </td>
                  <td :style="{ textAlign: 'right', padding: '2px 14px', verticalAlign: 'top' }">
                    {{ dòng.số_trùng }}/{{ dòng.kết_quả_trước.length }}
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 14px',
                      verticalAlign: 'top',
                      fontWeight: 'bold',
                      color: dòng.lời_lỗ === null ? 'inherit' : màu_tiền(dòng.lời_lỗ),
                    }"
                  >
                    {{ dòng.lời_lỗ === null ? '—' : hiện_tiền(dòng.lời_lỗ) }}
                  </td>
                  <td
                    :style="{
                      padding: '2px 0 2px 14px',
                      verticalAlign: 'top',
                      color: màu_có(dòng.có_tổng_trước),
                    }"
                  >
                    <b>{{ dòng.tổng_trước }}</b> —
                    {{ chữ_có(dòng.có_tổng_trước, dòng.lô_tổng_trước) }}
                  </td>
                  <td
                    :style="{
                      padding: '2px 0 2px 14px',
                      verticalAlign: 'top',
                      whiteSpace: 'nowrap',
                    }"
                  >
                    <div
                      v-for="mục in dòng.theo_đài"
                      :key="mục.đài"
                      :style="{ color: màu_có(mục.có) }"
                    >
                      {{ mục.đài }} <b>{{ mục.số }}</b> — {{ chữ_có(mục.có, mục.lô) }}
                    </div>
                    <b
                      v-if="dòng.lời_lỗ_theo_đài !== null"
                      :style="{ color: màu_tiền(dòng.lời_lỗ_theo_đài) }"
                      >{{ hiện_tiền(dòng.lời_lỗ_theo_đài) }}</b
                    >
                  </td>
                  <td
                    :style="{
                      padding: '2px 0 2px 14px',
                      verticalAlign: 'top',
                      whiteSpace: 'nowrap',
                    }"
                  >
                    <div
                      v-for="mục in dòng.theo_đài_đảo"
                      :key="mục.đài"
                      :style="{ color: màu_có(mục.có) }"
                    >
                      {{ mục.đài }} <b>{{ mục.số }}</b> — {{ chữ_có(mục.có, mục.lô) }}
                    </div>
                    <b
                      v-if="dòng.lời_lỗ_theo_đài_đảo !== null"
                      :style="{ color: màu_tiền(dòng.lời_lỗ_theo_đài_đảo) }"
                      >{{ hiện_tiền(dòng.lời_lỗ_theo_đài_đảo) }}</b
                    >
                  </td>
                  <td
                    v-for="(cột, vị_trí_cột) in [
                      dòng.dự_đoán_giải_8,
                      dòng.dự_đoán_giải_8_đảo,
                      dòng.dự_đoán_đặc_biệt,
                      dòng.dự_đoán_đặc_biệt_đảo,
                    ]"
                    :key="vị_trí_cột"
                    :style="{
                      padding: '2px 0 2px 14px',
                      verticalAlign: 'top',
                      whiteSpace: 'nowrap',
                    }"
                  >
                    <template v-if="cột.các_đài.length === 0">—</template>
                    <div
                      v-for="mục in cột.các_đài"
                      :key="mục.đài"
                      :style="{ color: màu_có(mục.có) }"
                    >
                      {{ mục.đài }} <b>{{ mục.số }}</b> — {{ chữ_có(mục.có, mục.lô) }}
                    </div>
                    <b v-if="cột.lời_lỗ !== null" :style="{ color: màu_tiền(cột.lời_lỗ) }">{{
                      hiện_tiền(cột.lời_lỗ)
                    }}</b>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </template>

      <template v-else-if="lựa_chọn === 'phần_chục'">
        <div :style="{ marginTop: '6px' }">
          xem phần chục
          <select v-model.number="chục_đang_chọn">
            <option v-for="chục in 10" :key="chục" :value="chục - 1">
              {{ nhãn_phần_chục(chục - 1) }}
            </option>
          </select>
          , thứ
          <select v-model="thứ_lọc_phần_chục">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}{{ THỨ_CÓ_DẤU_SAO.includes(mục.thứ) ? ' *' : '' }}
            </option>
          </select>
          , 4 cột năm trước mua
          <select v-model="cách_mua_năm_trước">
            <option value="mọi_đài">hết đài (mỗi số ở cả 3/4 đài)</option>
            <option value="đài_chính_nó">đài chính nó (mỗi số chỉ 1 đài)</option>
            <option value="trừ_đài_chính_nó">hết đài trừ đài chính nó</option>
          </select>
          (giá {{ chữ_k(bảng_giá.một_giải) }}/đài mỗi giải, trúng 1 lần {{ chữ_k(bảng_giá.thưởng_2_số) }}) — thống kê 2 số của giải 8 và 2 số cuối của giải
          đặc biệt
          {{ năm_lọc ? `trong năm ${năm_lọc}` : 'trong tất cả các năm' }} (xanh = thuộc phần chục
          đang chọn; trung bình mỗi nhóm khoảng 10%)
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Phần chục</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Có kết quả (ngày)</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Tổng dự đoán</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Tổng đúng</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">
                  Lời/lỗ (đầu + cuối, {{ chữ_k(bảng_giá.một_giải) }}/số/đài, trúng {{ chữ_k(bảng_giá.thưởng_2_số) }})
                </th>
              </tr>
            </thead>
            <tbody>
              <template v-for="mục in thống_kê_phần_chục.tổng_theo_chục" :key="mục.chục">
                <tr
                  :style="{ cursor: 'pointer' }"
                  title="Bấm để xem chia theo tháng"
                  @click="bật_tắt_chục(mục.chục)"
                >
                <td :style="{ padding: '2px 14px 2px 0', fontWeight: 'bold' }">
                  {{ các_chục_đang_mở.includes(mục.chục) ? '▾' : '▸' }}
                  {{ mục.chục === 0 ? '00' : `${mục.chục}x` }}
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ mục.có_kết_quả
                  }}<template v-if="thống_kê_phần_chục.số_ngày_đã_có > 0">
                    ({{
                      ((mục.có_kết_quả / thống_kê_phần_chục.số_ngày_đã_có) * 100).toFixed(0)
                    }}%)</template
                  >
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">{{ mục.dự_đoán }}</td>
                <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                  {{ mục.trúng
                  }}<template v-if="mục.dự_đoán > 0">
                    ({{ ((mục.trúng / mục.dự_đoán) * 100).toFixed(0) }}%)</template
                  >
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(mục.lời_lỗ),
                  }"
                >
                  {{ hiện_tiền(mục.lời_lỗ) }}
                </td>
              </tr>
                <template v-if="các_chục_đang_mở.includes(mục.chục)">
                  <tr v-for="tháng in mục.theo_tháng" :key="tháng.nhãn" :style="{ opacity: 0.8 }">
                    <td :style="{ padding: '2px 14px 2px 16px' }">{{ tháng.nhãn }}</td>
                    <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                      {{ tháng.có_kết_quả }} ({{
                        ((tháng.có_kết_quả / tháng.số_ngày) * 100).toFixed(0)
                      }}%)
                    </td>
                    <td :style="{ textAlign: 'right', padding: '2px 14px' }">{{ tháng.dự_đoán }}</td>
                    <td :style="{ textAlign: 'right', padding: '2px 14px' }">
                      {{ tháng.trúng
                      }}<template v-if="tháng.dự_đoán > 0">
                        ({{ ((tháng.trúng / tháng.dự_đoán) * 100).toFixed(0) }}%)</template
                      >
                    </td>
                    <td
                      :style="{
                        textAlign: 'right',
                        padding: '2px 14px',
                        color: màu_tiền(tháng.lời_lỗ),
                      }"
                    >
                      {{ hiện_tiền(tháng.lời_lỗ) }}
                    </td>
                  </tr>
                </template>
              </template>
            </tbody>
          </table>
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table :style="{ borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '14px' }">
            <thead>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 14px 2px 0' }">Ngày</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Thứ</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Giải 8 (từng đài) · lời/lỗ
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Giải đặc biệt (2 số cuối, từng đài) · lời/lỗ
                </th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (đầu + cuối)</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Kết quả (phần chục)</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Ngày năm trước</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Dự đoán (phần chục) từ năm trước [đầu · cuối] [lời/lỗ đầu · lời/lỗ cuối]
                </th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Lời/lỗ (dự đoán) phần chục</th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">Trúng đầu / cuối</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Giải 8 năm trước</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">Giải 7 năm trước</th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Giải đặc biệt năm trước (2 số cuối)
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Giải đặc biệt năm trước (3 số cuối)
                </th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">
                  Số năm trước trùng · lời/lỗ ({{ chữ_k(2 * bảng_giá.một_giải) }}/số/đài, trúng {{ chữ_k(bảng_giá.thưởng_2_số) }})
                </th>
                <th :style="{ textAlign: 'right', padding: '2px 14px' }">
                  Mua lô số năm trước: lô · lời/lỗ ({{ chữ_k(bảng_giá.lô) }}/số/đài, trúng {{ chữ_k(bảng_giá.thưởng_2_số) }}/lô)
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Nghịch đảo số năm trước: số · lô · lời/lỗ ({{ chữ_k(bảng_giá.lô) }}/số/đài, trúng {{ chữ_k(bảng_giá.thưởng_2_số) }}/lô)
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Số đài nào mua đài đó ({{ chữ_k(bảng_giá.lô) }}/số, trúng {{ chữ_k(bảng_giá.thưởng_2_số) }}/lô)
                </th>
                <th :style="{ textAlign: 'left', padding: '2px 14px' }">
                  Tổng đầu + cuối theo đài ({{ chữ_k(bảng_giá.lô) }}/số, trúng {{ chữ_k(bảng_giá.thưởng_2_số) }}/lô)
                </th>
                <th
                  v-for="tên in ['Đài chính', 'Đài phụ 1', 'Đài phụ 2', 'Đài phụ 3']"
                  :key="tên"
                  :style="{ textAlign: 'left', padding: '2px 14px' }"
                >
                  {{ tên }} · giải 8 năm trước (mua lô mọi đài, {{ chữ_k(bảng_giá.lô) }}/đài, trúng
                  {{ chữ_k(bảng_giá.thưởng_2_số) }}/lô)
                </th>
              </tr>
              <tr>
                <td
                  :style="{
                    padding: '2px 14px 2px 0',
                    fontWeight: 'bold',
                    borderBottom: '1px solid currentColor',
                    whiteSpace: 'nowrap',
                  }"
                >
                  Tổng
                </td>
                <td :style="{ borderBottom: '1px solid currentColor' }"></td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_giải_8.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_giải_8.lời_lỗ) }}
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_đặc_biệt.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_đặc_biệt.lời_lỗ) }}
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(
                      thống_kê_phần_chục.tiền_giải_8.lời_lỗ +
                        thống_kê_phần_chục.tiền_đặc_biệt.lời_lỗ,
                    ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{
                    hiện_tiền(
                      thống_kê_phần_chục.tiền_giải_8.lời_lỗ +
                        thống_kê_phần_chục.tiền_đặc_biệt.lời_lỗ,
                    )
                  }}
                </td>
                <td :style="{ borderBottom: '1px solid currentColor' }"></td>
                <td :style="{ borderBottom: '1px solid currentColor' }"></td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', borderBottom: '1px solid currentColor' }">
                  [<b :style="{ color: màu_tiền(thống_kê_phần_chục.tiền_dự_đoán_đầu.lời_lỗ) }">{{
                    hiện_tiền(thống_kê_phần_chục.tiền_dự_đoán_đầu.lời_lỗ)
                  }}</b>
                  ·
                  <b :style="{ color: màu_tiền(thống_kê_phần_chục.tiền_dự_đoán_cuối.lời_lỗ) }">{{
                    hiện_tiền(thống_kê_phần_chục.tiền_dự_đoán_cuối.lời_lỗ)
                  }}</b
                  >]
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_dự_đoán.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_dự_đoán.lời_lỗ) }}
                </td>
                <td :style="{ borderBottom: '1px solid currentColor' }"></td>
                <td
                  v-for="(cột, vị_trí_cột) in [
                    thống_kê_phần_chục.tổng_năm_trước.giải_8,
                    thống_kê_phần_chục.tổng_năm_trước.giải_7,
                    thống_kê_phần_chục.tổng_năm_trước.đặc_biệt,
                    thống_kê_phần_chục.tổng_năm_trước.đặc_biệt_3,
                  ]"
                  :key="vị_trí_cột"
                  :style="{
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ cột.trúng }}/{{ cột.tổng }}
                  <div :style="{ color: màu_tiền(cột.lời_lỗ) }">{{ hiện_tiền(cột.lời_lỗ) }}</div>
                  <div
                    :style="{ fontWeight: 'normal', fontSize: '12px' }"
                    :title="`Vốn tích lũy cao nhất trước khi trúng (trúng thì về 0): ${cột.vốn_cao_nhất.toLocaleString('vi-VN')}k; đang tích lũy từ lần trúng gần nhất: ${cột.vốn_hiện_tại.toLocaleString('vi-VN')}k; số ngày trúng: ${cột.số_lượt_trúng}`"
                  >
                    cao nhất {{ cột.vốn_cao_nhất.toLocaleString('vi-VN') }}k · hiện tại
                    {{ cột.vốn_hiện_tại.toLocaleString('vi-VN') }}k
                  </div>
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_khớp.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_khớp.lời_lỗ) }}
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_lô.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_lô.lời_lỗ) }}
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_nghịch_đảo.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_nghịch_đảo.lời_lỗ) }}
                </td>
                <td
                  :style="{
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_chính_đài.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_chính_đài.lời_lỗ) }}
                </td>
                <td
                  :style="{
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(thống_kê_phần_chục.tiền_tổng_đài.lời_lỗ),
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ hiện_tiền(thống_kê_phần_chục.tiền_tổng_đài.lời_lỗ) }}
                </td>
                <td
                  v-for="(tổng, i) in thống_kê_phần_chục.tổng_đài_phụ"
                  :key="`tổng_đài_phụ_${i}`"
                  :style="{
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    whiteSpace: 'nowrap',
                    borderBottom: '1px solid currentColor',
                  }"
                >
                  {{ tổng.lô }} lô ·
                  <span :style="{ color: màu_tiền(tổng.lời_lỗ) }">{{ hiện_tiền(tổng.lời_lỗ) }}</span>
                  <div v-if="i === 1">
                    đảo: {{ thống_kê_phần_chục.tổng_đảo_đài_phụ_1.lô }} lô ·
                    <span :style="{ color: màu_tiền(thống_kê_phần_chục.tổng_đảo_đài_phụ_1.lời_lỗ) }">{{
                      hiện_tiền(thống_kê_phần_chục.tổng_đảo_đài_phụ_1.lời_lỗ)
                    }}</span>
                  </div>
                </td>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ngày in thống_kê_phần_chục.các_ngày" :key="ngày.ngày">
                <td :style="{ padding: '2px 14px 2px 0', whiteSpace: 'nowrap' }">
                  {{ ngày.ngày }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ tên_thứ(ngày.thời_điểm)
                  }}<template v-if="ngày.chưa_có">
                    ({{ ngày.thời_điểm === lấy_hôm_nay() ? 'hôm nay' : 'ngày mai' }}, chưa có kết
                    quả)</template
                  >
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <span v-for="mục in ngày.các_đài" :key="mục.đài" :style="{ marginRight: '10px' }">
                    {{ mục.đài }}
                    <span
                      :style="{
                        fontWeight: trong_phần_chục(mục.giải_8) ? 'bold' : 'normal',
                        color: trong_phần_chục(mục.giải_8) ? '#16a34a' : 'inherit',
                      }"
                      >{{ mục.giải_8 || '—' }}</span
                    >
                  </span>
                  ·
                  <b :style="{ color: màu_tiền(ngày.giải_8.lời_lỗ) }">{{
                    ngày.chưa_có ? '—' : hiện_tiền(ngày.giải_8.lời_lỗ)
                  }}</b>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <span v-for="mục in ngày.các_đài" :key="mục.đài" :style="{ marginRight: '10px' }">
                    {{ mục.đài }}
                    <span
                      :style="{
                        fontWeight: trong_phần_chục(mục.đặc_biệt) ? 'bold' : 'normal',
                        color: trong_phần_chục(mục.đặc_biệt) ? '#16a34a' : 'inherit',
                      }"
                      >{{ mục.đặc_biệt || '—' }}</span
                    >
                  </span>
                  ·
                  <b :style="{ color: màu_tiền(ngày.đặc_biệt.lời_lỗ) }">{{
                    ngày.chưa_có ? '—' : hiện_tiền(ngày.đặc_biệt.lời_lỗ)
                  }}</b>
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(ngày.giải_8.lời_lỗ + ngày.đặc_biệt.lời_lỗ),
                  }"
                >
                  {{ ngày.chưa_có ? '—' : hiện_tiền(ngày.giải_8.lời_lỗ + ngày.đặc_biệt.lời_lỗ) }}
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.chưa_có">—</template>
                  <template v-else>
                    <span
                      v-for="mục in ngày.phần_chục_kết_quả"
                      :key="mục.chục"
                      :style="{ marginRight: '8px', fontWeight: 'bold' }"
                    >
                      {{ mục.chục === 0 ? '00' : `${mục.chục}x`
                      }}<template v-if="mục.số_lần > 1">({{ mục.số_lần }})</template>
                    </span>
                  </template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  {{ ngày.ngày_năm_trước }} ({{ tên_thứ(đổi_ngày_thành_số(ngày.ngày_năm_trước)) }})
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', fontWeight: 'bold' }">
                  <template v-if="ngày.dự_đoán.chi_tiết.length === 0">—</template>
                  <template v-else>
                    <span
                      v-for="mục in ngày.dự_đoán.chi_tiết"
                      :key="mục.chục"
                      :style="{ marginRight: '8px', color: mục.trúng ? '#16a34a' : '#dc2626' }"
                    >
                      {{ mục.chục === 0 ? '00' : `${mục.chục}x`
                      }}<template v-if="mục.số_lần > 1">({{ mục.số_lần }})</template
                      ><small :style="{ fontWeight: 'normal' }">
                        [{{ mục.số_năm_trước.đầu.join(' ') }} · {{ mục.số_năm_trước.cuối.join(' ') }}]</small
                      >
                    </span>
                  </template>
                  <template v-if="!ngày.chưa_có && ngày.dự_đoán.phần_chục.length">
                    [<b :style="{ color: màu_tiền(ngày.dự_đoán.tiền_đầu.lời_lỗ) }">{{
                      hiện_tiền(ngày.dự_đoán.tiền_đầu.lời_lỗ)
                    }}</b>
                    ·
                    <b :style="{ color: màu_tiền(ngày.dự_đoán.tiền_cuối.lời_lỗ) }">{{
                      hiện_tiền(ngày.dự_đoán.tiền_cuối.lời_lỗ)
                    }}</b
                    >]
                  </template>
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 14px',
                    fontWeight: 'bold',
                    color: màu_tiền(ngày.dự_đoán.lời_lỗ),
                  }"
                >
                  {{
                    ngày.dự_đoán.phần_chục.length && !ngày.chưa_có
                      ? hiện_tiền(ngày.dự_đoán.lời_lỗ)
                      : '—'
                  }}
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.chưa_có">—</template>
                  <template v-else>
                    {{ ngày.dự_đoán.trúng_đầu }}/{{ ngày.dự_đoán.số_đài }} ·
                    {{ ngày.dự_đoán.trúng_cuối }}/{{ ngày.dự_đoán.số_đài }}
                  </template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.các_đài_năm_trước.length === 0">—</template>
                  <template v-else>
                    <span
                      v-for="mục in ngày.các_đài_năm_trước"
                      :key="mục.đài"
                      :style="{ marginRight: '10px' }"
                    >
                      {{ mục.đài }}
                      <span :style="kiểu_mục_trúng(ngày.mua_năm_trước.giải_8.mục_trúng, mục.đài, mục.giải_8)">{{
                        mục.giải_8 || '—'
                      }}</span>
                    </span>
                  </template>
                  <div
                    v-if="!ngày.chưa_có && ngày.các_đài_năm_trước.length > 0"
                    :style="{ fontSize: '12px', marginTop: '2px' }"
                    title="Lượt trúng / lượt mua của ngày này, và lời/lỗ (theo cách mua đang chọn)"
                  >
                    {{ ngày.mua_năm_trước.giải_8.trúng }}/{{ ngày.mua_năm_trước.giải_8.lượt }} ·
                    <b :style="{ color: màu_tiền(ngày.mua_năm_trước.giải_8.lời_lỗ) }">{{
                      hiện_tiền(ngày.mua_năm_trước.giải_8.lời_lỗ)
                    }}</b>
                  </div>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.các_đài_năm_trước.length === 0">—</template>
                  <template v-else>
                    <span
                      v-for="mục in ngày.các_đài_năm_trước"
                      :key="mục.đài"
                      :style="{ marginRight: '10px' }"
                    >
                      {{ mục.đài }}
                      <span :style="kiểu_mục_trúng(ngày.mua_năm_trước.giải_7.mục_trúng, mục.đài, mục.giải_7)">{{
                        mục.giải_7 || '—'
                      }}</span>
                    </span>
                  </template>
                  <div
                    v-if="!ngày.chưa_có && ngày.các_đài_năm_trước.length > 0"
                    :style="{ fontSize: '12px', marginTop: '2px' }"
                    title="Lượt trúng / lượt mua của ngày này, và lời/lỗ (theo cách mua đang chọn)"
                  >
                    {{ ngày.mua_năm_trước.giải_7.trúng }}/{{ ngày.mua_năm_trước.giải_7.lượt }} ·
                    <b :style="{ color: màu_tiền(ngày.mua_năm_trước.giải_7.lời_lỗ) }">{{
                      hiện_tiền(ngày.mua_năm_trước.giải_7.lời_lỗ)
                    }}</b>
                  </div>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.các_đài_năm_trước.length === 0">—</template>
                  <template v-else>
                    <span
                      v-for="mục in ngày.các_đài_năm_trước"
                      :key="mục.đài"
                      :style="{ marginRight: '10px' }"
                    >
                      {{ mục.đài }}
                      <span :style="kiểu_mục_trúng(ngày.mua_năm_trước.đặc_biệt.mục_trúng, mục.đài, mục.đặc_biệt)">{{
                        mục.đặc_biệt || '—'
                      }}</span>
                    </span>
                  </template>
                  <div
                    v-if="!ngày.chưa_có && ngày.các_đài_năm_trước.length > 0"
                    :style="{ fontSize: '12px', marginTop: '2px' }"
                    title="Lượt trúng / lượt mua của ngày này, và lời/lỗ (theo cách mua đang chọn)"
                  >
                    {{ ngày.mua_năm_trước.đặc_biệt.trúng }}/{{ ngày.mua_năm_trước.đặc_biệt.lượt }} ·
                    <b :style="{ color: màu_tiền(ngày.mua_năm_trước.đặc_biệt.lời_lỗ) }">{{
                      hiện_tiền(ngày.mua_năm_trước.đặc_biệt.lời_lỗ)
                    }}</b>
                  </div>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.các_đài_năm_trước.length === 0">—</template>
                  <template v-else>
                    <span
                      v-for="mục in ngày.các_đài_năm_trước"
                      :key="mục.đài"
                      :style="{ marginRight: '10px' }"
                    >
                      {{ mục.đài }}
                      <span :style="kiểu_mục_trúng(ngày.mua_năm_trước.đặc_biệt_3.mục_trúng, mục.đài, mục.đặc_biệt_3)">{{
                        mục.đặc_biệt_3 || '—'
                      }}</span>
                    </span>
                  </template>
                  <div
                    v-if="!ngày.chưa_có && ngày.các_đài_năm_trước.length > 0"
                    :style="{ fontSize: '12px', marginTop: '2px' }"
                    title="Lượt trúng / lượt mua của ngày này, và lời/lỗ (theo cách mua đang chọn)"
                  >
                    {{ ngày.mua_năm_trước.đặc_biệt_3.trúng }}/{{ ngày.mua_năm_trước.đặc_biệt_3.lượt }} ·
                    <b :style="{ color: màu_tiền(ngày.mua_năm_trước.đặc_biệt_3.lời_lỗ) }">{{
                      hiện_tiền(ngày.mua_năm_trước.đặc_biệt_3.lời_lỗ)
                    }}</b>
                  </div>
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.chưa_có || ngày.khớp_năm_trước.phần_trăm === null"
                    >—</template
                  >
                  <template v-else>
                    {{ chữ_phần_trăm_khớp(ngày.khớp_năm_trước) }} ·
                    <b :style="{ color: màu_tiền(ngày.khớp_năm_trước.lời_lỗ) }">{{
                      hiện_tiền(ngày.khớp_năm_trước.lời_lỗ)
                    }}</b>
                  </template>
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.chưa_có || ngày.khớp_năm_trước.phần_trăm === null"
                    >—</template
                  >
                  <template v-else>
                    {{ ngày.lô_năm_trước.lô }} lô
                    <template v-if="ngày.lô_năm_trước.trúng.length > 0">
                      (<template v-for="(mục, vị_trí) in ngày.lô_năm_trước.trúng" :key="mục.số"
                        ><template v-if="vị_trí > 0">, </template
                        ><span :style="{ color: '#16a34a', fontWeight: 'bold' }"
                          >{{ mục.số }}({{ mục.lô }})</span
                        ></template
                      >)
                    </template>
                    ·
                    <b :style="{ color: màu_tiền(ngày.lô_năm_trước.lời_lỗ) }">{{
                      hiện_tiền(ngày.lô_năm_trước.lời_lỗ)
                    }}</b>
                  </template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }">
                  <template v-if="ngày.chưa_có || ngày.nghịch_đảo.các_số.length === 0">—</template>
                  <template v-else>
                    <span
                      v-for="mục in ngày.nghịch_đảo.các_số"
                      :key="mục.số"
                      :style="{
                        marginRight: '6px',
                        fontWeight: mục.lô > 0 ? 'bold' : 'normal',
                        color: mục.lô > 0 ? '#16a34a' : 'inherit',
                      }"
                    >
                      {{ mục.số }}<template v-if="mục.lô > 0">({{ mục.lô }})</template>
                    </span>
                    · {{ ngày.nghịch_đảo.lô }} lô ·
                    <b :style="{ color: màu_tiền(ngày.nghịch_đảo.lời_lỗ) }">{{
                      hiện_tiền(ngày.nghịch_đảo.lời_lỗ)
                    }}</b>
                  </template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  <template v-if="ngày.chính_đài.các_đài.length === 0">—</template>
                  <template v-else>
                    <div v-for="mục in ngày.chính_đài.các_đài" :key="mục.đài">
                      {{ mục.đài }}
                      <span
                        v-for="mục_số in mục.các_số"
                        :key="mục_số.số"
                        :style="{
                          marginRight: '6px',
                          fontWeight: 'bold',
                          color: ngày.chưa_có ? 'inherit' : màu_có(mục_số.lô > 0),
                        }"
                      >
                        {{ mục_số.số }}<template v-if="mục_số.lô > 1">({{ mục_số.lô }})</template>
                      </span>
                      <small>(kỳ {{ mục.ngày_lấy }})</small>
                    </div>
                    <template v-if="!ngày.chưa_có">
                      {{ ngày.chính_đài.lô }} lô ·
                      <b :style="{ color: màu_tiền(ngày.chính_đài.lời_lỗ) }">{{
                        hiện_tiền(ngày.chính_đài.lời_lỗ)
                      }}</b>
                    </template>
                  </template>
                </td>
                <td :style="{ padding: '2px 14px', whiteSpace: 'nowrap', verticalAlign: 'top' }">
                  <template v-if="ngày.tổng_đài.các_đài.length === 0">—</template>
                  <template v-else>
                    <div v-for="mục in ngày.tổng_đài.các_đài" :key="mục.đài">
                      {{ mục.đài }}
                      <span
                        v-for="mục_số in mục.các_số"
                        :key="mục_số.số"
                        :style="{
                          marginRight: '6px',
                          fontWeight: 'bold',
                          color: ngày.chưa_có ? 'inherit' : màu_có(mục_số.lô > 0),
                        }"
                      >
                        {{ mục_số.số }}<template v-if="mục_số.lô > 1">({{ mục_số.lô }})</template>
                      </span>
                      <small>(kỳ {{ mục.ngày_lấy }})</small>
                    </div>
                    <template v-if="!ngày.chưa_có">
                      {{ ngày.tổng_đài.lô }} lô ·
                      <b :style="{ color: màu_tiền(ngày.tổng_đài.lời_lỗ) }">{{
                        hiện_tiền(ngày.tổng_đài.lời_lỗ)
                      }}</b>
                    </template>
                  </template>
                </td>
                <td
                  v-for="(mục, i) in ngày.đài_phụ"
                  :key="`đài_phụ_${i}`"
                  :style="{ padding: '2px 14px', whiteSpace: 'nowrap' }"
                >
                  <template v-if="!mục">—</template>
                  <template v-else>
                    {{ mục.đài }}
                    <span
                      :style="mục.lô > 0 ? { fontWeight: 'bold', color: '#16a34a' } : {}"
                      >{{ mục.số }}</span
                    >
                    <template v-if="!ngày.chưa_có">
                      · {{ mục.lô }} lô ·
                      <b :style="{ color: màu_tiền(mục.lời_lỗ) }">{{ hiện_tiền(mục.lời_lỗ) }}</b>
                    </template>
                    <div v-if="mục.đảo">
                      đảo
                      <span :style="mục.đảo.lô > 0 ? { fontWeight: 'bold', color: '#16a34a' } : {}">{{
                        mục.đảo.số
                      }}</span>
                      <template v-if="!ngày.chưa_có">
                        · {{ mục.đảo.lô }} lô ·
                        <b :style="{ color: màu_tiền(mục.đảo.lời_lỗ) }">{{
                          hiện_tiền(mục.đảo.lời_lỗ)
                        }}</b>
                      </template>
                    </div>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'lộn_và_cặp'">
        <div :style="{ marginTop: '6px' }">
          thứ
          <select v-model="thứ_lọc_lộn_cặp">
            <option value="">tất cả</option>
            <option v-for="mục in THỨ_THEO_TUẦN" :key="mục.thứ" :value="mục.thứ">
              {{ mục.nhãn }}
            </option>
          </select>
          — {{ các_dòng_lộn_cặp_theo_thứ.length }} ngày
        </div>
        <div :style="{ overflowX: 'auto', marginTop: '8px' }">
          <table
            :style="{
              borderCollapse: 'collapse',
              fontFamily: 'monospace',
              fontSize: '14px',
              whiteSpace: 'nowrap',
            }"
          >
            <thead>
              <tr>
                <th
                  v-for="tên in [
                    'Ngày',
                    'Thứ',
                    'Số lộn trong ngày',
                    'Lô số lộn',
                    'Số cặp trong ngày',
                    'Lô số cặp',
                    'Mua số lộn hôm trước (ra)',
                    'Lời/lỗ (lộn)',
                    'Mua số cặp hôm trước (ra)',
                    'Lời/lỗ (cặp)',
                    'Lời/lỗ tổng',
                    'Mua 10 số cặp (ra)',
                    'Lời/lỗ (10 số cặp)',
                    'Ngày năm trước',
                    'Số lộn năm trước (ra)',
                    'Lời/lỗ (lộn năm trước)',
                    'Số cặp năm trước (ra)',
                    'Lời/lỗ (cặp năm trước)',
                  ]"
                  :key="tên"
                  :style="{ textAlign: 'left', padding: '2px 12px' }"
                >
                  {{ tên }}
                </th>
              </tr>
              <tr>
                <th :style="{ textAlign: 'left', padding: '2px 12px' }">Tổng</th>
                <th></th>
                <th></th>
                <th :style="{ textAlign: 'right', padding: '2px 12px' }">
                  {{ tổng_lộn_cặp.lô_lộn }}
                </th>
                <th></th>
                <th :style="{ textAlign: 'right', padding: '2px 12px' }">
                  {{ tổng_lộn_cặp.lô_cặp }}
                </th>
                <th></th>
                <th
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    color: màu_tiền(tổng_lộn_cặp.lộn),
                  }"
                >
                  {{ hiện_tiền(tổng_lộn_cặp.lộn) }}
                </th>
                <th></th>
                <th
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    color: màu_tiền(tổng_lộn_cặp.cặp),
                  }"
                >
                  {{ hiện_tiền(tổng_lộn_cặp.cặp) }}
                </th>
                <th
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    color: màu_tiền(tổng_lộn_cặp.tất_cả),
                  }"
                >
                  {{ hiện_tiền(tổng_lộn_cặp.tất_cả) }}
                </th>
                <th></th>
                <th
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    color: màu_tiền(tổng_lộn_cặp.mười_cặp),
                  }"
                >
                  {{ hiện_tiền(tổng_lộn_cặp.mười_cặp) }}
                </th>
                <th></th>
                <th></th>
                <th
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    color: màu_tiền(tổng_lộn_cặp.lộn_năm_trước),
                  }"
                >
                  {{ hiện_tiền(tổng_lộn_cặp.lộn_năm_trước) }}
                </th>
                <th></th>
                <th
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    color: màu_tiền(tổng_lộn_cặp.cặp_năm_trước),
                  }"
                >
                  {{ hiện_tiền(tổng_lộn_cặp.cặp_năm_trước) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dòng in các_dòng_lộn_cặp_theo_thứ" :key="dòng.ngày">
                <td :style="{ padding: '2px 12px' }">
                  {{ dòng.ngày
                  }}<template v-if="dòng.nhãn_xem_trước"> ({{ dòng.nhãn_xem_trước }})</template>
                </td>
                <td :style="{ padding: '2px 12px' }">{{ tên_thứ(dòng.thời_điểm) }}</td>
                <td :style="{ padding: '2px 12px' }">
                  <template v-if="dòng.nhãn_xem_trước">—</template>
                  <template v-else>
                    <b>{{ dòng.các_lộn.length }}</b> cặp{{ dòng.các_lộn.length ? ': ' : ''
                    }}{{ dòng.các_lộn.join(', ') }}
                  </template>
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 12px', fontWeight: 'bold' }">
                  {{ dòng.nhãn_xem_trước ? '—' : dòng.lô_lộn }}
                </td>
                <td :style="{ padding: '2px 12px' }">
                  <template v-if="dòng.nhãn_xem_trước">—</template>
                  <template v-else>
                    <b>{{ dòng.các_cặp.length }}</b> số{{ dòng.các_cặp.length ? ': ' : ''
                    }}{{ dòng.các_cặp.join(', ') }}
                  </template>
                </td>
                <td :style="{ textAlign: 'right', padding: '2px 12px', fontWeight: 'bold' }">
                  {{ dòng.nhãn_xem_trước ? '—' : dòng.lô_cặp }}
                </td>
                <template
                  v-for="(mua, i) in [dòng.mua_lộn, dòng.mua_cặp]"
                  :key="i"
                >
                  <td :style="{ padding: '2px 12px' }">
                    <span
                      v-for="số in mua.số_mua"
                      :key="số"
                      :style="{
                        marginRight: '6px',
                        color: mua.trúng.some((mục) => mục.số === số) ? '#16a34a' : 'inherit',
                        fontWeight: mua.trúng.some((mục) => mục.số === số) ? 'bold' : 'normal',
                      }"
                      >{{ số
                      }}<template v-for="mục in mua.trúng" :key="mục.số"
                        ><template v-if="mục.số === số && mục.lô > 1"
                          >({{ mục.lô }})</template
                        ></template
                      ></span
                    >
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 12px',
                      color: màu_tiền(mua.lời_lỗ ?? 0),
                    }"
                  >
                    {{ mua.lời_lỗ === null ? '—' : hiện_tiền(mua.lời_lỗ) }}
                  </td>
                </template>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    fontWeight: 'bold',
                    color: màu_tiền(dòng.lời_lỗ ?? 0),
                  }"
                >
                  {{ dòng.lời_lỗ === null ? '—' : hiện_tiền(dòng.lời_lỗ) }}
                </td>
                <td :style="{ padding: '2px 12px' }">
                  <span
                    v-for="số in dòng.mua_10_cặp.số_mua"
                    :key="số"
                    :style="{
                      marginRight: '6px',
                      color: dòng.mua_10_cặp.trúng.some((mục) => mục.số === số)
                        ? '#16a34a'
                        : 'inherit',
                      fontWeight: dòng.mua_10_cặp.trúng.some((mục) => mục.số === số)
                        ? 'bold'
                        : 'normal',
                    }"
                    >{{ số
                    }}<template v-for="mục in dòng.mua_10_cặp.trúng" :key="mục.số"
                      ><template v-if="mục.số === số">({{ mục.lô }})</template></template
                    ></span
                  >
                </td>
                <td
                  :style="{
                    textAlign: 'right',
                    padding: '2px 12px',
                    fontWeight: 'bold',
                    color: màu_tiền(dòng.mua_10_cặp.lời_lỗ ?? 0),
                  }"
                >
                  {{
                    dòng.mua_10_cặp.lời_lỗ === null ? '—' : hiện_tiền(dòng.mua_10_cặp.lời_lỗ)
                  }}
                </td>
                <td :style="{ padding: '2px 12px' }">
                  {{ dòng.ngày_năm_trước }} ({{
                    tên_thứ(đổi_ngày_thành_số(dòng.ngày_năm_trước))
                  }})
                </td>
                <template
                  v-for="(mua, i) in [dòng.mua_lộn_năm_trước, dòng.mua_cặp_năm_trước]"
                  :key="`năm_trước_${i}`"
                >
                  <td :style="{ padding: '2px 12px' }">
                    <span
                      v-for="số in mua.số_mua"
                      :key="số"
                      :style="{
                        marginRight: '6px',
                        color: mua.trúng.some((mục) => mục.số === số) ? '#16a34a' : 'inherit',
                        fontWeight: mua.trúng.some((mục) => mục.số === số) ? 'bold' : 'normal',
                      }"
                      >{{ số
                      }}<template v-for="mục in mua.trúng" :key="mục.số"
                        ><template v-if="mục.số === số">({{ mục.lô }})</template></template
                      ></span
                    >
                  </td>
                  <td
                    :style="{
                      textAlign: 'right',
                      padding: '2px 12px',
                      color: màu_tiền(mua.lời_lỗ ?? 0),
                    }"
                  >
                    {{ mua.lời_lỗ === null ? '—' : hiện_tiền(mua.lời_lỗ) }}
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="lựa_chọn === 'ngày_hôm_sau'">
        <div :style="{ marginTop: '6px' }">
          chỉ xét lần ra
          <select v-model="lọc_số_lô">
            <option value="">tất cả</option>
            <option value="1">đúng 1 lô</option>
            <option value="2">đúng 2 lô</option>
            <option value="3">đúng 3 lô</option>
            <option value="4+">từ 4 lô</option>
          </select>
          trong ngày trước đó (cộng các đài); lời/lỗ = mua số đó ở mọi đài của ngày kế, {{ chữ_k(bảng_giá.lô) }} mỗi đài,
          trúng {{ chữ_k(bảng_giá.thưởng_2_số) }} mỗi lô (thứ 7 có 4 đài, các ngày khác 3 đài); hiển thị
          <select v-model="hiển_thị_số_hôm_sau">
            <option value="tất_cả">tất cả các số</option>
            <option value="mới_ra">chỉ các số mới ra</option>
          </select>
          <template v-if="hiển_thị_số_hôm_sau === 'mới_ra'">
            (ngày {{ số_mới_ra.ngày }}: {{ kết_quả_hôm_sau_hiển_thị.length }} số)
          </template>
        </div>
        <div :style="{ marginTop: '8px', fontFamily: 'monospace', fontSize: '15px' }">
          <details
            v-for="mục in kết_quả_hôm_sau_hiển_thị"
            :key="mục.số"
            :style="{ marginBottom: '4px' }"
          >
            <summary :style="{ cursor: 'pointer' }">
              <b>{{ mục.số }}</b>
              — {{ mục.số_lần_có_kết_quả }} lần, hôm sau ra nữa {{ mục.số_lần_ra_lại }}
              <template v-if="mục.số_lần_có_kết_quả">
                ({{ ((mục.số_lần_ra_lại / mục.số_lần_có_kết_quả) * 100).toFixed(1) }}%)
              </template>
              , lô hôm sau {{ mục.lô_ngày_kế }} — lời/lỗ:
              <b :style="{ color: màu_tiền(mục.lời_lỗ) }">{{ hiện_tiền(mục.lời_lỗ) }}</b>
            </summary>
            <div v-for="lần in mục.các_lần" :key="lần.ngày" :style="{ paddingLeft: '24px' }">
              {{ lần.ngày }} ra {{ lần.lô }} lô → {{ lần.ngày_kế }}:
              <span :style="{ color: màu_có(lần.có) }">{{ chữ_có(lần.có, lần.lô_kế) }}</span>
              —
              <b :style="{ color: lần.lời_lỗ === null ? 'inherit' : màu_tiền(lần.lời_lỗ) }">{{
                lần.lời_lỗ === null ? '—' : hiện_tiền(lần.lời_lỗ)
              }}</b>
              ({{ lần.số_đài_kế }} đài)
            </div>
          </details>
        </div>
      </template>

      <template v-else>
        <div :style="{ marginTop: '6px' }">{{ các_hàng.length }} dòng</div>
        <table
          :style="{
            marginTop: '8px',
            borderCollapse: 'collapse',
            fontFamily: 'monospace',
            fontSize: '14px',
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
