import {
  ApiActionResult,
  DashboardPayload,
  SaveProgressPayload,
  SaveStaffPayload,
  SaveTargetPayload,
} from '../types';

const CACHE_KEY = 'vhxh_tan_thuan_dashboard_cache_v1';

export interface CachedDashboard {
  payload: DashboardPayload;
  cachedAt: string; // ISO string
}

export function getApiUrl(): string {
  return (import.meta.env.VITE_API_URL || '').trim();
}

export function readCachedDashboard(): CachedDashboard | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDashboard;
    if (parsed && parsed.payload && Array.isArray(parsed.payload.kps)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedDashboard(payload: DashboardPayload): void {
  try {
    const item: CachedDashboard = {
      payload,
      cachedAt: new Date().toISOString(),
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(item));
  } catch {
    // Bỏ qua nếu localStorage đầy hoặc bị chặn
  }
}

export async function fetchDashboardFromApi(): Promise<DashboardPayload> {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    throw new Error(
      'Chưa cấu hình địa chỉ máy chủ dữ liệu (VITE_API_URL). Bạn có thể bật chế độ dữ liệu mẫu (?demo=1) để xem thử giao diện.'
    );
  }

  const separator = apiUrl.includes('?') ? '&' : '?';
  const url = `${apiUrl}${separator}action=dashboard&_ts=${Date.now()}`;

  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Không thể kết nối máy chủ dữ liệu (mã lỗi ${response.status}).`);
  }

  const data = await response.json();
  if (data && data.ok === false) {
    throw new Error(data.error || 'Máy chủ trả về lỗi khi tải dữ liệu.');
  }
  if (!data || !Array.isArray(data.kps)) {
    throw new Error('Dữ liệu nhận được không đúng định dạng.');
  }

  writeCachedDashboard(data as DashboardPayload);
  return data as DashboardPayload;
}

async function postToApi(body: Record<string, unknown>): Promise<ApiActionResult> {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    return {
      ok: false,
      error: 'Chưa cấu hình VITE_API_URL nên không thể gửi dữ liệu lên máy chủ.',
    };
  }

  try {
    // Dùng Content-Type: text/plain;charset=utf-8 để tránh CORS preflight với Google Apps Script
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Lỗi kết nối máy chủ (mã ${response.status}). Vui lòng thử lại.`,
      };
    }

    const result = (await response.json()) as ApiActionResult;
    return result;
  } catch {
    return {
      ok: false,
      error: 'Không thể kết nối đến máy chủ Google Apps Script. Kiểm tra lại mạng và thử lại.',
    };
  }
}

export async function verifyPinApi(pin: string): Promise<ApiActionResult> {
  return postToApi({ action: 'verifyPin', pin });
}

export async function saveProgressApi(
  pin: string,
  payload: SaveProgressPayload
): Promise<ApiActionResult> {
  return postToApi({
    action: 'saveProgress',
    pin,
    date: payload.date,
    kpId: payload.kpId,
    content: payload.content,
    thu: payload.thu,
    nhap: payload.nhap,
    force: Boolean(payload.force),
  });
}

export async function saveTargetApi(
  pin: string,
  payload: SaveTargetPayload
): Promise<ApiActionResult> {
  return postToApi({
    action: 'saveTarget',
    pin,
    kpId: payload.kpId,
    content: payload.content,
    tt: payload.tt,
    tm: payload.tm,
    total: payload.total,
  });
}

export async function saveStaffApi(
  pin: string,
  payload: SaveStaffPayload
): Promise<ApiActionResult> {
  return postToApi({
    action: 'saveStaff',
    pin,
    kpId: payload.kpId,
    dtv: payload.dtv,
    dataEntry: payload.dataEntry,
  });
}
