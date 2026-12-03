import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_COLUMN_MAPPING,
  SAMPLE_EXTRACTED_PHIEU_01,
} from '../constants';
import {
  benchmarkToCsv,
  computeModelBenchmarks,
  computeRunCostUsd,
} from '../benchmark';
import {
  buildMauNhapLieuWorkbook,
  exportWorkbookToBytes,
} from '../excelExporter';
import {
  classifyGeminiError,
  selectAvailableKeySlot,
} from '../keyRotation';
import {
  createEmptyNormalizedRow,
  mapExtractedJsonToRows,
  matchSchoolFuzzy,
  normalizeSchoolYear,
  parseVietnameseDob,
  splitVietnameseName,
} from '../normalizer';
import {
  AiRunResult,
  ExportRowRecord,
  KeySlotStatus,
  SchoolItem,
} from '../types';
import { validateFormRows, validateRow } from '../validator';

// =============================================================================
// 1. DỮ LIỆU THỬ `phieudieutra_2_mat.xls` (MỤC 10 #1)
// =============================================================================

describe('Dữ liệu thử phieudieutra_2_mat.xls', () => {
  const schools: SchoolItem[] = [
    { maTruong: '79778001', tenTruong: 'Trường Tiểu học Đặng Thùy Trâm', capHoc: 'TH', quanHuyen: 'Quận 7' },
    { maTruong: '79778002', tenTruong: 'Trường Tiểu học Tân Thuận', capHoc: 'TH', quanHuyen: 'Quận 7' },
  ];

  it('trích xuất đúng 4 nhân khẩu, thông tin chủ hộ, số phiếu và đánh dấu ô chưa chắc (vàng)', () => {
    const rows = mapExtractedJsonToRows(SAMPLE_EXTRACTED_PHIEU_01, {
      fallbackKpId: 'KP06',
      schools,
    });

    expect(rows).toHaveLength(4);
    // Tất cả cùng hộ phải có cùng Số phiếu & Chủ hộ
    for (const r of rows) {
      expect(r.so_phieu).toBe('01');
      expect(r.chu_ho_ho_dem).toBe('Nguyễn Văn');
      expect(r.chu_ho_ten).toBe('A');
      expect(r.dien_cu_tru).toBe('Thường trú');
      expect(r._kpId).toBe('KP06');
    }

    // 1. Nguyễn Văn A - chủ hộ, nam, THPT 1995-1996
    expect(rows[0].ho_dem).toBe('Nguyễn Văn');
    expect(rows[0].ten).toBe('A');
    expect(rows[0].ngay).toBe('01');
    expect(rows[0].thang).toBe('11');
    expect(rows[0].nam_sinh).toBe('1978');
    expect(rows[0].nu).toBe('');
    expect(rows[0].bac_tn).toBe('THPT');
    expect(rows[0].nam_tn).toBe('1995-1996');

    // 2. Nguyễn Thị B - vợ, nữ
    expect(rows[1].ho_dem).toBe('Nguyễn Thị');
    expect(rows[1].ten).toBe('B');
    expect(rows[1].nu).toBe('x');
    expect(rows[1].bac_tn).toBe('THCS');

    // 3. Nguyễn Văn Tú - con, đang học lớp 1, khớp mã trường Đặng Thùy Trâm, uncertain trường
    expect(rows[2].ho_dem).toBe('Nguyễn Văn');
    expect(rows[2].ten).toBe('Tú');
    expect(rows[2].khoi_hoc).toBe('1');
    expect(rows[2].ma_truong).toBe('79778001');
    expect(rows[2]._uncertainFields).toContain('ma_truong');

    // 4. Nguyễn Thị Cúc - con, nữ, bỏ học lớp 9 năm 2026
    expect(rows[3].ho_dem).toBe('Nguyễn Thị');
    expect(rows[3].ten).toBe('Cúc');
    expect(rows[3].nu).toBe('x');
    expect(rows[3].bo_hoc_lop).toBe('9');
    expect(rows[3].bo_hoc_nam).toBe('2025-2026');
    expect(rows[3]._uncertainFields).toContain('bo_hoc_lop');
  });
});

