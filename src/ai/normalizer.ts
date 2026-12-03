import {
  DS_BAC_TN,
  DS_BAC_TN_NGHE,
  DS_DAN_TOC,
  DS_HOAN_CANH_DB,
  DS_TON_GIAO,
} from './constants';
import {
  ColumnMappingEntry,
  ExtractedFormJson,
  ExtractedStudyItem,
  NormalizedRowFields,
  SchoolItem,
  SchoolMatchSuggestion,
} from './types';

export function removeVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/Ð/g, 'D');
}

export function normalizeCompareText(input: string): string {
  return removeVietnameseDiacritics(String(input || ''))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Viết hoa đầu mỗi từ (Title Case chuẩn tiếng Việt).
 */
export function toVietnameseTitleCase(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      if (!word) return '';
      const chars = Array.from(word);
      return chars[0].toLocaleUpperCase('vi-VN') + chars.slice(1).join('').toLocaleLowerCase('vi-VN');
    })
    .join(' ');
}

/**
 * Tách Họ đệm / Tên theo đúng quy tắc sheet HuongDan (Mục 7):
 * - Viết hoa đầu mỗi từ.
 * - Nếu họ tên bắt đầu bằng 1 chữ cái rồi đến khoảng trắng (ví dụ "A Văn An" hoặc "H Niê")
 *   thì chữ cái đầu là Họ đệm, toàn bộ phần sau là Tên.
 * - Trường hợp thông thường: từ cuối là Tên, phần trước là Họ đệm.
 */
export function splitVietnameseName(rawName: string): { hoDem: string; ten: string } {
  const titled = toVietnameseTitleCase(rawName);
  if (!titled) return { hoDem: '', ten: '' };

  const parts = titled.split(' ').filter(Boolean);
  if (parts.length === 1) {
    return { hoDem: '', ten: parts[0] };
  }

  // Quy tắc đặc biệt từ HuongDan: 1 chữ cái đầu + khoảng trắng -> chữ cái đó là họ, phần sau là tên
  if (Array.from(parts[0]).length === 1) {
    return {
      hoDem: parts[0],
      ten: parts.slice(1).join(' '),
    };
  }

  return {
    hoDem: parts.slice(0, -1).join(' '),
    ten: parts[parts.length - 1],
  };
}

export interface ParsedDob {
  ngay: string; // "01".."31" hoặc ""
  thang: string; // "01".."12" hoặc ""
  namSinh: string; // "yyyy" hoặc chuỗi gốc nếu sai
  defaultedDay: boolean;
  defaultedMonth: boolean;
  validFormat: boolean;
}

/**
 * Parse ngày/tháng/năm sinh (Mục 7):
 * Chấp nhận: d/m/yyyy, d-m-yyyy, d.m.yyyy, m.yyyy, m/yyyy, m-yyyy, yyyy.
 * Thiếu ngày/tháng thì mặc định "01" và gắn cờ cảnh báo. Năm phải đủ 4 chữ số.
 */
export function parseVietnameseDob(raw: string): ParsedDob {
  const cleaned = String(raw || '').trim();
  if (!cleaned) {
    return {
      ngay: '',
      thang: '',
      namSinh: '',
      defaultedDay: false,
      defaultedMonth: false,
      validFormat: false,
    };
  }

  // Trường hợp chỉ có năm 4 chữ số: "2000"
  const yearOnly = cleaned.match(/^(\d{4})$/);
  if (yearOnly) {
    return {
      ngay: '01',
      thang: '01',
      namSinh: yearOnly[1],
      defaultedDay: true,
      defaultedMonth: true,
      validFormat: true,
    };
  }

  // Trường hợp tháng + năm: "5.2000", "05/2000", "5-2000"
  const monthYear = cleaned.match(/^(\d{1,2})\s*[/.\-]\s*(\d{4})$/);
  if (monthYear) {
    return {
      ngay: '01',
      thang: monthYear[1].padStart(2, '0'),
      namSinh: monthYear[2],
      defaultedDay: true,
      defaultedMonth: false,
      validFormat: true,
    };
  }

  // Trường hợp đầy đủ ngày + tháng + năm: "1/11/1978", "5-9-2006", "5.9.2006"
  const full = cleaned.match(/^(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})$/);
  if (full) {
    return {
      ngay: full[1].padStart(2, '0'),
      thang: full[2].padStart(2, '0'),
      namSinh: full[3],
      defaultedDay: false,
      defaultedMonth: false,
      validFormat: true,
    };
  }

  // Định dạng không hợp lệ (ví dụ năm không đủ 4 chữ số)
  return {
    ngay: '',
    thang: '',
    namSinh: cleaned,
    defaultedDay: false,
    defaultedMonth: false,
    validFormat: false,
  };
}

