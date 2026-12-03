import {
  AiConfig,
  AiModelConfig,
  ColumnMappingEntry,
  ExtractedFormJson,
} from './types';

/**
 * Danh sách model mặc định (Mục 3) — sửa được trong tab Cấu hình, không hard-code vào luồng gọi API.
 * Giá USD / 1 triệu token:
 * - Gemini 3.1 Flash-Lite: 0.25 / 1.50 (giá tạm theo tài liệu)
 * - Gemini 3.8 Flash: 0.75 / 3.75 (giá khuyến mãi có hạn)
 * - Hai model còn lại để trống (null -> hiển thị "—") cho đến khi admin điền.
 */
export const DEFAULT_AI_MODELS: AiModelConfig[] = [
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash-Lite',
    needsVerification: false,
    inputPricePer1M: null,
    outputPricePer1M: null,
    priceNote: 'Chưa điền giá — admin tự cập nhật theo bảng giá chính thức',
    thinkingParam: 'thinkingBudget',
    thinkingValue: '',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    needsVerification: false,
    inputPricePer1M: 0.25,
    outputPricePer1M: 1.5,
    priceNote: 'Giá tạm — đối chiếu bảng giá Google AI',
    thinkingParam: 'thinkingLevel',
    thinkingValue: '',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    needsVerification: true,
    inputPricePer1M: null,
    outputPricePer1M: null,
    priceNote: '[XÁC MINH] ID chưa kiểm chứng — bấm "Kiểm tra model" trước khi chạy',
    thinkingParam: 'thinkingLevel',
    thinkingValue: '',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    needsVerification: true,
    inputPricePer1M: 0.75,
    outputPricePer1M: 3.75,
    priceNote: '[XÁC MINH] ID chưa kiểm chứng; giá khuyến mãi có hạn',
    thinkingParam: 'thinkingLevel',
    thinkingValue: '',
  },
];

export const DEFAULT_SYSTEM_PROMPT = `Bạn đọc ảnh "Phiếu điều tra Phổ cập giáo dục – Xóa mù chữ" viết tay (2 mặt) và trả về JSON đúng schema. Quy tắc:
1. Mỗi người chiếm một khối 5 dòng, khối nào không có họ tên thì bỏ qua hoàn toàn. Đọc cả mặt 1 và mặt 2, giữ đúng thứ tự TT.
2. Không đoán. Chữ không đọc được thì để chuỗi rỗng và ghi tên trường vào uncertain. Chữ đọc được nhưng chưa chắc thì điền giá trị bạn thấy và cũng ghi vào uncertain.
3. Giữ nguyên chính tả, dấu tiếng Việt như viết trên phiếu. Không tự sửa tên, không tự thêm họ.
4. ngay_sinh giữ nguyên dạng viết (ví dụ 1/11/1978, 5.2000 hoặc 2000).
5. nu = true nếu ô "Nữ" có dấu x/tích/đánh dấu; ô trống = false. cu_tru lấy theo ô được đánh dấu ở "Diện cư trú".
6. Cột "Tên lớp đang học" và "Tên trường – huyện đang học" gồm nhiều dòng theo từng năm học; mỗi dòng có dữ liệu thì thêm một phần tử vào hoc. Dòng chỉ có mẫu in sẵn "20 - 20" thì bỏ qua.
7. Các cột Tốt nghiệp (cấp học, bổ túc, năm học; TN nghề: bậc, năm học), Học xong (lớp, năm), Bỏ học (lớp, năm), Mù chữ (Học XMC, CN BC, Tái mù chữ), Khuyết tật, Chuyển đến/đi/chết, Ghi chú đọc theo đúng cột trên phiếu, không suy luận từ cột khác.
8. Chỉ trả JSON, không giải thích.`;

/**
 * 51 cột chính xác từ sheet `MauNhapLieu` của file `nhap_phieudieutra_-_tân_thuận.xls`.
 * Lưu trong AI_Config để admin có thể sửa ánh xạ mà không hard-code vị trí cột.
 * Lưu ý [XÁC MINH] cột 32–34: tạm ánh xạ hoc_xmc -> cột 32, cn_bc -> cột 33, tai_mu -> cột 34.
 */
