import { getApiUrl } from '../services/api';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_COLUMN_MAPPING,
  SAMPLE_EXTRACTED_PHIEU_01,
} from './constants';
import { computeRunCostUsd } from './benchmark';
import { generateSamplePhieuCanvasImage } from './imageUtils';
import { cells51ToRow, mapExtractedJsonToRows, rowTo51Cells } from './normalizer';
import {
  AiConfig,
  AiPhieu,
  AiPhieuDetail,
  AiRunResult,
  ApiMode,
  DataMode,
  ExportRowRecord,
  ExtractedFormJson,
  KeySlot,
  KeySlotStatus,
  ModelCheckResult,
  NormalizedRowFields,
  PhieuStatus,
  SchoolItem,
} from './types';

interface BaseRes {
  ok: boolean;
  code?: string;
  error?: string;
  message?: string;
}

async function postAiApi<T extends BaseRes>(
  pin: string,
  action: string,
  extra: Record<string, unknown> = {}
): Promise<T> {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    return {
      ok: false,
      error: 'Chưa cấu hình VITE_API_URL. Hãy thêm URL Web App Apps Script vào .env hoặc bật ?demo=1.',
    } as T;
  }
  try {
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, pin, ...extra }),
    });
    if (!resp.ok) {
      return { ok: false, error: `Lỗi HTTP ${resp.status} từ Apps Script.` } as T;
    }
    return (await resp.json()) as T;
  } catch {
    return {
      ok: false,
      error: 'Không thể kết nối máy chủ Apps Script. Kiểm tra mạng và thử lại.',
    } as T;
  }
}

function mergeConfigWithDefaults(raw?: Partial<AiConfig> | null): AiConfig {
  const base = structuredClone(DEFAULT_AI_CONFIG);
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    models: Array.isArray(raw.models) && raw.models.length > 0 ? raw.models : base.models,
    promptVersions:
      Array.isArray(raw.promptVersions) && raw.promptVersions.length > 0
        ? raw.promptVersions
        : base.promptVersions,
    columnMapping:
      Array.isArray(raw.columnMapping) && raw.columnMapping.length === 51
        ? raw.columnMapping
        : DEFAULT_COLUMN_MAPPING.map((c) => ({ ...c })),
  };
}

// =============================================================================
// IN-MEMORY DEMO STORE (CHỈ KÍCH HOẠT KHI ?demo=1)
// =============================================================================

interface DemoStore {
  config: AiConfig;
  keys: KeySlotStatus[];
  rrIndex: number;
  schools: SchoolItem[];
  phieus: AiPhieu[];
  images: Record<string, { mat1: string; mat2: string }>;
  runs: AiRunResult[];
  reviewRows: Record<string, NormalizedRowFields[]>;
  confirmedRows: Record<string, { nguonRunId: string; kpId: string; confirmedAt: string; rows: NormalizedRowFields[] }>;
}

let demoStoreInstance: DemoStore | null = null;