/**
 * Chuẩn hóa năm học dạng "yyyy-yyyy" (Mục 7):
 * - "2026 - 2027" hoặc "2026/2027" -> "2026-2027"
 * - "1996" (1 năm ghi trên phiếu tốt nghiệp/bỏ học) -> "1995-1996"
 * - Dòng rỗng / mẫu in "20 - 20" -> ""
 */
export function normalizeSchoolYear(raw: string): string {
  const cleaned = String(raw || '').replace(/\.0$/, '').trim();
  if (!cleaned) return '';
  if (/^20\s*[-/]\s*20$/.test(cleaned)) return '';

  const range = cleaned.match(/^(\d{4})\s*[-/]\s*(\d{4})$/);
  if (range) {
    return `${range[1]}-${range[2]}`;
  }

  const singleYear = cleaned.match(/^(\d{4})$/);
  if (singleYear) {
    const endYear = Number(singleYear[1]);
    return `${endYear - 1}-${endYear}`;
  }

  return cleaned;
}

export function extractEndYearOfSchoolYear(schoolYear: string): number | null {
  const m = String(schoolYear || '').trim().match(/^(\d{4})-(\d{4})$/);
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (end !== start + 1) return null;
  return end;
}

/**
 * Chuẩn hóa tên trường để so khớp gần đúng: bỏ dấu, bỏ từ "trường", viết thường.
 */
export function normalizeSchoolNameForMatch(name: string): string {
  return removeVietnameseDiacritics(String(name || ''))
    .toLowerCase()
    .replace(/\btruong\b/g, ' ')
    .replace(/\b(tieu hoc|th|thcs|thpt|mam non|mn|mau giao|mg|trung hoc co so|trung hoc pho thong)\b/g, (m) => {
      if (m === 'tieu hoc') return 'th';
      if (m === 'trung hoc co so') return 'thcs';
      if (m === 'trung hoc pho thong') return 'thpt';
      if (m === 'mam non' || m === 'mau giao' || m === 'mg') return 'mn';
      return m;
    })
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Tra cứu gần đúng danh mục AI_Truong, trả về tối đa 3 gợi ý (Mục 7).
 */
export function matchSchoolFuzzy(
  rawSchoolName: string,
  schools: SchoolItem[],
  maxResults = 3
): SchoolMatchSuggestion[] {
  const query = normalizeSchoolNameForMatch(rawSchoolName);
  if (!query || schools.length === 0) return [];

  const queryCore = query.replace(/^(mn|th|thcs|thpt)\s+/, '').trim() || query;
  const queryTokens = new Set(queryCore.split(' ').filter(Boolean));

  const scored: SchoolMatchSuggestion[] = schools.map((school) => {
    const candidateFull = normalizeSchoolNameForMatch(school.tenTruong);
    const candidateCore = candidateFull.replace(/^(mn|th|thcs|thpt)\s+/, '').trim() || candidateFull;

    if (candidateFull === query || candidateCore === queryCore) {
      return { school, score: 1 };
    }

    if (
      (candidateCore.includes(queryCore) && queryCore.length >= 4) ||
      (queryCore.includes(candidateCore) && candidateCore.length >= 4)
    ) {
      const ratio =
        Math.min(candidateCore.length, queryCore.length) /
        Math.max(candidateCore.length, queryCore.length);
      return { school, score: Math.min(0.96, 0.78 + ratio * 0.18) };
    }

    const candTokens = new Set(candidateCore.split(' ').filter(Boolean));
    let intersect = 0;
    for (const t of queryTokens) {
      if (candTokens.has(t)) intersect++;
    }
    const union = new Set([...queryTokens, ...candTokens]).size || 1;
    const jaccard = intersect / union;

    const maxLen = Math.max(queryCore.length, candidateCore.length) || 1;
    const levSim = 1 - levenshteinDistance(queryCore, candidateCore) / maxLen;

    const score = Math.max(0, Math.min(1, jaccard * 0.6 + levSim * 0.4));
    return { school, score };
  });

  return scored
    .filter((item) => item.score >= 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults);
}

/**
 * Tìm giá trị chuẩn trong danh mục sheet `DuLieu` (không phân biệt hoa/thường và dấu nhẹ).
 */
function matchFromCatalog(raw: string, catalog: string[], defaultValue = ''): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return defaultValue;
  const exact = catalog.find((c) => c === trimmed);
  if (exact) return exact;
  const norm = normalizeCompareText(trimmed);
  const matched = catalog.find((c) => normalizeCompareText(c) === norm);
  return matched || trimmed;
}