export const DEFAULT_COLUMN_MAPPING: ColumnMappingEntry[] = [
  { colIndex: 0, excelNumber: '', groupHeader: 'Năm điều tra', headerRow2: '2026', headerRow3: 'Thông báo lỗi', fieldKey: 'thong_bao_loi' },
  { colIndex: 1, excelNumber: '1', groupHeader: 'Thông tin đối tượng', headerRow2: 'TT', headerRow3: '', fieldKey: 'tt' },
  { colIndex: 2, excelNumber: '2', groupHeader: '', headerRow2: 'Họ đệm', headerRow3: '', fieldKey: 'ho_dem' },
  { colIndex: 3, excelNumber: '3', groupHeader: '', headerRow2: 'Tên', headerRow3: '', fieldKey: 'ten' },
  { colIndex: 4, excelNumber: '4', groupHeader: '', headerRow2: 'Ngày', headerRow3: '', fieldKey: 'ngay' },
  { colIndex: 5, excelNumber: '5', groupHeader: '', headerRow2: 'Tháng', headerRow3: '', fieldKey: 'thang' },
  { colIndex: 6, excelNumber: '6', groupHeader: '', headerRow2: 'Năm sinh', headerRow3: '', fieldKey: 'nam_sinh' },
  { colIndex: 7, excelNumber: '7', groupHeader: '', headerRow2: 'Nữ', headerRow3: '', fieldKey: 'nu' },
  { colIndex: 8, excelNumber: '8', groupHeader: '', headerRow2: 'Dân\ntộc', headerRow3: '', fieldKey: 'dan_toc' },
  { colIndex: 9, excelNumber: '9', groupHeader: '', headerRow2: 'Tôn\ngiáo', headerRow3: '', fieldKey: 'ton_giao' },
  { colIndex: 10, excelNumber: '10', groupHeader: '', headerRow2: 'Diện ưu tiên', headerRow3: '', fieldKey: 'dien_uu_tien' },
  { colIndex: 11, excelNumber: '11', groupHeader: 'Thông tin nơi đang ở', headerRow2: 'Chủ hộ', headerRow3: 'Họ đệm', fieldKey: 'chu_ho_ho_dem' },
  { colIndex: 12, excelNumber: '12', groupHeader: '', headerRow2: '', headerRow3: 'Tên', fieldKey: 'chu_ho_ten' },
  { colIndex: 13, excelNumber: '13', groupHeader: '', headerRow2: 'Địa chỉ: Số nhà, tên đường, tổ (nếu có)', headerRow3: '', fieldKey: 'dia_chi' },
  { colIndex: 14, excelNumber: '14', groupHeader: '', headerRow2: 'Số\nphiếu', headerRow3: '', fieldKey: 'so_phieu' },
  { colIndex: 15, excelNumber: '15', groupHeader: '', headerRow2: 'Diện cư trú', headerRow3: '', fieldKey: 'dien_cu_tru' },
  { colIndex: 16, excelNumber: '16', groupHeader: '', headerRow2: 'Tình trạng cư trú', headerRow3: '', fieldKey: 'tinh_trang_cu_tru' },
  { colIndex: 17, excelNumber: '17', groupHeader: 'Thông tin học tập', headerRow2: 'Khối học', headerRow3: '', fieldKey: 'khoi_hoc' },
  { colIndex: 18, excelNumber: '18', groupHeader: '', headerRow2: 'Lớp học', headerRow3: '', fieldKey: 'lop_hoc' },
  { colIndex: 19, excelNumber: '19', groupHeader: '', headerRow2: 'Không sử dụng', headerRow3: '', fieldKey: 'khong_su_dung_1' },
  { colIndex: 20, excelNumber: '20', groupHeader: '', headerRow2: 'Không sử dụng', headerRow3: '', fieldKey: 'khong_su_dung_2' },
  { colIndex: 21, excelNumber: '21', groupHeader: '', headerRow2: 'Mã Trường', headerRow3: '', fieldKey: 'ma_truong' },
  { colIndex: 22, excelNumber: '22', groupHeader: '', headerRow2: 'Bậc tốt nghiệp', headerRow3: '', fieldKey: 'bac_tn' },
  { colIndex: 23, excelNumber: '23', groupHeader: '', headerRow2: 'Bổ túc', headerRow3: '', fieldKey: 'bo_tuc' },
  { colIndex: 24, excelNumber: '24', groupHeader: '', headerRow2: 'Năm tốt nghiệp', headerRow3: '', fieldKey: 'nam_tn' },
  { colIndex: 25, excelNumber: '25', groupHeader: '', headerRow2: 'Bậc TN Nghề', headerRow3: '', fieldKey: 'bac_tn_nghe' },
  { colIndex: 26, excelNumber: '25', groupHeader: '', headerRow2: 'Số bằng \ntốt nghiệp', headerRow3: '', fieldKey: 'so_bang_tn' },
  { colIndex: 27, excelNumber: '26', groupHeader: '', headerRow2: 'Năm TN nghề', headerRow3: '', fieldKey: 'nam_tn_nghe' },
  { colIndex: 28, excelNumber: '27', groupHeader: '', headerRow2: 'Học xong', headerRow3: 'Lớp', fieldKey: 'hoc_xong_lop' },
  { colIndex: 29, excelNumber: '28', groupHeader: '', headerRow2: '', headerRow3: 'Năm', fieldKey: 'hoc_xong_nam' },
  { colIndex: 30, excelNumber: '29', groupHeader: '', headerRow2: 'Bỏ học', headerRow3: 'Lớp', fieldKey: 'bo_hoc_lop' },
  { colIndex: 31, excelNumber: '30', groupHeader: '', headerRow2: '', headerRow3: 'Năm', fieldKey: 'bo_hoc_nam' },
  {
    colIndex: 32,
    excelNumber: '31',
    groupHeader: 'Xóa mù chữ',
    headerRow2: 'Đang học lớp',
    headerRow3: '',
    fieldKey: 'hoc_xmc',
    needsVerification: true,
    warningNote:
      '[XÁC MINH] HuongDan ghi cột 32 là Tái mù chữ / Học XMC (x), còn tiêu đề MauNhapLieu ghi "Đang học lớp". Tạm ánh xạ hoc_xmc → cột 32.',
  },
  {
    colIndex: 33,
    excelNumber: '32',
    groupHeader: '',
    headerRow2: 'Hoàn thành lớp',
    headerRow3: '',
    fieldKey: 'cn_bc',
    needsVerification: true,
    warningNote:
      '[XÁC MINH] Tiêu đề MauNhapLieu ghi "Hoàn thành lớp" khác HuongDan. Tạm ánh xạ cn_bc → cột 33.',
  },
  {
    colIndex: 34,
    excelNumber: '33',
    groupHeader: '',
    headerRow2: 'Tái mù chữ mức',
    headerRow3: '',
    fieldKey: 'tai_mu',
    needsVerification: true,
    warningNote:
      '[XÁC MINH] Tiêu đề MauNhapLieu ghi "Tái mù chữ mức" khác HuongDan. Tạm ánh xạ tai_mu → cột 34.',
  },
  { colIndex: 35, excelNumber: '34', groupHeader: 'Khuyết tật', headerRow2: 'Khuyết tật vận động', headerRow3: '', fieldKey: 'kt_van_dong' },
  { colIndex: 36, excelNumber: '35', groupHeader: '', headerRow2: 'Khuyết tật nghe, nói', headerRow3: '', fieldKey: 'kt_nghe_noi' },
  { colIndex: 37, excelNumber: '36', groupHeader: '', headerRow2: 'Khuyết tật nhìn', headerRow3: '', fieldKey: 'kt_nhin' },
  { colIndex: 38, excelNumber: '37', groupHeader: '', headerRow2: 'Khuyết tật thần kinh, tâm thần', headerRow3: '', fieldKey: 'kt_than_kinh' },
  { colIndex: 39, excelNumber: '38', groupHeader: '', headerRow2: 'Khuyết tật trí tuệ', headerRow3: '', fieldKey: 'kt_tri_tue' },
  { colIndex: 40, excelNumber: '39', groupHeader: '', headerRow2: 'Khuyết tật học tập', headerRow3: '', fieldKey: 'kt_hoc_tap' },
  { colIndex: 41, excelNumber: '40', groupHeader: '', headerRow2: 'Tự kỷ', headerRow3: '', fieldKey: 'kt_tu_ky' },
  { colIndex: 42, excelNumber: '41', groupHeader: '', headerRow2: 'Khuyết tật khác', headerRow3: '', fieldKey: 'kt_khac' },
  { colIndex: 43, excelNumber: '42', groupHeader: '', headerRow2: 'Có chứng nhận khuyết tật', headerRow3: '', fieldKey: 'co_chung_nhan_kt' },
  { colIndex: 44, excelNumber: '43', groupHeader: '', headerRow2: 'Khả năng học tập', headerRow3: '', fieldKey: 'kha_nang_hoc_tap' },
  { colIndex: 45, excelNumber: '44', groupHeader: 'Hoàn cảnh', headerRow2: 'Hoàn cảnh đặc biệt', headerRow3: '', fieldKey: 'hoan_canh_db' },
  { colIndex: 46, excelNumber: '45', groupHeader: '', headerRow2: 'Chi tiết hoàn cảnh đặt biệt', headerRow3: '', fieldKey: 'chi_tiet_hcdb' },
  { colIndex: 47, excelNumber: '46', groupHeader: 'Thông tin liên lạc', headerRow2: 'Quan hệ với chủ hộ', headerRow3: '', fieldKey: 'qh_chu_ho' },
  { colIndex: 48, excelNumber: '47', groupHeader: '', headerRow2: 'Họ tên Cha hoặc Mẹ', headerRow3: '', fieldKey: 'ho_ten_cha_me' },
  { colIndex: 49, excelNumber: '48', groupHeader: '', headerRow2: 'Điện thoại', headerRow3: '', fieldKey: 'dien_thoai' },
  { colIndex: 50, excelNumber: '49', groupHeader: '', headerRow2: 'Ghi chú', headerRow3: '', fieldKey: 'ghi_chu' },
];