// =============================================================================
// 2. UNIT TEST CHUẨN HÓA (TÁCH HỌ TÊN, NGÀY SINH, NĂM HỌC, SO KHỚP TRƯỜNG)
// =============================================================================

describe('Chuẩn hóa dữ liệu (Mục 7 & 10 #2)', () => {
  it('tách họ tên chuẩn tiếng Việt & quy tắc 1 chữ cái đầu + khoảng trắng', () => {
    expect(splitVietnameseName('NGUYỄN VĂN A')).toEqual({ hoDem: 'Nguyễn Văn', ten: 'A' });
    expect(splitVietnameseName('  đỗ trần hồng lộc nhung ')).toEqual({
      hoDem: 'Đỗ Trần Hồng Lộc',
      ten: 'Nhung',
    });
    // Quy tắc HuongDan: bắt đầu bằng 1 chữ cái rồi khoảng trắng -> chữ cái đầu là họ, phần sau là tên
    expect(splitVietnameseName('H Niê Kđăm')).toEqual({ hoDem: 'H', ten: 'Niê Kđăm' });
    expect(splitVietnameseName('A Văn Bình')).toEqual({ hoDem: 'A', ten: 'Văn Bình' });
  });

  it('parse ngày/tháng/năm sinh với mọi định dạng hợp lệ và mặc định 01 khi thiếu', () => {
    expect(parseVietnameseDob('1/11/1978')).toMatchObject({
      ngay: '01',
      thang: '11',
      namSinh: '1978',
      defaultedDay: false,
      defaultedMonth: false,
      validFormat: true,
    });
    expect(parseVietnameseDob('5-9-2006')).toMatchObject({
      ngay: '05',
      thang: '09',
      namSinh: '2006',
      validFormat: true,
    });
    expect(parseVietnameseDob('5.9.2006')).toMatchObject({
      ngay: '05',
      thang: '09',
      namSinh: '2006',
      validFormat: true,
    });
    expect(parseVietnameseDob('5.2000')).toMatchObject({
      ngay: '01',
      thang: '05',
      namSinh: '2000',
      defaultedDay: true,
      defaultedMonth: false,
      validFormat: true,
    });
    expect(parseVietnameseDob('2000')).toMatchObject({
      ngay: '01',
      thang: '01',
      namSinh: '2000',
      defaultedDay: true,
      defaultedMonth: true,
      validFormat: true,
    });
    expect(parseVietnameseDob('01/02/99').validFormat).toBe(false);
  });

  it('chuẩn hóa năm học & bỏ dòng mẫu in sẵn 20 - 20', () => {
    expect(normalizeSchoolYear('2026 - 2027')).toBe('2026-2027');
    expect(normalizeSchoolYear('1996.0')).toBe('1995-1996');
    expect(normalizeSchoolYear('20    - 20')).toBe('');
  });

  it('so khớp gần đúng tên trường (bỏ dấu, bỏ "Trường", tối đa 3 gợi ý)', () => {
    const schools: SchoolItem[] = [
      { maTruong: '01', tenTruong: 'Trường Tiểu học Đặng Thùy Trâm', capHoc: 'TH', quanHuyen: 'Q7' },
      { maTruong: '02', tenTruong: 'Trường THCS Huỳnh Tấn Phát', capHoc: 'THCS', quanHuyen: 'Q7' },
      { maTruong: '03', tenTruong: 'Trường Tiểu học Tân Thuận', capHoc: 'TH', quanHuyen: 'Q7' },
      { maTruong: '04', tenTruong: 'Trường Tiểu học Tân Thuận Đông', capHoc: 'TH', quanHuyen: 'Q7' },
    ];
    const m1 = matchSchoolFuzzy('ĐẶNG THÙY TRÂM', schools, 3);
    expect(m1.length).toBeGreaterThan(0);
    expect(m1[0].school.maTruong).toBe('01');
    expect(m1[0].score).toBeGreaterThanOrEqual(0.88);

    const m2 = matchSchoolFuzzy('truong th tan thuan', schools, 3);
    expect(m2.length).toBeLessThanOrEqual(3);
    expect(m2[0].school.maTruong).toBe('03');
  });
});