/**
 * Chuẩn hóa lớp / khối đang học từ dòng học mới nhất trong `hoc`.
 */
function pickLatestStudyItem(hoc: ExtractedStudyItem[] | undefined): ExtractedStudyItem | null {
  if (!Array.isArray(hoc) || hoc.length === 0) return null;
  const nonEmpty = hoc.filter((h) => {
    const nam = normalizeSchoolYear(h?.nam || '');
    const lop = String(h?.lop || '').trim();
    const truong = String(h?.truong || '').trim();
    return Boolean(nam || lop || truong);
  });
  if (nonEmpty.length === 0) return null;

  return [...nonEmpty].sort((a, b) => {
    const ya = extractEndYearOfSchoolYear(normalizeSchoolYear(a.nam)) ?? 0;
    const yb = extractEndYearOfSchoolYear(normalizeSchoolYear(b.nam)) ?? 0;
    return yb - ya;
  })[0];
}

/**
 * Suy ra Khối học từ tên lớp (ví dụ "1A" -> khối "1", "10A2" -> khối "10", "Lá 1" -> "Lá")
 */
export function extractKhoiFromLop(lopRaw: string): string {
  const cleaned = String(lopRaw || '').replace(/\.0$/, '').trim();
  if (!cleaned) return '';

  const numMatch = cleaned.match(/^(\d{1,2})(?:\b|[A-Za-zÀ-ỹ])/);
  if (numMatch) {
    const num = Number(numMatch[1]);
    if (num >= 1 && num <= 12) return String(num);
  }

  const lower = normalizeCompareText(cleaned);
  if (lower.includes('la') || lower.includes('5-6')) return '5-6 tuổi';
  if (lower.includes('choi') || lower.includes('4-5')) return '4-5 tuổi';
  if (lower.includes('mam') || lower.includes('3-4')) return '3-4 tuổi';
  if (lower.includes('nha tre') || lower.includes('25-36')) return '25-36 tháng';

  const svMatch = cleaned.toUpperCase().match(/^(SV[1-7]|TDN(?:3\.5|[1-4])|THCN(?:3\.5|[1-4]))$/);
  if (svMatch) return svMatch[1];

  return cleaned;
}

export function normalizeCuTru(raw: string | null | undefined): string {
  const norm = normalizeCompareText(String(raw || ''));
  if (norm === 'thuong_tru' || norm === 'thuong tru') return 'Thường trú';
  if (norm === 'tam_tru' || norm === 'tam tru') return 'Tạm trú';
  return '';
}

export function normalizeKpId(rawKp: string, fallbackKpId = ''): string {
  const m = String(rawKp || '').match(/\d+/);
  if (m) {
    const n = Number(m[0]);
    if (n >= 1 && n <= 51) return `KP${String(n).padStart(2, '0')}`;
  }
  return fallbackKpId;
}

export function createEmptyNormalizedRow(): NormalizedRowFields {
  return {
    thong_bao_loi: '',
    tt: '',
    ho_dem: '',
    ten: '',
    ngay: '',
    thang: '',
    nam_sinh: '',
    nu: '',
    dan_toc: 'Kinh',
    ton_giao: '',
    dien_uu_tien: '',
    chu_ho_ho_dem: '',
    chu_ho_ten: '',
    dia_chi: '',
    so_phieu: '',
    dien_cu_tru: '',
    tinh_trang_cu_tru: '',
    khoi_hoc: '',
    lop_hoc: '',
    khong_su_dung_1: '',
    khong_su_dung_2: '',
    ma_truong: '',
    bac_tn: '',
    bo_tuc: '',
    nam_tn: '',
    bac_tn_nghe: '',
    so_bang_tn: '',
    nam_tn_nghe: '',
    hoc_xong_lop: '',
    hoc_xong_nam: '',
    bo_hoc_lop: '',
    bo_hoc_nam: '',
    hoc_xmc: '',
    cn_bc: '',
    tai_mu: '',
    kt_van_dong: '',
    kt_nghe_noi: '',
    kt_nhin: '',
    kt_than_kinh: '',
    kt_tri_tue: '',
    kt_hoc_tap: '',
    kt_tu_ky: '',
    kt_khac: '',
    co_chung_nhan_kt: '',
    kha_nang_hoc_tap: '',
    hoan_canh_db: '',
    chi_tiet_hcdb: '',
    qh_chu_ho: '',
    ho_ten_cha_me: '',
    dien_thoai: '',
    ghi_chu: '',
    _rawSchoolName: '',
    _kpId: '',
    _uncertainFields: [],
    _editedFields: [],
  };
}