export const DEFAULT_AI_CONFIG: AiConfig = {
  namDieuTra: 2026,
  models: DEFAULT_AI_MODELS.map((m) => ({ ...m })),
  usdToVnd: 25500,
  batchDiscountPct: 0,
  freeMinIntervalSec: 6,
  freeCooldownMinuteSec: 60,
  freeDailySoftLimit: 200,
  autoFallbackToPaid: false,
  paidConcurrency: 2,
  pushToDashboard: false,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  promptVersions: [
    {
      version: 1,
      updatedAt: '2026-12-03T00:00:00+07:00',
      note: 'Phiên bản mặc định theo đặc tả mục 6',
      text: DEFAULT_SYSTEM_PROMPT,
    },
  ],
  columnMapping: DEFAULT_COLUMN_MAPPING.map((c) => ({ ...c })),
};

// =============================================================================
// DANH MỤC HỢP LỆ TRÍCH TỪ SHEET `DuLieu` CỦA `nhap_phieudieutra_-_tân_thuận.xls`
// =============================================================================

export const DS_TON_GIAO: string[] = [
  'Tịnh độ cư sĩ Phật hội Việt Nam',
  'Đạo Bửu Sơn Kỳ Hương',
  'Bà-la-môn',
  "Baha'i",
  'Cao Đài',
  'Công Giáo',
  'Hồi Giáo',
  'Minh Lý Đạo',
  'Minh Sư Đạo',
  'Phật Giáo',
  'Phật Giáo Hòa Hảo',
  'Tin Lành',
  'Đạo Tứ Ân Hiếu Nghĩa',
  'Không',
];

