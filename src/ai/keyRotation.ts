import { AiConfig, AiErrorClassification, ApiMode, KeySlot, KeySlotStatus } from './types';

/**
 * Tính mốc 0h00 giờ Thái Bình Dương (America/Los_Angeles) kế tiếp — thời điểm Google reset quota ngày free tier.
 */
export function getNextPacificMidnightIso(now = new Date()): string {
  // Lấy ngày hiện tại theo múi giờ America/Los_Angeles (tự xử lý PST/PDT)
  const laParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [y, m, d] = laParts.split('-').map(Number);

  // Thử mốc 00:00 ngày hôm sau tại Los Angeles (PST = UTC-8, PDT = UTC-7)
  const tomorrowUtcMidnight = Date.UTC(y, m - 1, d + 1, 0, 0, 0);
  // Kiểm tra offset thực tế bằng Intl
  const probeUtc = new Date(tomorrowUtcMidnight + 8 * 3600 * 1000);
  const probeHour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      hour: '2-digit',
    }).format(probeUtc)
  );
  // Nếu probeHour là 1 (PDT = UTC-7) thì trừ 1h -> 07:00 UTC; nếu 0 (PST = UTC-8) -> 08:00 UTC
  const exactUtcMs =
    probeHour === 1
      ? tomorrowUtcMidnight + 7 * 3600 * 1000
      : tomorrowUtcMidnight + 8 * 3600 * 1000;
  return new Date(exactUtcMs).toISOString();
}

/**
 * Phân loại lỗi trả về từ Gemini API theo đúng Mục 2:
 * - 429 / RESOURCE_EXHAUSTED -> cooldown (60s cho theo phút, tới 0h PT cho theo ngày) + đổi key
 * - 400 -> dừng phiếu, báo lỗi dữ liệu/schema
 * - 401/403 -> đánh dấu key lỗi, không thử lại
 * - 404 -> đánh dấu "model không khả dụng ở chế độ này", KHÔNG đổi key
 * - 5xx / timeout -> thử lại tối đa 2 lần, giãn cách tăng dần
 * - Safety block -> đánh dấu phiếu "cần nhập tay"
 */
export function classifyGeminiError(
  httpStatus: number,
  rawBody: string,
  cooldownMinuteSec = 60
): AiErrorClassification {
  const lower = String(rawBody || '').toLowerCase();

  if (
    lower.includes('safety') ||
    lower.includes('block_reason') ||
    lower.includes('prohibited_content') ||
    lower.includes('recitation')
  ) {
    return {
      category: 'safety_blocked',
      shouldRotateKey: false,
      shouldRetrySameKey: false,
      markPhieuManual: true,
      cooldownSec: 0,
      userMessage: 'Nội dung bị bộ lọc an toàn chặn. Phiếu đã chuyển sang "Cần nhập tay".',
    };
  }

  if (httpStatus === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    const isDaily =
      lower.includes('perday') ||
      lower.includes('per_day') ||
      lower.includes('daily') ||
      lower.includes('requestsperday');
    return {
      category: isDaily ? 'rate_limit_daily' : 'rate_limit_minute',
      shouldRotateKey: true,
      shouldRetrySameKey: false,
      markPhieuManual: false,
      cooldownSec: isDaily ? 24 * 3600 : cooldownMinuteSec,
      userMessage: isDaily
        ? 'Key đã đạt giới hạn lượt/ngày (429). Tự chuyển sang key tiếp theo.'
        : `Key tạm chạm giới hạn phút (429), nghỉ ${cooldownMinuteSec} giây và chuyển key tiếp theo.`,
    };
  }

  if (httpStatus === 404 || lower.includes('not_found') || lower.includes('is not found')) {
    return {
      category: 'model_not_found',
      shouldRotateKey: false,
      shouldRetrySameKey: false,
      markPhieuManual: false,
      cooldownSec: 0,
      userMessage: 'Model không khả dụng ở chế độ này (HTTP 404). Kiểm tra lại Model ID ở tab Cấu hình.',
    };
  }

  if (httpStatus === 401 || httpStatus === 403 || lower.includes('api_key_invalid')) {
    return {
      category: 'auth_error',
      shouldRotateKey: true,
      shouldRetrySameKey: false,
      markPhieuManual: false,
      cooldownSec: 3600,
      userMessage: 'Key không hợp lệ hoặc bị từ chối quyền truy cập (401/403).',
    };
  }

  if (httpStatus === 400) {
    return {
      category: 'bad_request',
      shouldRotateKey: false,
      shouldRetrySameKey: false,
      markPhieuManual: false,
      cooldownSec: 0,
      userMessage: 'Lỗi dữ liệu đầu vào hoặc schema không hợp lệ (HTTP 400). Dừng phiếu này.',
    };
  }

  if (httpStatus >= 500 || httpStatus === 0 || lower.includes('timeout')) {
    return {
      category: 'transient_server',
      shouldRotateKey: false,
      shouldRetrySameKey: true,
      markPhieuManual: false,
      cooldownSec: 0,
      userMessage: `Lỗi tạm thời từ máy chủ Gemini (${httpStatus || 'timeout'}). Sẽ thử lại.`,
    };
  }

  return {
    category: 'unknown',
    shouldRotateKey: false,
    shouldRetrySameKey: false,
    markPhieuManual: false,
    cooldownSec: 0,
    userMessage: `Lỗi không xác định (HTTP ${httpStatus}).`,
  };
}