/**
 * Chuyển đổi tên khóa trong `uncertain` của JSON Gemini sang danh sách khóa 51 cột
 */
function mapUncertainToRowFields(uncertainList: string[] | undefined): string[] {
  if (!Array.isArray(uncertainList)) return [];
  const mapped = new Set<string>();
  for (const rawKey of uncertainList) {
    const k = String(rawKey || '').trim().toLowerCase();
    if (!k) continue;
    if (k.includes('ho_ten')) {
      mapped.add('ho_dem');
      mapped.add('ten');
    } else if (k.includes('ngay_sinh')) {
      mapped.add('ngay');
      mapped.add('thang');
      mapped.add('nam_sinh');
    } else if (k === 'nu') mapped.add('nu');
    else if (k === 'dt') mapped.add('dan_toc');
    else if (k === 'tg') mapped.add('ton_giao');
    else if (k === 'qh') mapped.add('qh_chu_ho');
    else if (k === 'cha_me') mapped.add('ho_ten_cha_me');
    else if (k.includes('truong')) mapped.add('ma_truong');
    else if (k.includes('hoc') && k.includes('lop')) {
      mapped.add('khoi_hoc');
      mapped.add('lop_hoc');
    } else if (k === 'tn.cap') mapped.add('bac_tn');
    else if (k === 'tn.bo_tuc') mapped.add('bo_tuc');
    else if (k === 'tn.nam') mapped.add('nam_tn');
    else if (k === 'tn_nghe.bac') mapped.add('bac_tn_nghe');
    else if (k === 'tn_nghe.nam') mapped.add('nam_tn_nghe');
    else if (k === 'xong.lop') mapped.add('hoc_xong_lop');
    else if (k === 'xong.nam') mapped.add('hoc_xong_nam');
    else if (k === 'bo.lop') mapped.add('bo_hoc_lop');
    else if (k === 'bo.nam') mapped.add('bo_hoc_nam');
    else if (k.includes('hoc_xmc')) mapped.add('hoc_xmc');
    else if (k.includes('cn_bc')) mapped.add('cn_bc');
    else if (k.includes('tai_mu')) mapped.add('tai_mu');
    else if (k === 'kt') mapped.add('kt_khac');
    else if (k === 'chuyen') mapped.add('hoan_canh_db');
    else if (k === 'ghi_chu') mapped.add('ghi_chu');
    else if (k === 'so_phieu') mapped.add('so_phieu');
    else if (k === 'chu_ho') {
      mapped.add('chu_ho_ho_dem');
      mapped.add('chu_ho_ten');
    } else if (k === 'dia_chi') mapped.add('dia_chi');
    else if (k === 'cu_tru') mapped.add('dien_cu_tru');
    else if (k === 'sdt') mapped.add('dien_thoai');
  }
  return Array.from(mapped);
}

/**
 * Chuẩn hóa JSON trích xuất từ Gemini sang danh sách dòng nhân khẩu 51 cột (Mục 7).
 */
