import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { generateDemoPayload } from '../data/demoGenerator';
import {
  fetchDashboardFromApi,
  readCachedDashboard,
  saveProgressApi,
  saveStaffApi,
  saveTargetApi,
  verifyPinApi,
} from '../services/api';
import {
  ApiActionResult,
  DashboardPayload,
  SaveProgressPayload,
  SaveStaffPayload,
  SaveTargetPayload,
} from '../types';

interface DashboardContextValue {
  data: DashboardPayload | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  isDemo: boolean;
  cachedAt: string | null;
  refresh: () => Promise<void>;
  verifyPin: (pin: string) => Promise<ApiActionResult>;
  saveProgress: (pin: string, payload: SaveProgressPayload) => Promise<ApiActionResult>;
  saveTarget: (pin: string, payload: SaveTargetPayload) => Promise<ApiActionResult>;
  saveStaff: (pin: string, payload: SaveStaffPayload) => Promise<ApiActionResult>;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

function detectDemoFromUrl(routerSearch: string): boolean {
  const hashParams = new URLSearchParams(routerSearch);
  if (hashParams.get('demo') === '1') return true;
  const windowParams = new URLSearchParams(window.location.search);
  return windowParams.get('demo') === '1';
}

export const DashboardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const isDemo = detectDemoFromUrl(location.search);

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const demoDataRef = useRef<DashboardPayload | null>(null);