export const DS_DAN_TOC: string[] = [
  'Kinh', 'Tày', 'Thái', 'Hoa', 'Khmer', 'Mường', 'Nùng', 'Hmông', 'Dao',
  'Gia-Rai', 'Ngái', 'Ê-đê', 'Ba-Na', 'Xơ-Đăng', 'Xơ-Ðăng', 'Sán Chay',
  'Cơ-Ho', 'Chăm', 'Sán Dìu', 'Hrê', 'Mnông', 'Ra-Glai', 'Xtiêng',
  'Bru-Vân Kiều', 'Thổ', 'Giáy', 'Cơ-Tu', 'Gié-Triêng', 'Mạ', 'Khơ-mú',
  'Co', 'Ta-ôi', 'Chơ-Ro', 'Kháng', 'Xinh-Mun', 'Hà Nhì', 'Chu-ru', 'Lào',
  'La Chi', 'La Ha', 'Phù Lá', 'La Hủ', 'Lự', 'Lô Lô', 'Chứt', 'Mảng',
  'Pà Thẻn', 'Cơ Lao', 'Cống', 'Bố Y', 'Si La', 'Pu Péo', 'Brâu', 'Ơ Đu',
  'Ơ Ðu', 'Rơ-măm', 'Cao Lan', 'Sán Chỉ', 'Ngạn', 'Người nước ngoài',
];

export const DS_DIEN_CU_TRU: string[] = ['Thường trú', 'Tạm trú'];

export const DS_TINH_TRANG_CU_TRU: string[] = ['', 'Vắng', 'Lưu Trú'];