export function mapExtractedJsonToRows(
  extracted: ExtractedFormJson,
  options: {
    fallbackKpId?: string;
    schools?: SchoolItem[];
  } = {}
): NormalizedRowFields[] {
  const dau = extracted?.dau_phieu || {
    phuong: '',
    kp: '',
    to: '',
    dia_chi: '',
    chu_ho: '',
    so_phieu: '',
    cu_tru: null,
    sdt: '',
  };
  const nguoiList = Array.isArray(extracted?.nguoi) ? extracted.nguoi : [];
  const schools = options.schools || [];

  const chuHoSplit = splitVietnameseName(dau.chu_ho || '');
  const diaChiBase = String(dau.dia_chi || '').trim();
  const toStr = String(dau.to || '').trim();
  const diaChi =
    toStr && !normalizeCompareText(diaChiBase).includes('to ')
      ? `${diaChiBase}${diaChiBase ? ', ' : ''}Tổ ${toStr}`
      : diaChiBase;
  const soPhieu = String(dau.so_phieu || '').trim();
  const dienCuTru = normalizeCuTru(dau.cu_tru);
  const sdt = String(dau.sdt || '').replace(/\s+/g, '').trim();
  const kpId = normalizeKpId(dau.kp || '', options.fallbackKpId || '');

  const rows: NormalizedRowFields[] = [];

  for (let i = 0; i < nguoiList.length; i++) {
    const p = nguoiList[i];
    if (!p || !String(p.ho_ten || '').trim()) continue; // Bỏ qua khối không có họ tên

    const row = createEmptyNormalizedRow();
    row.tt = String(p.tt || rows.length + 1);
    const nameSplit = splitVietnameseName(p.ho_ten);
    row.ho_dem = nameSplit.hoDem;
    row.ten = nameSplit.ten;

    const dob = parseVietnameseDob(p.ngay_sinh);
    row.ngay = dob.ngay;
    row.thang = dob.thang;
    row.nam_sinh = dob.namSinh;

    row.nu = p.nu ? 'x' : '';
    row.dan_toc = matchFromCatalog(p.dt, DS_DAN_TOC, 'Kinh');
    row.ton_giao = matchFromCatalog(p.tg, DS_TON_GIAO, '');

    row.chu_ho_ho_dem = chuHoSplit.hoDem;
    row.chu_ho_ten = chuHoSplit.ten;
    row.dia_chi = diaChi;
    row.so_phieu = soPhieu;
    row.dien_cu_tru = dienCuTru;
    row.tinh_trang_cu_tru = ''; // Thường trú có mặt để trống

    // Học xong / Bỏ học
    const xongLop = String(p.xong?.lop || '').replace(/\.0$/, '').trim();
    const xongNam = normalizeSchoolYear(p.xong?.nam || '');
    const boLop = String(p.bo?.lop || '').replace(/\.0$/, '').trim();
    const boNam = normalizeSchoolYear(p.bo?.nam || '');

    row.hoc_xong_lop = xongLop;
    row.hoc_xong_nam = xongNam;
    row.bo_hoc_lop = boLop;
    row.bo_hoc_nam = boNam;

    // Đang học (chỉ điền Khối học nếu KHÔNG có Học xong / Bỏ học theo Mục 7)
    const latestStudy = pickLatestStudyItem(p.hoc);
    if (latestStudy && !xongLop && !boLop) {
      row.lop_hoc = String(latestStudy.lop || '').replace(/\.0$/, '').trim();
      row.khoi_hoc = extractKhoiFromLop(row.lop_hoc);
      row._rawSchoolName = String(latestStudy.truong || '').trim();
      if (row._rawSchoolName && schools.length > 0) {
        const matches = matchSchoolFuzzy(row._rawSchoolName, schools, 1);
        // Chỉ tự điền khi độ khớp rất cao (>= 0.88); nếu thấp thì để trống cho admin chọn
        if (matches.length > 0 && matches[0].score >= 0.88) {
          row.ma_truong = matches[0].school.maTruong;
        }
      }
    } else if (latestStudy) {
      row._rawSchoolName = String(latestStudy.truong || '').trim();
    }

    // Tốt nghiệp & TN nghề
    row.bac_tn = matchFromCatalog(p.tn?.cap || '', DS_BAC_TN, '');
    row.bo_tuc = p.tn?.bo_tuc ? 'x' : '';
    row.nam_tn = normalizeSchoolYear(p.tn?.nam || '');
    row.bac_tn_nghe = matchFromCatalog(p.tn_nghe?.bac || '', DS_BAC_TN_NGHE, '');
    row.nam_tn_nghe = normalizeSchoolYear(p.tn_nghe?.nam || '');

    // Mù chữ (3 ô chỉ nhập 'x')
    row.hoc_xmc = p.mu?.hoc_xmc ? 'x' : '';
    row.cn_bc = p.mu?.cn_bc ? 'x' : '';
    row.tai_mu = p.mu?.tai_mu ? 'x' : '';

    // Khuyết tật (chỉ điền khi phiếu có ghi)
    const ktNorm = normalizeCompareText(p.kt || '');
    if (ktNorm) {
      let matchedAnyKt = false;
      if (ktNorm.includes('van dong')) {
        row.kt_van_dong = 'x';
        matchedAnyKt = true;
      }
      if (ktNorm.includes('nghe') || ktNorm.includes('noi') || ktNorm.includes('thinh')) {
        row.kt_nghe_noi = 'x';
        matchedAnyKt = true;
      }
      if (ktNorm.includes('nhin') || ktNorm.includes('thi')) {
        row.kt_nhin = 'x';
        matchedAnyKt = true;
      }
      if (ktNorm.includes('than kinh') || ktNorm.includes('tam than')) {
        row.kt_than_kinh = 'x';
        matchedAnyKt = true;
      }
      if (ktNorm.includes('tri tue')) {
        row.kt_tri_tue = 'x';
        matchedAnyKt = true;
      }
      if (ktNorm.includes('hoc tap')) {
        row.kt_hoc_tap = 'x';
        matchedAnyKt = true;
      }
      if (ktNorm.includes('tu ky')) {
        row.kt_tu_ky = 'x';
        matchedAnyKt = true;
      }
      if (!matchedAnyKt) {
        row.kt_khac = 'x';
      }
    }

    // Hoàn cảnh đặc biệt (Chuyển đến / Chuyển đi / Chết)
    const chuyenRaw = String(p.chuyen || '').trim();
    if (chuyenRaw) {
      const cNorm = normalizeCompareText(chuyenRaw);
      const matchedHcdb = DS_HOAN_CANH_DB.find((h) => cNorm.includes(normalizeCompareText(h)));
      if (matchedHcdb) {
        row.hoan_canh_db = matchedHcdb;
        const remainder = chuyenRaw.replace(new RegExp(matchedHcdb, 'i'), '').replace(/^[:\-\s]+/, '').trim();
        row.chi_tiet_hcdb = remainder;
      } else {
        row.chi_tiet_hcdb = chuyenRaw;
      }
    }

    row.qh_chu_ho = toVietnameseTitleCase(p.qh || '');
    row.ho_ten_cha_me = toVietnameseTitleCase(p.cha_me || '');
    row.dien_thoai = sdt;
    row.ghi_chu = String(p.ghi_chu || '').trim();
    row._kpId = kpId;

    const uncertainFields = mapUncertainToRowFields(p.uncertain);
    if (dob.defaultedDay && !uncertainFields.includes('ngay')) {
      uncertainFields.push('ngay');
    }
    if (dob.defaultedMonth && !uncertainFields.includes('thang')) {
      uncertainFields.push('thang');
    }
    row._uncertainFields = uncertainFields;
    row._editedFields = [];

    rows.push(row);
  }

  return rows;
}