function createDemoStore(): DemoStore {
  const config = structuredClone(DEFAULT_AI_CONFIG);
  const now = new Date().toISOString();

  // Mẫu trường tại Phường Tân Thuận (để test so khớp tên trường "ĐẶNG THÙY TRÂM")
  const schools: SchoolItem[] = [
    { maTruong: '79778001', tenTruong: 'Trường Tiểu học Đặng Thùy Trâm', capHoc: 'TH', quanHuyen: 'Quận 7' },
    { maTruong: '79778002', tenTruong: 'Trường Tiểu học Tân Thuận', capHoc: 'TH', quanHuyen: 'Quận 7' },
    { maTruong: '79778003', tenTruong: 'Trường THCS Huỳnh Tấn Phát', capHoc: 'THCS', quanHuyen: 'Quận 7' },
    { maTruong: '79778004', tenTruong: 'Trường THPT Tân Phong', capHoc: 'THPT', quanHuyen: 'Quận 7' },
    { maTruong: '79778005', tenTruong: 'Trường Mầm non Tân Thuận Đông', capHoc: 'MN', quanHuyen: 'Quận 7' },
  ];

  // Phiếu mẫu #1 lấy đúng từ phieudieutra_2_mat.xls (4 nhân khẩu)
  const sampleRows01 = mapExtractedJsonToRows(SAMPLE_EXTRACTED_PHIEU_01, {
    fallbackKpId: 'KP06',
    schools,
  });

  // Biến thể nhẹ của model 2.5 Flash-Lite để màn hình So sánh model thể hiện chênh lệch thực tế
  const sample25Json: ExtractedFormJson = structuredClone(SAMPLE_EXTRACTED_PHIEU_01);
  sample25Json.nguoi[2].hoc[0].truong = 'ĐẶNG THÙY TRÂN'; // 1 lỗi chính tả nhẹ tên trường
  sample25Json.nguoi[3].bo.nam = '2025'; // 1 lỗi năm bỏ học

  const img1 = generateSamplePhieuCanvasImage(1);
  const img2 = generateSamplePhieuCanvasImage(2);

  // Phiếu mẫu #2 đã xác nhận (để Tab Xuất file và Tab So sánh model có sẵn dữ liệu xem ngay)
  const sample02Json: ExtractedFormJson = {
    dau_phieu: {
      phuong: 'TÂN THUẬN',
      kp: '02',
      to: '3',
      dia_chi: '142 Huỳnh Tấn Phát',
      chu_ho: 'TRẦN VĂN HÙNG',
      so_phieu: '02',
      cu_tru: 'tam_tru',
      sdt: '0912345678',
    },
    nguoi: [
      {
        tt: 1,
        ho_ten: 'TRẦN VĂN HÙNG',
        qh: 'CHỦ HỘ',
        ngay_sinh: '15/5/1985',
        nu: false,
        dt: 'Kinh',
        tg: 'Không',
        cha_me: '',
        hoc: [],
        tn: { cap: 'THPT', bo_tuc: false, nam: '2003' },
        tn_nghe: { bac: 'TDN', nam: '2005' },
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
        ho_ten: 'TRẦN NGỌC LAN',
        qh: 'CON',
        ngay_sinh: '20/8/2019',
        nu: true,
        dt: 'Kinh',
        tg: 'Không',
        cha_me: 'Trần Văn Hùng',
        hoc: [{ nam: '2026-2027', lop: '2', truong: 'Tân Thuận' }],
        tn: { cap: 'MN', bo_tuc: false, nam: '2025' },
        tn_nghe: { bac: '', nam: '' },
        xong: { lop: '', nam: '' },
        bo: { lop: '', nam: '' },
        mu: { hoc_xmc: false, cn_bc: false, tai_mu: false },
        kt: '',
        chuyen: '',
        ghi_chu: '',
        uncertain: [],
      },
    ],
    ghi_chu_chung: '',
  };
  const sampleRows02 = mapExtractedJsonToRows(sample02Json, { fallbackKpId: 'KP02', schools });

  const model31 = config.models.find((m) => m.id === 'gemini-3.1-flash-lite');

  const runs: AiRunResult[] = [
    {
      runId: 'R_DEMO_01_31',
      phieuId: 'P_SAMPLE_01',
      model: 'gemini-3.1-flash-lite',
      cheDo: 'free',
      keySlot: 'free1',
      jsonTho: SAMPLE_EXTRACTED_PHIEU_01,
      tokenVao: 1840,
      tokenRa: 540,
      tokenSuyLuan: 120,
      doTreMs: 3120,
      chiPhiUsd: computeRunCostUsd(model31, 1840, 540, 120),
      trangThai: 'ok',
      loi: '',
      taoLuc: now,
    },
    {
      runId: 'R_DEMO_01_25',
      phieuId: 'P_SAMPLE_01',
      model: 'gemini-2.5-flash-lite',
      cheDo: 'free',
      keySlot: 'free2',
      jsonTho: sample25Json,
      tokenVao: 1790,
      tokenRa: 525,
      tokenSuyLuan: 0,
      doTreMs: 2280,
      chiPhiUsd: null,
      trangThai: 'ok',
      loi: '',
      taoLuc: now,
    },
    {
      runId: 'R_DEMO_02_31',
      phieuId: 'P_SAMPLE_02',
      model: 'gemini-3.1-flash-lite',
      cheDo: 'free',
      keySlot: 'free3',
      jsonTho: sample02Json,
      tokenVao: 1650,
      tokenRa: 390,
      tokenSuyLuan: 95,
      doTreMs: 2890,
      chiPhiUsd: computeRunCostUsd(model31, 1650, 390, 95),
      trangThai: 'ok',
      loi: '',
      taoLuc: now,
    },
    {
      runId: 'R_DEMO_02_25',
      phieuId: 'P_SAMPLE_02',
      model: 'gemini-2.5-flash-lite',
      cheDo: 'free',
      keySlot: 'free1',
      jsonTho: sample02Json,
      tokenVao: 1620,
      tokenRa: 380,
      tokenSuyLuan: 0,
      doTreMs: 2050,
      chiPhiUsd: null,
      trangThai: 'ok',
      loi: '',
      taoLuc: now,
    },
  ];

  const phieus: AiPhieu[] = [
    {
      phieuId: 'P_SAMPLE_01',
      kpId: 'KP06',
      cheDoDuLieu: 'mau',
      mat1FileId: 'demo_mat1_01',
      mat2FileId: 'demo_mat2_01',
      trangThai: 'can_kiem_tra',
      taoLuc: now,
      xacNhanLuc: null,
      soPhieu: '01',
      chuHo: 'NGUYỄN VĂN A',
      dienCuTru: 'Thường trú',
      lastModel: 'gemini-3.1-flash-lite',
      lastRunId: 'R_DEMO_01_31',
      rowCount: sampleRows01.length,
    },
    {
      phieuId: 'P_SAMPLE_02',
      kpId: 'KP02',
      cheDoDuLieu: 'mau',
      mat1FileId: 'demo_mat1_02',
      mat2FileId: 'demo_mat2_02',
      trangThai: 'da_xac_nhan',
      taoLuc: now,
      xacNhanLuc: now,
      soPhieu: '02',
      chuHo: 'TRẦN VĂN HÙNG',
      dienCuTru: 'Tạm trú',
      lastModel: 'gemini-3.1-flash-lite',
      lastRunId: 'R_DEMO_02_31',
      rowCount: sampleRows02.length,
    },
  ];

  return {
    config,
    keys: [
      { slot: 'free1', mode: 'free', propertyName: 'GEMINI_FREE_1', configured: true, last4: 'D1A9', usedToday: 2, dailySoftLimit: 200, cooldownUntil: null, cooldownReason: null, checkOk: true, checkMessage: 'Mô phỏng hoạt động tốt' },
      { slot: 'free2', mode: 'free', propertyName: 'GEMINI_FREE_2', configured: true, last4: 'F4C2', usedToday: 1, dailySoftLimit: 200, cooldownUntil: null, cooldownReason: null, checkOk: true, checkMessage: 'Mô phỏng hoạt động tốt' },
      { slot: 'free3', mode: 'free', propertyName: 'GEMINI_FREE_3', configured: true, last4: 'K8E7', usedToday: 1, dailySoftLimit: 200, cooldownUntil: null, cooldownReason: null, checkOk: true, checkMessage: 'Mô phỏng hoạt động tốt' },
      { slot: 'paid1', mode: 'paid', propertyName: 'GEMINI_PAID_1', configured: true, last4: 'P9Z1', usedToday: 0, dailySoftLimit: 0, cooldownUntil: null, cooldownReason: null, checkOk: true, checkMessage: 'Mô phỏng gói trả phí' },
    ],
    rrIndex: 0,
    schools,
    phieus,
    images: {
      P_SAMPLE_01: { mat1: img1, mat2: img2 },
      P_SAMPLE_02: { mat1: img1, mat2: img2 },
    },
    runs,
    reviewRows: {
      P_SAMPLE_01: sampleRows01,
      P_SAMPLE_02: sampleRows02,
    },
    confirmedRows: {
      P_SAMPLE_02: {
        nguonRunId: 'R_DEMO_02_31',
        kpId: 'KP02',
        confirmedAt: now,
        rows: sampleRows02,
      },
    },
  };
}