export interface KeySelectionResult {
  selectedSlot: KeySlot | null;
  effectiveMode: ApiMode;
  nextRoundRobinIndex: number;
  waitMs: number;
  pausedAllExhausted: boolean;
  reason: string;
}

/**
 * Thuật toán chọn key xoay vòng round-robin cho Chế độ A (3 key free) và Chế độ B (1 key trả phí).
 * - Không chuyển sang trả phí trừ khi `config.autoFallbackToPaid === true`.
 * - Tôn trọng cooldown của từng key và giãn cách tối thiểu `freeMinIntervalSec`.
 */
export function selectAvailableKeySlot(params: {
  mode: ApiMode;
  keys: KeySlotStatus[];
  config: Pick<AiConfig, 'freeMinIntervalSec' | 'autoFallbackToPaid'>;
  roundRobinIndex: number;
  lastUsedAtBySlot: Partial<Record<KeySlot, number>>;
  nowMs?: number;
}): KeySelectionResult {
  const nowMs = params.nowMs ?? Date.now();
  const keyMap = new Map<KeySlot, KeySlotStatus>();
  for (const k of params.keys) keyMap.set(k.slot, k);

  if (params.mode === 'paid') {
    const paidKey = keyMap.get('paid1');
    if (!paidKey || !paidKey.configured) {
      return {
        selectedSlot: null,
        effectiveMode: 'paid',
        nextRoundRobinIndex: params.roundRobinIndex,
        waitMs: 0,
        pausedAllExhausted: true,
        reason: 'Chưa cấu hình GEMINI_PAID_1 trong Script Properties.',
      };
    }
    if (paidKey.cooldownReason === 'auth_error') {
      return {
        selectedSlot: null,
        effectiveMode: 'paid',
        nextRoundRobinIndex: params.roundRobinIndex,
        waitMs: 0,
        pausedAllExhausted: true,
        reason: 'Key trả phí GEMINI_PAID_1 đang bị đánh dấu lỗi xác thực (401/403).',
      };
    }
    if (paidKey.cooldownUntil && Date.parse(paidKey.cooldownUntil) > nowMs) {
      return {
        selectedSlot: null,
        effectiveMode: 'paid',
        nextRoundRobinIndex: params.roundRobinIndex,
        waitMs: Date.parse(paidKey.cooldownUntil) - nowMs,
        pausedAllExhausted: false,
        reason: 'Key trả phí đang trong thời gian chờ hạn mức.',
      };
    }
    return {
      selectedSlot: 'paid1',
      effectiveMode: 'paid',
      nextRoundRobinIndex: params.roundRobinIndex,
      waitMs: 0,
      pausedAllExhausted: false,
      reason: 'Sẵn sàng gọi bằng GEMINI_PAID_1',
    };
  }

  // Chế độ A: Free tier (xoay vòng 3 key free1 -> free2 -> free3)
  const freeSlots: KeySlot[] = ['free1', 'free2', 'free3'];
  const minIntervalMs = Math.max(0, params.config.freeMinIntervalSec) * 1000;

  let earliestWaitMs = Infinity;
  let configuredCount = 0;

  for (let offset = 0; offset < freeSlots.length; offset++) {
    const idx = (params.roundRobinIndex + offset) % freeSlots.length;
    const slot = freeSlots[idx];
    const info = keyMap.get(slot);
    if (!info || !info.configured) continue;
    configuredCount++;

    if (info.cooldownReason === 'auth_error') continue;

    const cooldownEnd = info.cooldownUntil ? Date.parse(info.cooldownUntil) : 0;
    if (cooldownEnd > nowMs) {
      // Nếu là cooldown phút thì có thể chờ tiếp tục; cooldown ngày coi như hết hạn mức
      if (info.cooldownReason === 'minute') {
        earliestWaitMs = Math.min(earliestWaitMs, cooldownEnd - nowMs);
      }
      continue;
    }

    const lastUsed = params.lastUsedAtBySlot[slot] ?? 0;
    const sinceLast = nowMs - lastUsed;
    if (sinceLast < minIntervalMs) {
      earliestWaitMs = Math.min(earliestWaitMs, minIntervalMs - sinceLast);
      continue;
    }

    return {
      selectedSlot: slot,
      effectiveMode: 'free',
      nextRoundRobinIndex: (idx + 1) % freeSlots.length,
      waitMs: 0,
      pausedAllExhausted: false,
      reason: `Xoay vòng sang ${slot}`,
    };
  }

  // Nếu có key chỉ đang chờ giãn cách tối thiểu (6s) hoặc cooldown 60s -> báo thời gian chờ
  if (earliestWaitMs < Infinity) {
    return {
      selectedSlot: null,
      effectiveMode: 'free',
      nextRoundRobinIndex: params.roundRobinIndex,
      waitMs: earliestWaitMs,
      pausedAllExhausted: false,
      reason: `Đang chờ hết giãn cách/cooldown (${Math.ceil(earliestWaitMs / 1000)} giây)...`,
    };
  }

  // Cả 3 key free đều hết hạn mức (hoặc chưa cấu hình)
  if (params.config.autoFallbackToPaid) {
    const paidKey = keyMap.get('paid1');
    if (
      paidKey &&
      paidKey.configured &&
      paidKey.cooldownReason !== 'auth_error' &&
      (!paidKey.cooldownUntil || Date.parse(paidKey.cooldownUntil) <= nowMs)
    ) {
      return {
        selectedSlot: 'paid1',
        effectiveMode: 'paid',
        nextRoundRobinIndex: params.roundRobinIndex,
        waitMs: 0,
        pausedAllExhausted: false,
        reason: 'Cả 3 key free đã hết hạn mức -> Tự động chuyển sang GEMINI_PAID_1.',
      };
    }
  }

  return {
    selectedSlot: null,
    effectiveMode: 'free',
    nextRoundRobinIndex: params.roundRobinIndex,
    waitMs: 0,
    pausedAllExhausted: true,
    reason:
      configuredCount === 0
        ? 'Chưa cấu hình key miễn phí nào (GEMINI_FREE_1..3).'
        : 'Cả 3 key miễn phí đã hết hạn mức. Đã tạm dừng hàng đợi (chưa bật tự chuyển trả phí).',
  };
}
