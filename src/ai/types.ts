export type ApiMode = 'free' | 'paid';
export type DataMode = 'mau' | 'that';
export type KeySlot = 'free1' | 'free2' | 'free3' | 'paid1';
export type PhieuStatus =
  | 'cho_xu_ly'
  | 'dang_xu_ly'
  | 'can_kiem_tra'
  | 'da_xac_nhan'
  | 'loi'
  | 'nhap_tay';

/**
 * Tham số suy luận (thinkingConfig) theo tài liệu Gemini API hiện hành:
 * - Gemini 2.5 (vd gemini-2.5-flash-lite): dùng `thinkingBudget` (số nguyên: 0, -1, >0)
 * - Gemini 3.x (vd gemini-3.1-flash-lite, 3.5, 3.8): dùng `thinkingLevel` ("minimal"|"low"|"medium"|"high")
 * - Tuyệt đối không gửi đồng thời cả 2 tham số.
 * - "default": không gửi thinkingConfig, để model tự dùng mặc định.
 */
export type ThinkingParamType = 'none' | 'thinkingBudget' | 'thinkingLevel';

export interface AiModelConfig {
  id: string; // Model ID gửi lên Gemini API (sửa được)
  label: string; // Nhãn hiển thị
  needsVerification?: boolean; // Đánh dấu [XÁC MINH]
  inputPricePer1M: number | null; // USD / 1M token vào (null => hiển thị "—")
  outputPricePer1M: number | null; // USD / 1M token ra (null => hiển thị "—")
  priceNote?: string;
  thinkingParam: ThinkingParamType;
  thinkingValue: string; // "" = để mặc định của model; với budget: "0"|"1024"|"-1"; với level: "minimal"|"low"|"medium"|"high"
}

export interface PromptVersion {
  version: number;
  updatedAt: string;
  note: string;
  text: string;
}

/**
 * Bảng ánh xạ 51 cột của MauNhapLieu (không hard-code vị trí cột trong logic xuất/map)
 */
export interface ColumnMappingEntry {
  colIndex: number; // 0..50
  excelNumber: string; // Số cột dòng 4 mẫu ("", "1".."49")
  groupHeader: string; // Dòng 1
  headerRow2: string; // Dòng 2
  headerRow3: string; // Dòng 3
  fieldKey: string; // Khóa trường chuẩn hóa trong NormalizedRowFields
  needsVerification?: boolean;
  warningNote?: string;
}

export interface AiConfig {
  namDieuTra: number;
  models: AiModelConfig[];
  usdToVnd: number;
  batchDiscountPct: number; // % giảm giá Batch (mặc định 0)
  freeMinIntervalSec: number; // Giãn cách tối thiểu giữa 2 lần gọi cùng 1 key free (mặc định 6s)
  freeCooldownMinuteSec: number; // Cooldown khi 429 theo phút (mặc định 60s)
  freeDailySoftLimit: number; // Ngưỡng mềm lượt/ngày mỗi key free (mặc định 200)
  autoFallbackToPaid: boolean; // Mặc định false (TẮT)
  paidConcurrency: number; // Giới hạn song song chế độ B (mặc định 2)
  pushToDashboard: boolean; // Cờ bật nút cập nhật tiến độ dashboard (mặc định false)
  systemPrompt: string;
  promptVersions: PromptVersion[];
  columnMapping: ColumnMappingEntry[];
}

export interface KeySlotStatus {
  slot: KeySlot;
  mode: ApiMode;
  propertyName: string;
  configured: boolean;
  last4: string;
  usedToday: number;
  dailySoftLimit: number;
  cooldownUntil: string | null; // ISO timestamp nếu đang cooldown
  cooldownReason: 'minute' | 'daily' | 'auth_error' | null;
  lastCheckedAt?: string | null;
  checkOk?: boolean | null;
  checkMessage?: string | null;
}

export interface ModelCheckResult {
  modelId: string;
  label: string;
  exists: boolean;
  supportsGenerateContent: boolean;
  availableInFree: boolean | null;
  availableInPaid: boolean | null;
  suggestions: string[];
  error?: string;
}

// =============================================================================
// JSON THÔ DO GEMINI TRÍCH XUẤT (MỤC 6)
// =============================================================================

export interface ExtractedStudyItem {
  nam: string;
  lop: string;
  truong: string;
}

export interface ExtractedPerson {
  tt: number;
  ho_ten: string;
  qh: string;
  ngay_sinh: string;
  nu: boolean;
  dt: string;
  tg: string;
  cha_me: string;
  hoc: ExtractedStudyItem[];
  tn: { cap: string; bo_tuc: boolean; nam: string };
  tn_nghe: { bac: string; nam: string };
  xong: { lop: string; nam: string };
  bo: { lop: string; nam: string };
  mu: { hoc_xmc: boolean; cn_bc: boolean; tai_mu: boolean };
  kt: string;
  chuyen: string;
  ghi_chu: string;
  uncertain: string[];
}

export interface ExtractedFormJson {
  dau_phieu: {
    phuong: string;
    kp: string;
    to: string;
    dia_chi: string;
    chu_ho: string;
    so_phieu: string;
    cu_tru: 'thuong_tru' | 'tam_tru' | null | string;
    sdt: string;
  };
  nguoi: ExtractedPerson[];
  ghi_chu_chung: string;
}

// =============================================================================
// DÒNG NHÂN KHẨU CHUẨN HÓA (51 CỘT MAUNHAPLIEU) + KIỂM TRA LỖI
// =============================================================================