function getDemoStore(): DemoStore {
  if (!demoStoreInstance) {
    demoStoreInstance = createDemoStore();
  }
  return demoStoreInstance;
}

// =============================================================================
// PUBLIC AI CLIENT API
// =============================================================================

export async function aiGetConfig(pin: string, isDemo: boolean): Promise<{
  ok: boolean;
  config?: AiConfig;
  keys?: KeySlotStatus[];
  schools?: SchoolItem[];
  error?: string;
}> {
  if (isDemo) {
    const store = getDemoStore();
    return {
      ok: true,
      config: structuredClone(store.config),
      keys: structuredClone(store.keys),
      schools: structuredClone(store.schools),
    };
  }
  const res = await postAiApi<{
    ok: boolean;
    config?: Partial<AiConfig>;
    keys?: KeySlotStatus[];
    schools?: SchoolItem[];
    error?: string;
  }>(pin, 'aiGetConfig');
  if (!res.ok) return res as { ok: boolean; error?: string };
  return {
    ok: true,
    config: mergeConfigWithDefaults(res.config),
    keys: res.keys || [],
    schools: res.schools || [],
  };
}

export async function aiSaveConfig(
  pin: string,
  config: AiConfig,
  isDemo: boolean
): Promise<{ ok: boolean; config?: AiConfig; keys?: KeySlotStatus[]; message?: string; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    store.config = structuredClone(config);
    store.keys = store.keys.map((k) =>
      k.mode === 'free' ? { ...k, dailySoftLimit: config.freeDailySoftLimit } : k
    );
    return {
      ok: true,
      config: structuredClone(store.config),
      keys: structuredClone(store.keys),
      message: 'Đã lưu cấu hình AI (chế độ dữ liệu mẫu).',
    };
  }
  const res = await postAiApi<{
    ok: boolean;
    config?: Partial<AiConfig>;
    keys?: KeySlotStatus[];
    message?: string;
    error?: string;
  }>(pin, 'aiSaveConfig', { config });
  return {
    ...res,
    config: res.config ? mergeConfigWithDefaults(res.config) : undefined,
  };
}