export const DS_DIEN_UU_TIEN: string[] = [
  'Con liệt sĩ',
  'Con thương binh nặng 1/4',
  'Con thương binh 2/4',
  'Con thương binh 3/4',
  'Con thương binh 4/4',
  'Mồ côi cha mẹ',
  'Hộ nghèo',
  'Hộ cận nghèo',
  'Kinh vùng cao',
  'Con dân tộc vùng cao',
  'Con dân tộc vùng thấp',
  'Bị chất độc da cam',
  'Con bệnh binh 1/4',
  'Con bệnh binh 2/4',
  'Con bệnh binh 3/4',
  'Con bệnh binh 4/4',
  'Bộ đội xuất ngũ',
];

export const DS_KHOI_HOC: string[] = [
  '3-12 tháng', '13-24 tháng', '25-36 tháng', '3-4 tuổi', '4-5 tuổi', '5-6 tuổi',
  'Bột', 'Cơm', 'Mầm', 'Chồi', 'Lá',
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12',
  'TDN1', 'TDN2', 'TDN3', 'TDN3.5', 'TDN4',
  'THCN1', 'THCN2', 'THCN3', 'THCN3.5', 'THCN4',
  'SV1', 'SV2', 'SV3', 'SV4', 'SV5', 'SV6', 'SV7',
];

export const DS_BAC_TN: string[] = ['MN', 'TH', 'THCS', 'THPT'];

export const DS_BAC_TN_NGHE: string[] = [
  'TDN',
  'THCN',
  'Cao Đẳng',
  'Đại Học',
  'Thạc Sĩ',
  'Tiến Sĩ',
];

export const DS_HOAN_CANH_DB: string[] = ['Chuyển đi', 'Chuyển đến', 'Chết'];

/**
 * Dữ liệu mẫu kiểm thử từ `phieudieutra_2_mat.xls` (Mục 10 #1)
 */
export const SAMPLE_EXTRACTED_PHIEU_01: ExtractedFormJson = {
  dau_phieu: {
    phuong: 'TÂN THUẬN',
    kp: '06',
    to: '',
    dia_chi: '98/15 Bùi Văn Ba',
    chu_ho: 'NGUYỄN VĂN A',
    so_phieu: '01',
    cu_tru: 'thuong_tru',
    sdt: '0901234567',
  },
  nguoi: [
    {
      tt: 1,
      ho_ten: 'NGUYỄN VĂN A',
      qh: 'CHỦ HỘ',
      ngay_sinh: '1/11/1978',
      nu: false,
      dt: 'Kinh',
      tg: 'Không',
      cha_me: '',
      hoc: [],
      tn: { cap: 'THPT', bo_tuc: false, nam: '1996' },
      tn_nghe: { bac: '', nam: '' },
      xong: { lop: '', nam: '' },
      bo: { lop: '', nam: '' },
      mu: { hoc_xmc: false, cn_bc: false, tai_mu: false },
      kt: '',
      chuyen: '',
      ghi_chu: '',
      uncertain: [],
    },
    {
      tt: 2,
      ho_ten: 'NGUYỄN THỊ B',
      qh: 'VỢ',
      ngay_sinh: '12/3/1979',
      nu: true,
      dt: 'Kinh',
      tg: 'Không',
      cha_me: '',
      hoc: [],
      tn: { cap: 'THCS', bo_tuc: false, nam: '1994' },
      tn_nghe: { bac: '', nam: '' },
      xong: { lop: '', nam: '' },
      bo: { lop: '', nam: '' },
      mu: { hoc_xmc: false, cn_bc: false, tai_mu: false },
      kt: '',
      chuyen: '',
      ghi_chu: '',
      uncertain: [],
    },
    {
      tt: 3,
      ho_ten: 'NGUYỄN VĂN TÚ',
      qh: 'CON',
      ngay_sinh: '11/9/2020',
      nu: false,
      dt: 'Kinh',
      tg: 'Không',
      cha_me: '',
      hoc: [{ nam: '2026-2027', lop: '1', truong: 'ĐẶNG THÙY TRÂM' }],
      tn: { cap: '', bo_tuc: false, nam: '' },
      tn_nghe: { bac: '', nam: '' },
      xong: { lop: '', nam: '' },
      bo: { lop: '', nam: '' },
      mu: { hoc_xmc: false, cn_bc: false, tai_mu: false },
      kt: '',
      chuyen: '',
      ghi_chu: '',
      uncertain: ['hoc[0].truong'],
    },
    {
      tt: 4,
      ho_ten: 'NGUYỄN THỊ CÚC',
      qh: 'CON',
      ngay_sinh: '8/9/2011',
      nu: true,
      dt: 'Kinh',
      tg: 'Không',
      cha_me: '',
      hoc: [],
      tn: { cap: 'THCS', bo_tuc: false, nam: '2025' },
      tn_nghe: { bac: '', nam: '' },
      xong: { lop: '', nam: '' },
      bo: { lop: '9', nam: '2026' },
      mu: { hoc_xmc: false, cn_bc: false, tai_mu: false },
      kt: '',
      chuyen: '',
      ghi_chu: '',
      uncertain: ['bo.lop'],
    },
  ],
  ghi_chu_chung: '',
};