// =============================================================================
// 3. UNIT TEST LUẬT KIỂM TRA (MỤC 8)
// =============================================================================

describe('Luật kiểm tra dữ liệu PCGD-XMC (Mục 8)', () => {
  const ctx = { namDieuTra: 2026, hasSchoolCatalog: true, kpId: 'KP06' };

  const makeValidPerson = () => {
    const r = createEmptyNormalizedRow();
    r.ho_dem = 'Nguyễn Văn';
    r.ten = 'An';
    r.ngay = '15';
    r.thang = '05';
    r.nam_sinh = '2000';
    r.dan_toc = 'Kinh';
    r.ton_giao = 'Không';
    r.chu_ho_ho_dem = 'Nguyễn Văn';
    r.chu_ho_ten = 'An';
    r.so_phieu = '01';
    r.dien_cu_tru = 'Thường trú';
    r._kpId = 'KP06';
    return r;
  };

  it('chấp nhận dòng hợp lệ không có lỗi đỏ', () => {
    const issues = validateRow(makeValidPerson(), 0, ctx).filter((i) => i.severity === 'error');
    expect(issues).toHaveLength(0);
  });

  it('phát hiện thiếu các trường bắt buộc (họ tên, năm sinh, số phiếu, KP, chủ hộ)', () => {
    const empty = createEmptyNormalizedRow();
    const codes = validateRow(empty, 0, { namDieuTra: 2026, hasSchoolCatalog: true, kpId: '' })
      .filter((i) => i.severity === 'error')
      .map((i) => i.code);
    expect(codes).toContain('MISSING_NAME');
    expect(codes).toContain('MISSING_BIRTH_YEAR');
    expect(codes).toContain('MISSING_SO_PHIEU');
    expect(codes).toContain('MISSING_KP');
    expect(codes).toContain('MISSING_CHU_HO');
  });

  it('phát hiện ngày sinh không hợp lệ (31/4, 29/2 năm không nhuận, 30/2) và năm sinh > năm điều tra', () => {
    const r1 = makeValidPerson();
    r1.ngay = '31';
    r1.thang = '04';
    expect(validateRow(r1, 0, ctx).some((i) => i.code === 'NO_DAY_31')).toBe(true);

    const r2 = makeValidPerson();
    r2.ngay = '29';
    r2.thang = '02';
    r2.nam_sinh = '2021';
    expect(validateRow(r2, 0, ctx).some((i) => i.code === 'NO_FEB_29')).toBe(true);

    const r3 = makeValidPerson();
    r3.ngay = '30';
    r3.thang = '02';
    expect(validateRow(r3, 0, ctx).some((i) => i.code === 'INVALID_FEB_DAY')).toBe(true);

    const r4 = makeValidPerson();
    r4.nam_sinh = '2028';
    expect(validateRow(r4, 0, ctx).some((i) => i.code === 'BIRTH_YEAR_OUT_OF_RANGE')).toBe(true);
  });

  it('phát hiện vừa đi học vừa bỏ học, vừa học xong vừa bỏ học, khối học xong > khối bỏ học, thiếu năm bỏ học', () => {
    const r1 = makeValidPerson();
    r1.khoi_hoc = '7';
    r1.ma_truong = '79778003';
    r1.bac_tn = 'TH';
    r1.bo_hoc_lop = '7';
    r1.bo_hoc_nam = '2025-2026';
    expect(validateRow(r1, 0, ctx).some((i) => i.code === 'STUDY_AND_DROPOUT')).toBe(true);

    const r2 = makeValidPerson();
    r2.bac_tn = 'TH';
    r2.hoc_xong_lop = '8';
    r2.bo_hoc_lop = '7';
    const codes2 = validateRow(r2, 0, ctx).map((i) => i.code);
    expect(codes2).toContain('FINISHED_AND_DROPOUT');
    expect(codes2).toContain('FINISHED_GT_DROPOUT');
    expect(codes2).toContain('MISSING_DROPOUT_YEAR');
  });

  it('phát hiện chưa đủ tuổi tốt nghiệp, khối học không khớp bậc TN, bậc TN nghề sai (THCS chỉ được TDN)', () => {
    const underage = makeValidPerson();
    underage.nam_sinh = '2018';
    underage.bac_tn = 'THPT';
    underage.nam_tn = '2025-2026';
    expect(validateRow(underage, 0, ctx).some((i) => i.code === 'UNDERAGE_GRADUATION')).toBe(true);

    const mismatch = makeValidPerson();
    mismatch.nam_sinh = '2012';
    mismatch.khoi_hoc = '8';
    mismatch.ma_truong = '79778003';
    mismatch.bac_tn = ''; // Thiếu bậc TN TH
    expect(validateRow(mismatch, 0, ctx).some((i) => i.code === 'KHOI_BAC_TN_MISMATCH')).toBe(true);

    const badVoc = makeValidPerson();
    badVoc.bac_tn = 'THCS';
    badVoc.bac_tn_nghe = 'THCN';
    expect(validateRow(badVoc, 0, ctx).some((i) => i.code === 'INVALID_TN_NGHE_FOR_THCS')).toBe(true);
  });

  it('phát hiện vi phạm mù chữ: > lớp 3 không được tích Tái mù / Học XMC & 3 ô loại trừ lẫn nhau', () => {
    const r = makeValidPerson();
    r.bac_tn = 'TH';
    r.hoc_xmc = 'x';
    r.tai_mu = 'x';
    const codes = validateRow(r, 0, ctx).map((i) => i.code);
    expect(codes).toContain('LITERACY_MUTUAL_EXCLUSION');
    expect(codes).toContain('GRADE_GT3_NO_TAI_MU');
    expect(codes).toContain('GRADE_GT3_NO_HOC_XMC');
  });

  it('phát hiện năm tốt nghiệp sai định dạng hoặc lớn hơn năm điều tra', () => {
    const r = makeValidPerson();
    r.bac_tn = 'THPT';
    r.nam_tn = '2027-2028';
    expect(validateRow(r, 0, ctx).some((i) => i.code === 'NAM_TN_GT_SURVEY')).toBe(true);

    const r2 = makeValidPerson();
    r2.bac_tn = 'THPT';
    r2.nam_tn = '2020';
    expect(validateRow(r2, 0, ctx).some((i) => i.code === 'INVALID_NAM_TN')).toBe(true);

    const rows = [makeValidPerson(), makeValidPerson()];
    expect(validateFormRows(rows, ctx).some((i) => i.code === 'DUPLICATE_PERSON')).toBe(true);
  });
});