export async function aiCheckKeys(
  pin: string,
  isDemo: boolean
): Promise<{ ok: boolean; keys?: KeySlotStatus[]; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    const now = new Date().toISOString();
    store.keys = store.keys.map((k) => ({
      ...k,
      lastCheckedAt: now,
      checkOk: k.configured,
      checkMessage: k.configured ? 'Key hoạt động tốt (HTTP 200 - mẫu)' : 'Chưa cấu hình',
    }));
    return { ok: true, keys: structuredClone(store.keys) };
  }
  return postAiApi(pin, 'aiCheckKeys');
}

export async function aiResetKeyCooldown(
  pin: string,
  slot: KeySlot | 'all',
  isDemo: boolean
): Promise<{ ok: boolean; keys?: KeySlotStatus[]; message?: string; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    store.keys = store.keys.map((k) =>
      slot === 'all' || k.slot === slot
        ? { ...k, cooldownUntil: null, cooldownReason: null }
        : k
    );
    return { ok: true, keys: structuredClone(store.keys), message: 'Đã mở lại key.' };
  }
  return postAiApi(pin, 'aiResetKeyCooldown', { slot });
}

export async function aiListModels(
  pin: string,
  isDemo: boolean
): Promise<{
  ok: boolean;
  checks?: ModelCheckResult[];
  availableModels?: string[];
  error?: string;
}> {
  if (isDemo) {
    const store = getDemoStore();
    const knownReal = new Set([
      'gemini-2.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-3.1-flash-lite',
      'gemini-3.1-flash-lite-preview',
      'gemini-3-flash-preview',
    ]);
    const available = Array.from(knownReal);
    const checks: ModelCheckResult[] = store.config.models.map((m) => {
      const exists = knownReal.has(m.id);
      return {
        modelId: m.id,
        label: m.label,
        exists,
        supportsGenerateContent: exists,
        availableInFree: exists,
        availableInPaid: exists,
        suggestions: exists ? [] : available,
      };
    });
    return { ok: true, checks, availableModels: available };
  }
  return postAiApi(pin, 'aiListModels');
}