/**
 * Danh sách tất cả khóa trường có thể chọn trong bảng ánh xạ 51 cột
 */
export const ALL_NORMALIZED_FIELD_KEYS: Array<{ key: string; label: string }> = [
  { key: 'thong_bao_loi', label: 'Thông báo lỗi (Cột A)' },
  { key: 'tt', label: 'TT' },
  { key: 'ho_dem', label: 'Họ đệm' },
  { key: 'ten', label: 'Tên' },
  { key: 'ngay', label: 'Ngày sinh' },
  { key: 'thang', label: 'Tháng sinh' },
  { key: 'nam_sinh', label: 'Năm sinh' },
  { key: 'nu', label: 'Nữ (x)' },
  { key: 'dan_toc', label: 'Dân tộc' },
  { key: 'ton_giao', label: 'Tôn giáo' },
  { key: 'dien_uu_tien', label: 'Diện ưu tiên' },
  { key: 'chu_ho_ho_dem', label: 'Chủ hộ - Họ đệm' },
  { key: 'chu_ho_ten', label: 'Chủ hộ - Tên' },
  { key: 'dia_chi', label: 'Địa chỉ' },
  { key: 'so_phieu', label: 'Số phiếu' },
  { key: 'dien_cu_tru', label: 'Diện cư trú' },
  { key: 'tinh_trang_cu_tru', label: 'Tình trạng cư trú' },
  { key: 'khoi_hoc', label: 'Khối học' },
  { key: 'lop_hoc', label: 'Lớp học' },
  { key: 'khong_su_dung_1', label: 'Không sử dụng (19)' },
  { key: 'khong_su_dung_2', label: 'Không sử dụng (20)' },
  { key: 'ma_truong', label: 'Mã trường' },
  { key: 'bac_tn', label: 'Bậc tốt nghiệp' },
  { key: 'bo_tuc', label: 'Bổ túc (x)' },
  { key: 'nam_tn', label: 'Năm tốt nghiệp' },
  { key: 'bac_tn_nghe', label: 'Bậc TN nghề' },
  { key: 'so_bang_tn', label: 'Số bằng tốt nghiệp' },
  { key: 'nam_tn_nghe', label: 'Năm TN nghề' },
  { key: 'hoc_xong_lop', label: 'Học xong - Lớp' },
  { key: 'hoc_xong_nam', label: 'Học xong - Năm' },
  { key: 'bo_hoc_lop', label: 'Bỏ học - Lớp' },
  { key: 'bo_hoc_nam', label: 'Bỏ học - Năm' },
  { key: 'hoc_xmc', label: 'Học XMC (x) [XÁC MINH]' },
  { key: 'cn_bc', label: 'Công nhận biết chữ (x) [XÁC MINH]' },
  { key: 'tai_mu', label: 'Tái mù chữ (x) [XÁC MINH]' },
  { key: 'kt_van_dong', label: 'KT vận động' },
  { key: 'kt_nghe_noi', label: 'KT nghe, nói' },
  { key: 'kt_nhin', label: 'KT nhìn' },
  { key: 'kt_than_kinh', label: 'KT thần kinh, tâm thần' },
  { key: 'kt_tri_tue', label: 'KT trí tuệ' },
  { key: 'kt_hoc_tap', label: 'KT học tập' },
  { key: 'kt_tu_ky', label: 'Tự kỷ' },
  { key: 'kt_khac', label: 'KT khác' },
  { key: 'co_chung_nhan_kt', label: 'Có chứng nhận KT' },
  { key: 'kha_nang_hoc_tap', label: 'Khả năng học tập' },
  { key: 'hoan_canh_db', label: 'Hoàn cảnh đặc biệt' },
  { key: 'chi_tiet_hcdb', label: 'Chi tiết HCĐB' },
  { key: 'qh_chu_ho', label: 'Quan hệ với chủ hộ' },
  { key: 'ho_ten_cha_me', label: 'Họ tên Cha hoặc Mẹ' },
  { key: 'dien_thoai', label: 'Điện thoại' },
  { key: 'ghi_chu', label: 'Ghi chú' },
];