// =============================================================================
// 4. TEST XOAY KEY 429 & XỬ LÝ 404 MODEL KHÔNG TỒN TẠI (MỤC 10 #3, #4)
// =============================================================================

describe('Xoay vòng key (429) & xử lý 404 model không tồn tại (Mục 10 #3, #4)', () => {
  const baseKeys = (): KeySlotStatus[] => [
    { slot: 'free1', mode: 'free', propertyName: 'GEMINI_FREE_1', configured: true, last4: '1111', usedToday: 10, dailySoftLimit: 200, cooldownUntil: null, cooldownReason: null },
    { slot: 'free2', mode: 'free', propertyName: 'GEMINI_FREE_2', configured: true, last4: '2222', usedToday: 10, dailySoftLimit: 200, cooldownUntil: null, cooldownReason: null },
    { slot: 'free3', mode: 'free', propertyName: 'GEMINI_FREE_3', configured: true, last4: '3333', usedToday: 10, dailySoftLimit: 200, cooldownUntil: null, cooldownReason: null },
    { slot: 'paid1', mode: 'paid', propertyName: 'GEMINI_PAID_1', configured: true, last4: '9999', usedToday: 0, dailySoftLimit: 0, cooldownUntil: null, cooldownReason: null },
  ];

  it('giả lập 429 ở key 1 và key 2 -> tự chuyển sang key 3', () => {
    const now = Date.now();
    const err429 = classifyGeminiError(429, '{"error":{"status":"RESOURCE_EXHAUSTED"}}', 60);
    expect(err429.category).toBe('rate_limit_minute');
    expect(err429.shouldRotateKey).toBe(true);

    const keys = baseKeys();
    keys[0].cooldownUntil = new Date(now + 60_000).toISOString();
    keys[0].cooldownReason = 'minute';
    keys[1].cooldownUntil = new Date(now + 60_000).toISOString();
    keys[1].cooldownReason = 'minute';

    const pick = selectAvailableKeySlot({
      mode: 'free',
      keys,
      config: { freeMinIntervalSec: 6, autoFallbackToPaid: false },
      roundRobinIndex: 0,
      lastUsedAtBySlot: {},
      nowMs: now,
    });

    expect(pick.selectedSlot).toBe('free3');
    expect(pick.effectiveMode).toBe('free');
    expect(pick.pausedAllExhausted).toBe(false);
  });

  it('cả 3 key free hết hạn mức ngày -> tạm dừng khi autoFallbackToPaid=false; chỉ sang paid1 khi bật true', () => {
    const now = Date.now();
    const keys = baseKeys();
    for (let i = 0; i < 3; i++) {
      keys[i].cooldownUntil = new Date(now + 12 * 3600_000).toISOString();
      keys[i].cooldownReason = 'daily';
    }

    const paused = selectAvailableKeySlot({
      mode: 'free',
      keys,
      config: { freeMinIntervalSec: 6, autoFallbackToPaid: false },
      roundRobinIndex: 0,
      lastUsedAtBySlot: {},
      nowMs: now,
    });
    expect(paused.selectedSlot).toBeNull();
    expect(paused.pausedAllExhausted).toBe(true);

    const fallback = selectAvailableKeySlot({
      mode: 'free',
      keys,
      config: { freeMinIntervalSec: 6, autoFallbackToPaid: true },
      roundRobinIndex: 0,
      lastUsedAtBySlot: {},
      nowMs: now,
    });
    expect(fallback.selectedSlot).toBe('paid1');
    expect(fallback.effectiveMode).toBe('paid');
    expect(fallback.pausedAllExhausted).toBe(false);
  });

  it('lỗi 404 model không tồn tại KHÔNG xoay key và KHÔNG đánh dấu hỏng key', () => {
    const err404 = classifyGeminiError(404, '{"error":{"status":"NOT_FOUND","message":"models/gemini-3.5-flash-lite is not found"}}');
    expect(err404.category).toBe('model_not_found');
    expect(err404.shouldRotateKey).toBe(false);
    expect(err404.shouldRetrySameKey).toBe(false);
    expect(err404.cooldownSec).toBe(0);
  });
});