export async function aiUploadPhieu(
  pin: string,
  payload: {
    kpId: string;
    cheDoDuLieu: DataMode;
    mat1Base64: string;
    mat2Base64: string;
  },
  isDemo: boolean
): Promise<{ ok: boolean; phieu?: AiPhieu; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    const now = new Date().toISOString();
    const phieuId = `P_DEMO_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
    const phieu: AiPhieu = {
      phieuId,
      kpId: payload.kpId,
      cheDoDuLieu: payload.cheDoDuLieu,
      mat1FileId: `${phieuId}_m1`,
      mat2FileId: payload.mat2Base64 ? `${phieuId}_m2` : '',
      trangThai: 'cho_xu_ly',
      taoLuc: now,
      xacNhanLuc: null,
    };
    store.phieus.unshift(phieu);
    store.images[phieuId] = {
      mat1: payload.mat1Base64,
      mat2: payload.mat2Base64,
    };
    return { ok: true, phieu };
  }
  return postAiApi(pin, 'aiUploadPhieu', payload);
}

export async function aiListPhieu(
  pin: string,
  isDemo: boolean
): Promise<{ ok: boolean; phieus?: AiPhieu[]; error?: string }> {
  if (isDemo) {
    return { ok: true, phieus: structuredClone(getDemoStore().phieus) };
  }
  return postAiApi(pin, 'aiListPhieu');
}

export async function aiGetPhieu(
  pin: string,
  phieuId: string,
  config: AiConfig,
  schools: SchoolItem[],
  isDemo: boolean
): Promise<{ ok: boolean; detail?: AiPhieuDetail; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    const phieu = store.phieus.find((p) => p.phieuId === phieuId);
    if (!phieu) return { ok: false, error: 'Không tìm thấy phiếu.' };
    const runs = store.runs.filter((r) => r.phieuId === phieuId);
    const latestOkRun = [...runs].reverse().find((r) => r.trangThai === 'ok' && r.jsonTho);
    const savedReview = store.reviewRows[phieuId];
    const confirmed = store.confirmedRows[phieuId]?.rows || [];
    const fallbackRows = latestOkRun?.jsonTho
      ? mapExtractedJsonToRows(latestOkRun.jsonTho, { fallbackKpId: phieu.kpId, schools })
      : [];
    return {
      ok: true,
      detail: {
        phieu: structuredClone(phieu),
        mat1Base64: store.images[phieuId]?.mat1 || '',
        mat2Base64: store.images[phieuId]?.mat2 || '',
        runs: structuredClone(runs),
        reviewRows: structuredClone(savedReview || (confirmed.length > 0 ? confirmed : fallbackRows)),
        confirmedRows: structuredClone(confirmed),
      },
    };
  }

  const res = await postAiApi<{
    ok: boolean;
    phieu?: AiPhieu;
    mat1Base64?: string;
    mat2Base64?: string;
    runs?: AiRunResult[];
    reviewRows?: NormalizedRowFields[] | null;
    confirmedCells51?: string[][];
    error?: string;
  }>(pin, 'aiGetPhieu', { phieuId });

  if (!res.ok || !res.phieu) return { ok: false, error: res.error || 'Không tải được phiếu.' };

  const runs = res.runs || [];
  const confirmedRows = (res.confirmedCells51 || []).map((cells) =>
    cells51ToRow(cells, config.columnMapping)
  );
  const latestOkRun = [...runs].reverse().find((r) => r.trangThai === 'ok' && r.jsonTho);
  const derivedRows = latestOkRun?.jsonTho
    ? mapExtractedJsonToRows(latestOkRun.jsonTho, {
        fallbackKpId: res.phieu.kpId,
        schools,
      })
    : [];

  return {
    ok: true,
    detail: {
      phieu: res.phieu,
      mat1Base64: res.mat1Base64 || '',
      mat2Base64: res.mat2Base64 || '',
      runs,
      reviewRows:
        res.reviewRows && res.reviewRows.length > 0
          ? res.reviewRows
          : confirmedRows.length > 0
            ? confirmedRows
            : derivedRows,
      confirmedRows,
    },
  };
}

export async function aiExtract(
  pin: string,
  payload: { phieuId: string; model: string; mode: ApiMode; isBenchmark?: boolean },
  isDemo: boolean
): Promise<{
  ok: boolean;
  code?: string;
  waitMs?: number;
  run?: AiRunResult;
  keys?: KeySlotStatus[];
  error?: string;
}> {
  if (isDemo) {
    await new Promise((r) => setTimeout(r, 450));
    const store = getDemoStore();
    const phieu = store.phieus.find((p) => p.phieuId === payload.phieuId);
    if (!phieu) return { ok: false, error: 'Không tìm thấy phiếu.' };

    // Mô phỏng 404 với các model chưa kiểm chứng (3.5 / 3.8) để admin thấy cách xử lý lỗi 404 không đổi key
    if (payload.model === 'gemini-3.5-flash-lite' || payload.model === 'gemini-3.8-flash') {
      return {
        ok: false,
        code: 'MODEL_NOT_FOUND',
        error: `Model "${payload.model}" không khả dụng ở chế độ này (HTTP 404 - mô phỏng). Hãy bấm "Kiểm tra model" ở tab Cấu hình.`,
        keys: structuredClone(store.keys),
      };
    }

    const freeSlots: KeySlot[] = ['free1', 'free2', 'free3'];
    const slot: KeySlot =
      payload.mode === 'paid' ? 'paid1' : freeSlots[store.rrIndex++ % freeSlots.length];
    const keyObj = store.keys.find((k) => k.slot === slot);
    if (keyObj) keyObj.usedToday += 1;

    const extracted = structuredClone(SAMPLE_EXTRACTED_PHIEU_01);
    extracted.dau_phieu.kp = phieu.kpId.replace(/\D/g, '') || '06';
    if (payload.model.includes('2.5')) {
      extracted.nguoi[2].hoc[0].truong = 'ĐẶNG THÙY TRÂN';
    }

    const modelCfg = store.config.models.find((m) => m.id === payload.model);
    const tokensIn = 1780 + Math.floor(Math.random() * 140);
    const tokensOut = 510 + Math.floor(Math.random() * 70);
    const tokensThink = payload.model.includes('3.') ? 110 : 0;
    const now = new Date().toISOString();

    const run: AiRunResult = {
      runId: `R_DEMO_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
      phieuId: payload.phieuId,
      model: payload.model,
      cheDo: payload.mode,
      keySlot: slot,
      jsonTho: extracted,
      tokenVao: tokensIn,
      tokenRa: tokensOut,
      tokenSuyLuan: tokensThink,
      doTreMs: 1850 + Math.floor(Math.random() * 1400),
      chiPhiUsd: computeRunCostUsd(modelCfg, tokensIn, tokensOut, tokensThink),
      trangThai: 'ok',
      loi: '',
      taoLuc: now,
    };

    store.runs.push(run);
    if (!payload.isBenchmark) {
      phieu.trangThai = 'can_kiem_tra';
      phieu.soPhieu = extracted.dau_phieu.so_phieu;
      phieu.chuHo = extracted.dau_phieu.chu_ho;
      phieu.dienCuTru = 'Thường trú';
      phieu.lastModel = payload.model;
      phieu.lastRunId = run.runId;
      phieu.lastError = '';
      store.reviewRows[phieu.phieuId] = mapExtractedJsonToRows(extracted, {
        fallbackKpId: phieu.kpId,
        schools: store.schools,
      });
    }

    return { ok: true, code: 'OK', run, keys: structuredClone(store.keys) };
  }

  return postAiApi(pin, 'aiExtract', payload);
}