/**
 * Chuyển 1 dòng chuẩn hóa sang mảng đúng 51 ô theo bảng ánh xạ `columnMapping` (không hard-code vị trí!).
 */
export function rowTo51Cells(
  row: NormalizedRowFields,
  columnMapping: ColumnMappingEntry[],
  sequenceTT?: number
): string[] {
  const ordered = [...columnMapping].sort((a, b) => a.colIndex - b.colIndex);
  return ordered.map((col) => {
    const key = col.fieldKey as keyof NormalizedRowFields;
    if (key === 'tt' && sequenceTT !== undefined) {
      return String(sequenceTT);
    }
    const val = row[key];
    return typeof val === 'string' ? val : '';
  });
}

/**
 * Đọc lại mảng 51 ô về object NormalizedRowFields theo bảng ánh xạ `columnMapping`.
 */
export function cells51ToRow(
  cells: string[],
  columnMapping: ColumnMappingEntry[]
): NormalizedRowFields {
  const row = createEmptyNormalizedRow();
  const ordered = [...columnMapping].sort((a, b) => a.colIndex - b.colIndex);
  for (let i = 0; i < ordered.length; i++) {
    const key = ordered[i].fieldKey as keyof NormalizedRowFields;
    if (key in row && !String(key).startsWith('_')) {
      (row as unknown as Record<string, string>)[key] = String(cells[i] ?? '');
    }
  }
  return row;
}
