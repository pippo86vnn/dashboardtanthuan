import {
  DS_BAC_TN,
  DS_BAC_TN_NGHE,
  DS_DAN_TOC,
  DS_DIEN_CU_TRU,
  DS_DIEN_UU_TIEN,
  DS_HOAN_CANH_DB,
  DS_KHOI_HOC,
  DS_TINH_TRANG_CU_TRU,
  DS_TON_GIAO,
} from './constants';
import { extractEndYearOfSchoolYear } from './normalizer';
import { NormalizedRowFields, ValidationIssue } from './types';

export interface ValidateContext {
  namDieuTra: number;
  hasSchoolCatalog: boolean;
  kpId?: string;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function parseNumericGrade(grade: string): number | null {
  const cleaned = String(grade || '').trim();
  if (/^\d{1,2}$/.test(cleaned)) {
    const n = Number(cleaned);
    if (n >= 1 && n <= 12) return n;
  }
  return null;
}

function isPreschoolKhoi(khoi: string): boolean {
  return [
    '3-12 tháng',
    '13-24 tháng',
    '25-36 tháng',
    '3-4 tuổi',
    '4-5 tuổi',
    '5-6 tuổi',
    'Bột',
    'Cơm',
    'Mầm',
    'Chồi',
    'Lá',
  ].includes(khoi);
}

function isHigherEdKhoi(khoi: string): boolean {
  return /^(TDN|THCN|SV)/.test(khoi);
}

function isXOrEmpty(val: string): boolean {
  const v = String(val || '').trim();
  return v === '' || v === 'x' || v === 'X';
}

/**
 * Kiểm tra đầy đủ luật từ danh sách `ThongBaoLoi` (sheet DuLieu) và sheet `HuongDan` (Mục 8).
 */
export function validateRow(
  row: NormalizedRowFields,
  rowIndex: number,
  ctx: ValidateContext
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (
    field: keyof NormalizedRowFields,
    severity: 'error' | 'warning',
    code: string,
    message: string
  ) => {
    issues.push({ rowIndex, field, severity, code, message });
  };

  const namDT = ctx.namDieuTra || 2026;
  const kpId = (row._kpId || ctx.kpId || '').trim();

  // 1. Thiếu các trường bắt buộc
  if (!row.ho_dem.trim() && !row.ten.trim()) {
    add('ho_dem', 'error', 'MISSING_NAME', 'Thiếu thông tin Họ tên');
    add('ten', 'error', 'MISSING_NAME', 'Thiếu thông tin Họ tên');
  } else if (!row.ten.trim()) {
    add('ten', 'error', 'MISSING_FIRST_NAME', 'Thiếu thông tin Tên đối tượng');
  }

  if (!row.nam_sinh.trim()) {
    add('nam_sinh', 'error', 'MISSING_BIRTH_YEAR', 'Thiếu thông tin Năm sinh');
  }

  if (!row.so_phieu.trim()) {
    add('so_phieu', 'error', 'MISSING_SO_PHIEU', 'Thiếu thông tin Số phiếu');
  }

  if (!kpId) {
    add('dia_chi', 'error', 'MISSING_KP', 'Thiếu thông tin Khu phố/Khóm/Ấp');
  }

  if (!row.chu_ho_ho_dem.trim() && !row.chu_ho_ten.trim()) {
    add('chu_ho_ho_dem', 'error', 'MISSING_CHU_HO', 'Thiếu chủ hộ');
    add('chu_ho_ten', 'error', 'MISSING_CHU_HO', 'Thiếu chủ hộ');
  } else if (!row.chu_ho_ten.trim()) {
    add('chu_ho_ten', 'error', 'INVALID_CHU_HO', 'Họ tên Chủ hộ không hợp lệ');
  }

  // 2. Kiểm tra Ngày / Tháng / Năm sinh
  let birthYear: number | null = null;
  if (row.nam_sinh.trim()) {
    if (!/^\d{4}$/.test(row.nam_sinh.trim())) {
      add(
        'nam_sinh',
        'error',
        'INVALID_BIRTH_YEAR_FMT',
        'Thông tin Ngày tháng năm sinh không hợp lệ (năm phải đủ 4 chữ số)'
      );
    } else {
      birthYear = Number(row.nam_sinh.trim());
      if (birthYear > namDT || birthYear < namDT - 120) {
        add(
          'nam_sinh',
          'error',
          'BIRTH_YEAR_OUT_OF_RANGE',
          `Năm sinh (${birthYear}) không hợp lệ so với năm điều tra (${namDT})`
        );
      }
    }
  }

  const dayVal = row.ngay.trim() ? Number(row.ngay.trim()) : null;
  const monthVal = row.thang.trim() ? Number(row.thang.trim()) : null;

  if (row.thang.trim() && (monthVal === null || !Number.isInteger(monthVal) || monthVal < 1 || monthVal > 12)) {
    add('thang', 'error', 'INVALID_MONTH', 'Thông tin Ngày tháng năm sinh không hợp lệ (tháng phải từ 1–12)');
  }
  if (row.ngay.trim() && (dayVal === null || !Number.isInteger(dayVal) || dayVal < 1 || dayVal > 31)) {
    add('ngay', 'error', 'INVALID_DAY', 'Thông tin Ngày tháng năm sinh không hợp lệ (ngày phải từ 1–31)');
  } else if (dayVal !== null && monthVal !== null && monthVal >= 1 && monthVal <= 12) {
    if ([4, 6, 9, 11].includes(monthVal) && dayVal === 31) {
      add('ngay', 'error', 'NO_DAY_31', `Không có ngày 31 trong tháng ${monthVal}`);
    } else if (monthVal === 2) {
      if (dayVal >= 30) {
        add('ngay', 'error', 'INVALID_FEB_DAY', 'Không có ngày này trong tháng 2');
      } else if (dayVal === 29 && birthYear !== null && !isLeapYear(birthYear)) {
        add('ngay', 'error', 'NO_FEB_29', `Không có ngày 29 trong tháng 2 năm ${birthYear}`);
      }
    }
  }

  // 3. Kiểm tra các cột danh mục (sheet DuLieu)
  if (!isXOrEmpty(row.nu)) {
    add('nu', 'error', 'INVALID_NU', 'Cột Nữ phải chọn là x hoặc để trống');
  }
  if (row.dan_toc.trim() && !DS_DAN_TOC.includes(row.dan_toc.trim())) {
    add('dan_toc', 'error', 'INVALID_DAN_TOC', 'Cột Dân tộc không hợp lệ');
  }
  if (row.ton_giao.trim() && !DS_TON_GIAO.includes(row.ton_giao.trim())) {
    add('ton_giao', 'error', 'INVALID_TON_GIAO', 'Cột Tôn giáo không hợp lệ');
  }
  if (row.dien_uu_tien.trim() && !DS_DIEN_UU_TIEN.includes(row.dien_uu_tien.trim())) {
    add('dien_uu_tien', 'error', 'INVALID_DIEN_UU_TIEN', 'Cột Diện ưu tiên không hợp lệ');
  }
  if (!row.dien_cu_tru.trim() || !DS_DIEN_CU_TRU.includes(row.dien_cu_tru.trim())) {
    add('dien_cu_tru', 'error', 'INVALID_DIEN_CU_TRU', 'Cột Diện cư trú không hợp lệ (Thường trú / Tạm trú)');
  }
  if (!DS_TINH_TRANG_CU_TRU.includes(row.tinh_trang_cu_tru.trim())) {
    add('tinh_trang_cu_tru', 'error', 'INVALID_TTCT', 'Cột Tình trạng cư trú không hợp lệ');
  }
  if (!isXOrEmpty(row.bo_tuc)) {
    add('bo_tuc', 'error', 'INVALID_BO_TUC', 'Cột Bổ túc phải chọn là x hoặc để trống');
  }
  if (row.bac_tn.trim() && !DS_BAC_TN.includes(row.bac_tn.trim())) {
    add('bac_tn', 'error', 'INVALID_BAC_TN', 'Cột Bậc tốt nghiệp không hợp lệ');
  }
  if (row.bac_tn_nghe.trim() && !DS_BAC_TN_NGHE.includes(row.bac_tn_nghe.trim())) {
    add('bac_tn_nghe', 'error', 'INVALID_BAC_TN_NGHE', 'Cột Bậc TN nghề không hợp lệ');
  }
  if (row.hoan_canh_db.trim() && !DS_HOAN_CANH_DB.includes(row.hoan_canh_db.trim())) {
    add('hoan_canh_db', 'error', 'INVALID_HCDB', 'Cột Hoàn cảnh đặc biệt không hợp lệ');
  }

  // 4. Trạng thái học tập: Khối học / Học xong / Bỏ học
  const khoi = row.khoi_hoc.trim();
  const lop = row.lop_hoc.trim();
  const maTruong = row.ma_truong.trim();
  const hocXongLop = row.hoc_xong_lop.trim();
  const hocXongNam = row.hoc_xong_nam.trim();
  const boHocLop = row.bo_hoc_lop.trim();
  const boHocNam = row.bo_hoc_nam.trim();
  const bacTn = row.bac_tn.trim();
  const namTn = row.nam_tn.trim();
  const bacTnNghe = row.bac_tn_nghe.trim();
  const namTnNghe = row.nam_tn_nghe.trim();

  if (khoi && !DS_KHOI_HOC.includes(khoi)) {
    add('khoi_hoc', 'error', 'INVALID_KHOI_HOC', 'Thông tin Khối học không hợp lệ');
  }
  if (hocXongLop && parseNumericGrade(hocXongLop) === null) {
    add('hoc_xong_lop', 'error', 'INVALID_HOC_XONG_LOP', 'Lớp học xong không hợp lệ (1–12)');
  }
  if (boHocLop && parseNumericGrade(boHocLop) === null) {
    add('bo_hoc_lop', 'error', 'INVALID_BO_HOC_LOP', 'Lớp bỏ học không hợp lệ (1–12)');
  }

  const isStudying = Boolean(khoi || lop || maTruong);
  const hasHocXong = Boolean(hocXongLop);
  const hasBoHoc = Boolean(boHocLop);

  // Vừa đi học vừa bỏ học / vừa học xong / vừa học xong vừa bỏ học
  if (isStudying && hasBoHoc) {
    add('khoi_hoc', 'error', 'STUDY_AND_DROPOUT', 'Không thể vừa đi học vừa bỏ học');
    add('bo_hoc_lop', 'error', 'STUDY_AND_DROPOUT', 'Không thể vừa đi học vừa bỏ học');
  }
  if (isStudying && hasHocXong) {
    add('khoi_hoc', 'error', 'STUDY_AND_FINISHED', 'Không thể vừa đi học vừa học xong');
    add('hoc_xong_lop', 'error', 'STUDY_AND_FINISHED', 'Không thể vừa đi học vừa học xong');
  }
  if (hasHocXong && hasBoHoc) {
    add('hoc_xong_lop', 'error', 'FINISHED_AND_DROPOUT', 'Không thể vừa học xong vừa bỏ học');
    add('bo_hoc_lop', 'error', 'FINISHED_AND_DROPOUT', 'Không thể vừa học xong vừa bỏ học');
    const xNum = parseNumericGrade(hocXongLop);
    const bNum = parseNumericGrade(boHocLop);
    if (xNum !== null && bNum !== null && xNum > bNum) {
      add('hoc_xong_lop', 'error', 'FINISHED_GT_DROPOUT', 'Khối học xong không thể lớn hơn khối bỏ học');
    }
  }

  // Đang học nhưng thiếu khối hoặc mã trường
  if (isStudying) {
    if (!khoi) {
      add('khoi_hoc', 'error', 'STUDY_MISSING_KHOI', 'Thiếu khối / tên trường đang học');
    }
    if (!maTruong) {
      if (!ctx.hasSchoolCatalog) {
        add(
          'ma_truong',
          'warning',
          'MISSING_SCHOOL_CATALOG',
          'Thiếu danh mục trường (chưa nhập AI_Truong ở tab Cấu hình)'
        );
      } else {
        add('ma_truong', 'error', 'MISSING_MA_TRUONG', 'Thiếu Mã trường đang học');
      }
    }
  }

  // Bỏ học phải có Năm bỏ học
  if (hasBoHoc && !boHocNam) {
    add('bo_hoc_nam', 'error', 'MISSING_DROPOUT_YEAR', 'Thiếu năm bỏ học');
  }

  // 5. Định dạng năm học `yyyy-yyyy` & không vượt quá năm điều tra
  const validateYearField = (
    field: 'nam_tn' | 'nam_tn_nghe' | 'hoc_xong_nam' | 'bo_hoc_nam',
    val: string,
    label: string,
    strictlyLessThanSurveyYear = false
  ): number | null => {
    if (!val) return null;
    const endYear = extractEndYearOfSchoolYear(val);
    if (endYear === null) {
      add(field, 'error', `INVALID_${field.toUpperCase()}`, `Sai ${label} (cần dạng yyyy-yyyy, ví dụ 2024-2025)`);
      return null;
    }
    if (strictlyLessThanSurveyYear ? endYear >= namDT : endYear > namDT) {
      add(field, 'error', `${field.toUpperCase()}_GT_SURVEY`, `${label} không hợp lệ so với năm điều tra (${namDT})`);
    }
    return endYear;
  };

  const tnEndYear = validateYearField('nam_tn', namTn, 'Năm tốt nghiệp', false);
  const tnNgheEndYear = validateYearField('nam_tn_nghe', namTnNghe, 'Năm tốt nghiệp nghề', false);
  const xongEndYear = validateYearField('hoc_xong_nam', hocXongNam, 'Năm học xong', false);
  const boEndYear = validateYearField('bo_hoc_nam', boHocNam, 'Năm bỏ học', false);

  if (namTn && !bacTn) {
    add('bac_tn', 'error', 'MISSING_BAC_TN_FOR_YEAR', 'Đối tượng chưa có bậc tốt nghiệp');
  }
  if (namTnNghe && !bacTnNghe) {
    add('bac_tn_nghe', 'error', 'MISSING_BAC_TN_NGHE', 'Đối tượng chưa có bậc TN nghề');
  }

  // Năm học xong / bỏ học phải > Năm tốt nghiệp (nếu có cả 2)
  if (tnEndYear !== null && xongEndYear !== null && xongEndYear < tnEndYear) {
    add('hoc_xong_nam', 'error', 'XONG_BEFORE_TN', 'Năm học xong không được nhỏ hơn Năm tốt nghiệp');
  }
  if (tnEndYear !== null && boEndYear !== null && boEndYear <= tnEndYear) {
    add('bo_hoc_nam', 'error', 'BO_LE_TN', 'Năm bỏ học phải > Năm tốt nghiệp');
  }

  // 6. Ràng buộc giữa Bậc tốt nghiệp và Khối học / Lớp học xong / Lớp bỏ học
  const khoiNum = parseNumericGrade(khoi);
  const xongNum = parseNumericGrade(hocXongLop);
  const boNum = parseNumericGrade(boHocLop);

  // Thiếu bậc tốt nghiệp khi đã học lên cấp trên (Khối học >= 6 hoặc học xong/bỏ học >= 6)
  if (khoiNum !== null) {
    if (khoiNum >= 6 && khoiNum <= 9 && bacTn !== 'TH') {
      add(
        'bac_tn',
        'error',
        'KHOI_BAC_TN_MISMATCH',
        `Khối học (${khoiNum}) và Bậc tốt nghiệp (${bacTn || 'trống'}) không hợp lệ (cần bậc TH)`
      );
    } else if (khoiNum >= 10 && khoiNum <= 12 && bacTn !== 'THCS') {
      add(
        'bac_tn',
        'error',
        'KHOI_BAC_TN_MISMATCH',
        `Khối học (${khoiNum}) và Bậc tốt nghiệp (${bacTn || 'trống'}) không hợp lệ (cần bậc THCS)`
      );
    } else if (khoiNum >= 1 && khoiNum <= 5 && bacTn && bacTn !== 'MN') {
      add(
        'bac_tn',
        'error',
        'KHOI_BAC_TN_MISMATCH',
        `Khối học (${khoiNum}) và Bậc tốt nghiệp (${bacTn}) không hợp lệ`
      );
    }
  } else if (isHigherEdKhoi(khoi)) {
    if (!bacTn || !['THCS', 'THPT'].includes(bacTn)) {
      add('bac_tn', 'error', 'KHOI_BAC_TN_MISMATCH', 'Khối học và Bậc TN không hợp lệ (cần THCS hoặc THPT)');
    }
  } else if (isPreschoolKhoi(khoi) && bacTn) {
    add('bac_tn', 'error', 'KHOI_BAC_TN_MISMATCH', 'Trẻ mầm non đang học không thể đã có bậc tốt nghiệp');
  }

  if (xongNum !== null) {
    if (xongNum >= 6 && !bacTn) {
      add('bac_tn', 'error', 'MISSING_BAC_TN_XONG', 'Thiếu thông tin Bậc tốt nghiệp cho đối tượng học xong');
    } else if (bacTn === 'TH' && (xongNum < 5 || xongNum > 9)) {
      add('hoc_xong_lop', 'error', 'XONG_BAC_TN_MISMATCH', 'Bậc TN (TH) và Lớp học xong không hợp lệ');
    } else if (bacTn === 'THCS' && xongNum < 9) {
      add('hoc_xong_lop', 'error', 'XONG_BAC_TN_MISMATCH', 'Lớp học xong phải >= 9 khi đã tốt nghiệp THCS');
    }
  }

  if (boNum !== null) {
    if (boNum >= 6 && !bacTn) {
      add('bac_tn', 'error', 'MISSING_BAC_TN_BO', 'Thiếu thông tin Bậc tốt nghiệp cho đối tượng bỏ học');
    } else if (bacTn === 'TH' && (boNum < 6 || boNum > 9)) {
      add('bo_hoc_lop', 'error', 'BO_BAC_TN_MISMATCH', 'Bậc TN là TH thì Lớp bỏ học phải từ 6–9');
    } else if (bacTn === 'THCS' && boNum < 10) {
      add('bo_hoc_lop', 'error', 'BO_BAC_TN_MISMATCH', 'Bậc TN là THCS thì Lớp bỏ học phải >= 10');
    } else if (bacTn === 'THPT') {
      add('bo_hoc_lop', 'error', 'BO_AFTER_THPT', 'Đã tốt nghiệp THPT thì không hợp lệ khi ghi bỏ học phổ thông');
    }
  }

  // 7. Chưa đủ tuổi tốt nghiệp (HuongDan: có thể TN sớm 1 hoặc 2 năm so với năm sinh)
  // Tuổi chuẩn TN: MN=5 (sớm 2->3), TH=11 (sớm 2->9), THCS=15 (sớm 2->13), THPT=18 (sớm 2->16)
  if (bacTn && birthYear !== null) {
    const refYear = tnEndYear ?? namDT;
    const ageAtGrad = refYear - birthYear;
    const minAgeByLevel: Record<string, number> = {
      MN: 3,
      TH: 8,
      THCS: 12,
      THPT: 15,
    };
    const minAge = minAgeByLevel[bacTn];
    if (minAge !== undefined && ageAtGrad < minAge) {
      add(
        'bac_tn',
        'error',
        'UNDERAGE_GRADUATION',
        `Đối tượng chưa đủ tuổi tốt nghiệp ${bacTn} (tuổi tính đến ${refYear}: ${ageAtGrad})`
      );
    }
  }

  // 8. Bậc TN nghề theo Bậc TN phổ thông (Mục 8: THCS -> TDN; THPT -> TDN hoặc THCN/CĐ/ĐH...)
  if (bacTnNghe) {
    if (bacTn === 'THCS' && bacTnNghe !== 'TDN') {
      add('bac_tn_nghe', 'error', 'INVALID_TN_NGHE_FOR_THCS', 'Bậc TN là THCS thì Bậc TN nghề chỉ có thể là TDN');
    } else if (bacTn === 'MN' || bacTn === 'TH' || !bacTn) {
      add('bac_tn_nghe', 'error', 'INVALID_TN_NGHE_LEVEL', 'Bậc TN nghề không hợp lệ (cần đã tốt nghiệp THCS hoặc THPT)');
    }
    if (tnNgheEndYear !== null && birthYear !== null && tnNgheEndYear - birthYear < 15) {
      add('nam_tn_nghe', 'warning', 'UNDERAGE_TN_NGHE', 'Tuổi tốt nghiệp nghề có vẻ quá thấp, cần kiểm tra lại');
    }
  }

  // 9. Mù chữ: 3 ô loại trừ lẫn nhau, chỉ nhận 'x', và đã học > lớp 3 không được tích Tái mù chữ / Học XMC
  if (!isXOrEmpty(row.hoc_xmc)) {
    add('hoc_xmc', 'error', 'INVALID_HOC_XMC', 'Cột Học XMC phải chọn là x hoặc để trống');
  }
  if (!isXOrEmpty(row.cn_bc)) {
    add('cn_bc', 'error', 'INVALID_CN_BC', 'Cột Công nhận biết chữ phải chọn là x hoặc để trống');
  }
  if (!isXOrEmpty(row.tai_mu)) {
    add('tai_mu', 'error', 'INVALID_TAI_MU', 'Cột Tái mù chữ phải chọn là x hoặc để trống');
  }

  const literacySelected = [
    row.hoc_xmc.trim() ? 'hoc_xmc' : null,
    row.cn_bc.trim() ? 'cn_bc' : null,
    row.tai_mu.trim() ? 'tai_mu' : null,
  ].filter(Boolean) as Array<'hoc_xmc' | 'cn_bc' | 'tai_mu'>;

  if (literacySelected.length > 1) {
    for (const f of literacySelected) {
      add(f, 'error', 'LITERACY_MUTUAL_EXCLUSION', 'Chọn tối đa 1 trong 3 cột Mù chữ (Học XMC / CN BC / Tái mù chữ)');
    }
  }

  const highestGrade = Math.max(
    khoiNum ?? 0,
    xongNum ?? 0,
    boNum ?? 0,
    bacTn === 'TH' ? 5 : bacTn === 'THCS' ? 9 : bacTn === 'THPT' ? 12 : 0
  );
  if (highestGrade > 3) {
    if (row.tai_mu.trim()) {
      add('tai_mu', 'error', 'GRADE_GT3_NO_TAI_MU', 'Khối học > 3 không được chọn Tái mù chữ');
    }
    if (row.hoc_xmc.trim()) {
      add('hoc_xmc', 'error', 'GRADE_GT3_NO_HOC_XMC', 'Khối học > 3 không được chọn Học xóa mù chữ');
    }
  }

  // 10. Khuyết tật: nếu có khuyết tật & đang đi học -> cảnh báo kiểm tra cột khả năng học tập
  const ktFields: Array<keyof NormalizedRowFields> = [
    'kt_van_dong',
    'kt_nghe_noi',
    'kt_nhin',
    'kt_than_kinh',
    'kt_tri_tue',
    'kt_hoc_tap',
    'kt_tu_ky',
    'kt_khac',
  ];
  let hasAnyKt = false;
  for (const f of ktFields) {
    if (!isXOrEmpty(row[f] as string)) {
      add(f, 'error', 'INVALID_KT_X', 'Cột Khuyết tật phải chọn là x hoặc để trống');
    }
    if (String(row[f] || '').trim()) hasAnyKt = true;
  }
  if (hasAnyKt && isStudying && !row.kha_nang_hoc_tap.trim()) {
    add(
      'kha_nang_hoc_tap',
      'warning',
      'KT_STUDYING_CHECK_CAPABILITY',
      'Trẻ khuyết tật đang đi học: kiểm tra tích chọn cột Khả năng học tập'
    );
  }

  // Cảnh báo nhẹ nếu ngày hoặc tháng mặc định do thiếu trên phiếu
  if (row._uncertainFields?.includes('ngay') && row.ngay === '01') {
    add('ngay', 'warning', 'DEFAULTED_DAY', 'Ngày sinh đang đặt mặc định 01 hoặc AI chưa chắc chắn');
  }
  if (row._uncertainFields?.includes('thang') && row.thang === '01') {
    add('thang', 'warning', 'DEFAULTED_MONTH', 'Tháng sinh đang đặt mặc định 01 hoặc AI chưa chắc chắn');
  }

  return issues;
}

/**
 * Kiểm tra toàn bộ danh sách dòng của 1 phiếu (bao gồm phát hiện trùng đối tượng).
 */
export function validateFormRows(
  rows: NormalizedRowFields[],
  ctx: ValidateContext
): ValidationIssue[] {
  const allIssues: ValidationIssue[] = [];
  const seenKeys = new Map<string, number>();

  rows.forEach((row, idx) => {
    allIssues.push(...validateRow(row, idx, ctx));

    const dupKey = `${row.ho_dem.trim().toLowerCase()}|${row.ten.trim().toLowerCase()}|${row.ngay}|${row.thang}|${row.nam_sinh}`;
    if (row.ten.trim() && row.nam_sinh.trim()) {
      if (seenKeys.has(dupKey)) {
        allIssues.push({
          rowIndex: idx,
          field: 'ten',
          severity: 'warning',
          code: 'DUPLICATE_PERSON',
          message: `Có thể trùng đối tượng với dòng ${seenKeys.get(dupKey)! + 1}`,
        });
      } else {
        seenKeys.set(dupKey, idx);
      }
    }
  });

  return allIssues;
}