export async function aiSaveReview(
  pin: string,
  payload: {
    phieuId: string;
    rows: NormalizedRowFields[];
    trangThai?: PhieuStatus;
    soPhieu?: string;
    chuHo?: string;
    dienCuTru?: string;
  },
  isDemo: boolean
): Promise<{ ok: boolean; message?: string; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    store.reviewRows[payload.phieuId] = structuredClone(payload.rows);
    const phieu = store.phieus.find((p) => p.phieuId === payload.phieuId);
    if (phieu) {
      if (payload.trangThai) phieu.trangThai = payload.trangThai;
      if (payload.soPhieu !== undefined) phieu.soPhieu = payload.soPhieu;
      if (payload.chuHo !== undefined) phieu.chuHo = payload.chuHo;
      if (payload.dienCuTru !== undefined) phieu.dienCuTru = payload.dienCuTru;
    }
    return { ok: true, message: 'Đã lưu tạm bản đối chiếu (dữ liệu mẫu).' };
  }
  return postAiApi(pin, 'aiSaveReview', payload);
}

export async function aiConfirm(
  pin: string,
  payload: {
    phieuId: string;
    kpId: string;
    nguonRunId: string;
    rows: NormalizedRowFields[];
    config: AiConfig;
  },
  isDemo: boolean
): Promise<{ ok: boolean; xacNhanLuc?: string; message?: string; error?: string }> {
  const first = payload.rows[0];
  const soPhieu = first?.so_phieu || '';
  const chuHo = first ? `${first.chu_ho_ho_dem} ${first.chu_ho_ten}`.trim() : '';
  const dienCuTru = first?.dien_cu_tru || '';

  if (isDemo) {
    const store = getDemoStore();
    const now = new Date().toISOString();
    store.confirmedRows[payload.phieuId] = {
      nguonRunId: payload.nguonRunId,
      kpId: payload.kpId,
      confirmedAt: now,
      rows: structuredClone(payload.rows),
    };
    store.reviewRows[payload.phieuId] = structuredClone(payload.rows);
    const phieu = store.phieus.find((p) => p.phieuId === payload.phieuId);
    if (phieu) {
      phieu.kpId = payload.kpId;
      phieu.trangThai = 'da_xac_nhan';
      phieu.xacNhanLuc = now;
      phieu.soPhieu = soPhieu;
      phieu.chuHo = chuHo;
      phieu.dienCuTru = dienCuTru;
      phieu.rowCount = payload.rows.length;
    }
    return { ok: true, xacNhanLuc: now, message: 'Đã xác nhận phiếu và ghi vào AI_Dong (mẫu).' };
  }

  const cells51List = payload.rows.map((r, idx) =>
    rowTo51Cells(r, payload.config.columnMapping, idx + 1)
  );
  return postAiApi(pin, 'aiConfirm', {
    phieuId: payload.phieuId,
    kpId: payload.kpId,
    nguonRunId: payload.nguonRunId,
    soPhieu,
    chuHo,
    dienCuTru,
    rows: payload.rows,
    cells51List,
  });
}