export interface NormalizedRowFields {
  thong_bao_loi: string;
  tt: string;
  ho_dem: string;
  ten: string;
  ngay: string;
  thang: string;
  nam_sinh: string;
  nu: string; // "x" | ""
  dan_toc: string;
  ton_giao: string;
  dien_uu_tien: string;
  chu_ho_ho_dem: string;
  chu_ho_ten: string;
  dia_chi: string;
  so_phieu: string;
  dien_cu_tru: string; // "Thường trú" | "Tạm trú" | ""
  tinh_trang_cu_tru: string; // "" | "Vắng" | "Lưu Trú"
  khoi_hoc: string;
  lop_hoc: string;
  khong_su_dung_1: string;
  khong_su_dung_2: string;
  ma_truong: string;
  bac_tn: string;
  bo_tuc: string; // "x" | ""
  nam_tn: string;
  bac_tn_nghe: string;
  so_bang_tn: string;
  nam_tn_nghe: string;
  hoc_xong_lop: string;
  hoc_xong_nam: string;
  bo_hoc_lop: string;
  bo_hoc_nam: string;
  hoc_xmc: string; // Cột 32 [XÁC MINH]
  cn_bc: string; // Cột 33 [XÁC MINH]
  tai_mu: string; // Cột 34 [XÁC MINH]
  kt_van_dong: string;
  kt_nghe_noi: string;
  kt_nhin: string;
  kt_than_kinh: string;
  kt_tri_tue: string;
  kt_hoc_tap: string;
  kt_tu_ky: string;
  kt_khac: string;
  co_chung_nhan_kt: string;
  kha_nang_hoc_tap: string;
  hoan_canh_db: string;
  chi_tiet_hcdb: string;
  qh_chu_ho: string;
  ho_ten_cha_me: string;
  dien_thoai: string;
  ghi_chu: string;
  // Metadata hỗ trợ đối chiếu (không xuất ra 51 cột)
  _rawSchoolName?: string;
  _kpId?: string;
  _uncertainFields?: string[];
  _editedFields?: string[];
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  rowIndex: number;
  field: keyof NormalizedRowFields | string;
  severity: ValidationSeverity;
  code: string;
  message: string;
}

export interface SchoolItem {
  maTruong: string;
  tenTruong: string;
  capHoc: string;
  quanHuyen: string;
}

export interface SchoolMatchSuggestion {
  school: SchoolItem;
  score: number; // 0..1
}

// =============================================================================
// PHIẾU, LẦN CHẠY AI, SO SÁNH MODEL
// =============================================================================

export interface AiPhieu {
  phieuId: string;
  kpId: string;
  cheDoDuLieu: DataMode;
  mat1FileId: string;
  mat2FileId: string;
  trangThai: PhieuStatus;
  taoLuc: string;
  xacNhanLuc: string | null;
  // Metadata tiện lọc trên danh sách
  soPhieu?: string;
  chuHo?: string;
  dienCuTru?: string;
  lastModel?: string;
  lastRunId?: string;
  lastError?: string;
  rowCount?: number;
}

export interface AiRunResult {
  runId: string;
  phieuId: string;
  model: string;
  cheDo: ApiMode;
  keySlot: KeySlot | '';
  jsonTho: ExtractedFormJson | null;
  tokenVao: number;
  tokenRa: number;
  tokenSuyLuan: number;
  doTreMs: number;
  chiPhiUsd: number | null;
  trangThai: 'ok' | 'loi' | 'safety_blocked';
  loi: string;
  httpStatus?: number;
  taoLuc: string;
}

export interface AiPhieuDetail {
  phieu: AiPhieu;
  mat1Base64: string; // data:image/jpeg;base64,... hoặc chuỗi base64
  mat2Base64: string;
  runs: AiRunResult[];
  reviewRows: NormalizedRowFields[]; // Dòng đang đối chiếu hoặc đã xác nhận
  confirmedRows: NormalizedRowFields[]; // Bản chuẩn (AI_Dong) nếu đã xác nhận
}

export interface AiErrorClassification {
  category:
    | 'rate_limit_minute'
    | 'rate_limit_daily'
    | 'bad_request'
    | 'auth_error'
    | 'model_not_found'
    | 'transient_server'
    | 'safety_blocked'
    | 'invalid_json'
    | 'unknown';
  shouldRotateKey: boolean;
  shouldRetrySameKey: boolean;
  markPhieuManual: boolean;
  cooldownSec: number;
  userMessage: string;
}

export interface ModelBenchmarkMetrics {
  modelId: string;
  modelLabel: string;
  totalForms: number;
  evaluatedForms: number; // Số phiếu có bản chuẩn để so
  errorForms: number;
  perfectFormPct: number | null; // % phiếu không cần sửa
  cellErrorPct: number | null; // % ô sai
  fieldGroupAccuracy: {
    hoTen: number | null;
    ngaySinh: number | null;
    gioiTinh: number | null;
    tenTruong: number | null;
    totNghiep: number | null;
    hocXongBoHoc: number | null;
    muChu: number | null;
  };
  avgLatencyMs: number;
  avgTokensIn: number;
  avgTokensOut: number;
  avgTokensThinking: number;
  avgCostUsdPerForm: number | null;
  projectedCostUsd: number | null;
  projectedCostVnd: number | null;
  projectedBatchCostUsd: number | null;
  projectedBatchCostVnd: number | null;
}

export interface ExportRowRecord {
  phieuId: string;
  kpId: string;
  nguonRunId: string;
  confirmedAt: string;
  row: NormalizedRowFields;
}