// =============================================================================
// 5. TEST XUẤT FILE EXCEL 51 CỘT & SO SÁNH MODEL (MỤC 10 #5)
// =============================================================================

describe('Xuất file MauNhapLieu 51 cột & So sánh model', () => {
  it('xuất .xls (BIFF8) và .xlsx mở đọc lại đúng 51 cột, 4 dòng tiêu đề, TT liên tục, nhân khẩu cùng hộ liền kề', () => {
    const rowsA = mapExtractedJsonToRows(SAMPLE_EXTRACTED_PHIEU_01, { fallbackKpId: 'KP06' });
    const rowB = createEmptyNormalizedRow();
    rowB.tt = '1';
    rowB.ho_dem = 'Trần Văn';
    rowB.ten = 'Bình';
    rowB.chu_ho_ho_dem = 'Trần Văn';
    rowB.chu_ho_ten = 'Bình';
    rowB.so_phieu = '02';
    rowB.dien_cu_tru = 'Tạm trú';

    // Xáo trộn cố ý các nhân khẩu của 2 hộ để kiểm tra gom hộ liền kề
    const shuffled: ExportRowRecord[] = [
      { phieuId: 'P1', kpId: 'KP06', nguonRunId: 'R1', confirmedAt: '2026-12-03', row: rowsA[0] },
      { phieuId: 'P2', kpId: 'KP06', nguonRunId: 'R2', confirmedAt: '2026-12-03', row: rowB },
      { phieuId: 'P1', kpId: 'KP06', nguonRunId: 'R1', confirmedAt: '2026-12-03', row: rowsA[1] },
      { phieuId: 'P1', kpId: 'KP06', nguonRunId: 'R1', confirmedAt: '2026-12-03', row: rowsA[2] },
      { phieuId: 'P1', kpId: 'KP06', nguonRunId: 'R1', confirmedAt: '2026-12-03', row: rowsA[3] },
    ];

    const wb = buildMauNhapLieuWorkbook({
      records: shuffled,
      columnMapping: DEFAULT_COLUMN_MAPPING,
      namDieuTra: 2026,
    });

    for (const fmt of ['xls', 'xlsx'] as const) {
      const bytes = exportWorkbookToBytes(wb, fmt);
      const readBack = XLSX.read(bytes, { type: 'array' });
      expect(readBack.SheetNames).toContain('MauNhapLieu');
      const aoa = XLSX.utils.sheet_to_json<string[]>(readBack.Sheets['MauNhapLieu'], {
        header: 1,
        defval: '',
      });

      // 4 dòng tiêu đề + 5 dòng nhân khẩu = 9 dòng
      expect(aoa).toHaveLength(9);
      // Đúng 51 cột
      expect(aoa[0]).toHaveLength(51);
      expect(String(aoa[1][0])).toBe('2026');
      expect(String(aoa[1][1])).toBe('TT');

      // TT tự động liên tục 1..5
      const tts = aoa.slice(4).map((r) => String(r[1]));
      expect(tts).toEqual(['1', '2', '3', '4', '5']);

      // 4 người của hộ số phiếu '01' phải nằm liền kề nhau!
      const soPhieus = aoa.slice(4).map((r) => String(r[14]));
      expect(soPhieus).toEqual(['01', '01', '01', '01', '02']);
    }
  });

  it('tính toán bảng so sánh model, chi phí K=60.000 phiếu (giá trống -> null) và xuất CSV', () => {
    const gt = mapExtractedJsonToRows(SAMPLE_EXTRACTED_PHIEU_01, { fallbackKpId: 'KP06' });
    const runs: AiRunResult[] = [
      {
        runId: 'R1',
        phieuId: 'P1',
        model: 'gemini-3.1-flash-lite',
        cheDo: 'free',
        keySlot: 'free1',
        jsonTho: SAMPLE_EXTRACTED_PHIEU_01,
        tokenVao: 2000,
        tokenRa: 500,
        tokenSuyLuan: 100,
        doTreMs: 3000,
        chiPhiUsd: computeRunCostUsd(DEFAULT_AI_CONFIG.models[1], 2000, 500, 100),
        trangThai: 'ok',
        loi: '',
        taoLuc: '2026-12-03T10:00:00Z',
      },
      {
        runId: 'R2',
        phieuId: 'P1',
        model: 'gemini-2.5-flash-lite',
        cheDo: 'free',
        keySlot: 'free2',
        jsonTho: SAMPLE_EXTRACTED_PHIEU_01,
        tokenVao: 2000,
        tokenRa: 500,
        tokenSuyLuan: 0,
        doTreMs: 2000,
        chiPhiUsd: null,
        trangThai: 'ok',
        loi: '',
        taoLuc: '2026-12-03T10:01:00Z',
      },
    ];

    const benchmarks = computeModelBenchmarks({
      runs,
      groundTruthByPhieu: { P1: gt },
      models: DEFAULT_AI_CONFIG.models,
      config: { usdToVnd: 25500, batchDiscountPct: 50 },
      projectedFormsK: 60000,
    });

    const m31 = benchmarks.find((b) => b.modelId === 'gemini-3.1-flash-lite')!;
    const m25 = benchmarks.find((b) => b.modelId === 'gemini-2.5-flash-lite')!;

    expect(m31.perfectFormPct).toBe(100);
    expect(m31.cellErrorPct).toBe(0);
    expect(m31.avgCostUsdPerForm).not.toBeNull();
    expect(m31.projectedBatchCostUsd).toBeCloseTo((m31.projectedCostUsd || 0) * 0.5, 4);

    // Model 2.5 chưa điền giá -> null (UI hiện "—")
    expect(m25.avgCostUsdPerForm).toBeNull();
    expect(m25.projectedCostUsd).toBeNull();

    const csv = benchmarkToCsv(benchmarks, 60000);
    expect(csv).toContain('gemini-3.1-flash-lite');
    expect(csv).toContain('60000');
  });
});