export async function aiBenchmarkResult(
  pin: string,
  config: AiConfig,
  phieuIds: string[] | null,
  isDemo: boolean
): Promise<{
  ok: boolean;
  runs?: AiRunResult[];
  groundTruthByPhieu?: Record<string, NormalizedRowFields[]>;
  error?: string;
}> {
  if (isDemo) {
    const store = getDemoStore();
    const filterSet = phieuIds && phieuIds.length > 0 ? new Set(phieuIds) : null;
    const runs = filterSet
      ? store.runs.filter((r) => filterSet.has(r.phieuId))
      : store.runs;
    const gt: Record<string, NormalizedRowFields[]> = {};
    for (const [pid, rec] of Object.entries(store.confirmedRows)) {
      if (!filterSet || filterSet.has(pid)) {
        gt[pid] = structuredClone(rec.rows);
      }
    }
    return { ok: true, runs: structuredClone(runs), groundTruthByPhieu: gt };
  }

  const res = await postAiApi<{
    ok: boolean;
    runs?: AiRunResult[];
    confirmedByPhieu?: Record<string, string[][]>;
    error?: string;
  }>(pin, 'aiBenchmarkResult', { phieuIds: phieuIds || [] });

  if (!res.ok) return { ok: false, error: res.error };

  const gt: Record<string, NormalizedRowFields[]> = {};
  for (const [pid, rowsCells] of Object.entries(res.confirmedByPhieu || {})) {
    gt[pid] = rowsCells.map((cells) => cells51ToRow(cells, config.columnMapping));
  }
  return { ok: true, runs: res.runs || [], groundTruthByPhieu: gt };
}