  const loadData = useCallback(
    async (isManualRefresh = false) => {
      if (isDemo) {
        if (!demoDataRef.current) {
          demoDataRef.current = generateDemoPayload();
        }
        setData(demoDataRef.current);
        setError(null);
        setCachedAt(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const fresh = await fetchDashboardFromApi();
        setData(fresh);
        setCachedAt(null);
        setError(null);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Không thể tải dữ liệu từ máy chủ.';
        const cached = readCachedDashboard();
        if (cached) {
          setData(cached.payload);
          setCachedAt(cached.cachedAt);
          setError(message);
        } else {
          setData(null);
          setCachedAt(null);
          setError(message);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isDemo]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const refresh = useCallback(async () => {
    await loadData(true);
  }, [loadData]);

  const verifyPin = useCallback(
    async (pin: string): Promise<ApiActionResult> => {
      const trimmed = pin.trim();
      if (!trimmed) {
        return { ok: false, error: 'Vui lòng nhập mã PIN.' };
      }
      if (isDemo) {
        if (trimmed.length < 4) {
          return {
            ok: false,
            error: 'Ở chế độ dữ liệu mẫu, hãy nhập mã PIN bất kỳ từ 4 ký tự trở lên để trải nghiệm.',
          };
        }
        return { ok: true, message: 'Đăng nhập chế độ dữ liệu mẫu thành công.' };
      }
      return verifyPinApi(trimmed);
    },
    [isDemo]
  );

  const saveProgress = useCallback(
    async (pin: string, payload: SaveProgressPayload): Promise<ApiActionResult> => {
      if (isDemo) {
        const current = demoDataRef.current ?? generateDemoPayload();
        const { date, kpId, content, thu, nhap, force } = payload;

        if (content === 'PCGD') {
          if (nhap.tt > thu.tt || nhap.tm > thu.tm) {
            return {
              ok: false,
              error: 'Số phiếu nhập liệu không được lớn hơn số phiếu thu vào tương ứng.',
            };
          }
        } else if (nhap.total > thu.total) {
          return {
            ok: false,
            error: 'Số phiếu đã nhập liệu không được lớn hơn số phiếu thu vào.',
          };
        }

        const target = current.targets.find((t) => t.kpId === kpId && t.content === content);
        const reasons: string[] = [];
        if (target && target.total > 0) {
          if (content === 'PCGD') {
            if (thu.tt > target.thuongTru) {
              reasons.push(`thu thường trú (${thu.tt}) > giao (${target.thuongTru})`);
            }
            if (thu.tm > target.tamTru) {
              reasons.push(`thu tạm trú (${thu.tm}) > giao (${target.tamTru})`);
            }
          } else if (thu.total > target.total) {
            reasons.push(`thu vào (${thu.total}) > giao (${target.total})`);
          }
        }
        if (reasons.length > 0 && !force) {
          return {
            ok: false,
            code: 'EXCEEDS_TARGET',
            error: `Số liệu vượt chỉ tiêu giao: ${reasons.join('; ')}. Bấm "Vẫn lưu" nếu muốn xác nhận.`,
          };
        }

        const newRecord = {
          date,
          kpId,
          content,
          thu:
            content === 'PCGD'
              ? { tt: thu.tt, tm: thu.tm, total: thu.tt + thu.tm }
              : { tt: 0, tm: 0, total: thu.total },
          nhap:
            content === 'PCGD'
              ? { tt: nhap.tt, tm: nhap.tm, total: nhap.tt + nhap.tm }
              : { tt: 0, tm: 0, total: nhap.total },
        };

        const filtered = current.history.filter(
          (h) => !(h.date === date && h.kpId === kpId && h.content === content)
        );
        const updatedAt = new Date().toISOString();
        const next: DashboardPayload = {
          ...current,
          updatedAt,
          history: [...filtered, newRecord].sort((a, b) =>
            a.date < b.date ? -1 : a.date > b.date ? 1 : 0
          ),
        };
        demoDataRef.current = next;
        setData(next);
        return {
          ok: true,
          updatedAt,
          message: `Đã lưu tiến độ ${kpId} (dữ liệu mẫu) ngày ${date}.`,
        };
      }

      const result = await saveProgressApi(pin, payload);
      if (result.ok) {
        await loadData(true);
      }
      return result;
    },
    [isDemo, loadData]
  );

  const saveTarget = useCallback(
    async (pin: string, payload: SaveTargetPayload): Promise<ApiActionResult> => {
      if (isDemo) {
        const current = demoDataRef.current ?? generateDemoPayload();
        const { kpId, content, tt, tm, total } = payload;
        const filtered = current.targets.filter(
          (t) => !(t.kpId === kpId && t.content === content)
        );

        if (content === 'PCGD') {
          if (tt !== null || tm !== null) {
            const ttVal = tt ?? 0;
            const tmVal = tm ?? 0;
            filtered.push({
              kpId,
              content: 'PCGD',
              thuongTru: ttVal,
              tamTru: tmVal,
              total: ttVal + tmVal,
            });
          }
        } else if (total !== null) {
          filtered.push({
            kpId,
            content: 'TNBQ',
            thuongTru: 0,
            tamTru: 0,
            total,
          });
        }

        const updatedAt = new Date().toISOString();
        const next: DashboardPayload = {
          ...current,
          updatedAt,
          targets: filtered,
        };
        demoDataRef.current = next;
        setData(next);
        return { ok: true, updatedAt, message: `Đã cập nhật chỉ tiêu ${kpId} (dữ liệu mẫu).` };
      }

      const result = await saveTargetApi(pin, payload);
      if (result.ok) {
        await loadData(true);
      }
      return result;
    },
    [isDemo, loadData]
  );

  const saveStaff = useCallback(
    async (pin: string, payload: SaveStaffPayload): Promise<ApiActionResult> => {
      const sensitiveDigitsRegex = /\d[\d\s.\-]{7,}\d/;
      if (
        sensitiveDigitsRegex.test(payload.dtv) ||
        sensitiveDigitsRegex.test(payload.dataEntry)
      ) {
        return {
          ok: false,
          error:
            'Chỉ lưu họ tên nhân sự. Tuyệt đối không nhập SĐT, số tài khoản ngân hàng hoặc CCCD.',
        };
      }

      if (isDemo) {
        const current = demoDataRef.current ?? generateDemoPayload();
        const updatedAt = new Date().toISOString();
        const next: DashboardPayload = {
          ...current,
          updatedAt,
          kps: current.kps.map((kp) =>
            kp.kpId === payload.kpId
              ? { ...kp, dtv: payload.dtv.trim(), dataEntry: payload.dataEntry.trim() }
              : kp
          ),
        };
        demoDataRef.current = next;
        setData(next);
        return { ok: true, updatedAt, message: `Đã cập nhật nhân sự ${payload.kpId} (dữ liệu mẫu).` };
      }

      const result = await saveStaffApi(pin, payload);
      if (result.ok) {
        await loadData(true);
      }
      return result;
    },
    [isDemo, loadData]
  );

  const value = useMemo(
    () => ({
      data,
      loading,
      refreshing,
      error,
      isDemo,
      cachedAt,
      refresh,
      verifyPin,
      saveProgress,
      saveTarget,
      saveStaff,
    }),
    [
      data,
      loading,
      refreshing,
      error,
      isDemo,
      cachedAt,
      refresh,
      verifyPin,
      saveProgress,
      saveTarget,
      saveStaff,
    ]
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
};

export function useDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error('useDashboard must be used within DashboardProvider');
  }
  return ctx;
}