export async function aiExportRows(
  pin: string,
  config: AiConfig,
  filters: { kpId?: string; dateFrom?: string; dateTo?: string },
  isDemo: boolean
): Promise<{ ok: boolean; records?: ExportRowRecord[]; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    const records: ExportRowRecord[] = [];
    for (const [phieuId, rec] of Object.entries(store.confirmedRows)) {
      if (filters.kpId && filters.kpId !== 'ALL' && rec.kpId !== filters.kpId) continue;
      const d = rec.confirmedAt.slice(0, 10);
      if (filters.dateFrom && d < filters.dateFrom) continue;
      if (filters.dateTo && d > filters.dateTo) continue;
      for (const row of rec.rows) {
        records.push({
          phieuId,
          kpId: rec.kpId,
          nguonRunId: rec.nguonRunId,
          confirmedAt: rec.confirmedAt,
          row: structuredClone(row),
        });
      }
    }
    return { ok: true, records };
  }

  const res = await postAiApi<{
    ok: boolean;
    records?: Array<{
      phieuId: string;
      nguonRunId: string;
      kpId: string;
      confirmedAt: string;
      cells51: string[];
    }>;
    error?: string;
  }>(pin, 'aiExportRows', filters);

  if (!res.ok) return { ok: false, error: res.error };

  const records: ExportRowRecord[] = (res.records || []).map((r) => ({
    phieuId: r.phieuId,
    nguonRunId: r.nguonRunId,
    kpId: r.kpId,
    confirmedAt: r.confirmedAt,
    row: cells51ToRow(r.cells51, config.columnMapping),
  }));
  return { ok: true, records };
}

export async function aiImportSchools(
  pin: string,
  schools: SchoolItem[],
  isDemo: boolean
): Promise<{ ok: boolean; count?: number; message?: string; error?: string }> {
  if (isDemo) {
    const store = getDemoStore();
    store.schools = structuredClone(schools);
    return {
      ok: true,
      count: schools.length,
      message: `Đã nhập ${schools.length} trường vào AI_Truong (mẫu).`,
    };
  }
  return postAiApi(pin, 'aiImportSchools', { schools });
}
