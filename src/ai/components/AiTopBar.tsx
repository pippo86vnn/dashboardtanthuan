import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  CheckSquare,
  Download,
  KeyRound,
  LogOut,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AiConfig, ApiMode, KeySlotStatus } from '../types';

export type AiTabKey = 'upload' | 'review' | 'benchmark' | 'export' | 'config';

interface AiTopBarProps {
  activeTab: AiTabKey;
  onTabChange: (tab: AiTabKey) => void;
  apiMode: ApiMode;
  onApiModeChange: (mode: ApiMode) => void;
  selectedModelId: string;
  onSelectedModelChange: (modelId: string) => void;
  config: AiConfig;
  keys: KeySlotStatus[];
  freePrivacyAccepted: boolean;
  onFreePrivacyChange: (checked: boolean) => void;
  pendingReviewCount: number;
  isDemo: boolean;
  onLogout: () => void;
}

export const AiTopBar: React.FC<AiTopBarProps> = ({
  activeTab,
  onTabChange,
  apiMode,
  onApiModeChange,
  selectedModelId,
  onSelectedModelChange,
  config,
  keys,
  freePrivacyAccepted,
  onFreePrivacyChange,
  pendingReviewCount,
  isDemo,
  onLogout,
}) => {
  const demoQuery = isDemo ? '?demo=1' : '';
  const visibleKeys = keys.filter((k) => k.mode === apiMode);

  const tabs: Array<{ key: AiTabKey; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { key: 'upload', label: 'Tải phiếu', icon: Upload },
    { key: 'review', label: 'Đối chiếu', icon: CheckSquare, badge: pendingReviewCount > 0 ? pendingReviewCount : undefined },
    { key: 'benchmark', label: 'So sánh model', icon: BarChart2 },
    { key: 'export', label: 'Xuất file', icon: Download },
    { key: 'config', label: 'Cấu hình', icon: Settings },
  ];

  return (
    <div className="space-y-3">
      {/* Thanh tiêu đề & chọn Chế độ A/B + Model */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to={`/admin${demoQuery}`}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-[#0B2A5B]"
              title="Quay lại trang Quản trị"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold text-[#0B2A5B] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
                  Nhập liệu phiếu PCGD-XMC bằng AI
                </h1>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#003A7A] ring-1 ring-blue-200">
                  Giai đoạn test – Chỉ Admin
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Trích xuất 2 mặt phiếu bằng Gemini API · Đối chiếu 2 cột · So sánh model · Xuất 51 cột MauNhapLieu
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </div>

        {/* Điều khiển Chế độ A/B + Model + Trạng thái key */}
        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Chọn chế độ A / B */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => onApiModeChange('free')}
                className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  apiMode === 'free'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chế độ A – Free (3 key)
              </button>
              <button
                type="button"
                onClick={() => onApiModeChange('paid')}
                className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  apiMode === 'paid'
                    ? 'bg-[#0B2A5B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chế độ B – Trả phí (1 key)
              </button>
            </div>

            {/* Chọn model chạy */}
            <div className="flex w-full sm:w-auto min-w-0 items-center gap-1.5">
              <label htmlFor="ai-topbar-model" className="shrink-0 text-xs font-semibold text-slate-600">
                Model:
              </label>
              <select
                id="ai-topbar-model"
                value={selectedModelId}
                onChange={(e) => onSelectedModelChange(e.target.value)}
                className="min-w-0 max-w-full flex-1 sm:flex-none rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B2A5B] focus:border-[#0B2A5B] focus:outline-none truncate"
              >
                {config.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id}){m.needsVerification ? ' [XÁC MINH]' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bộ đếm lượt/ngày của các key đang hoạt động */}
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleKeys.map((k) => {
              const isCooled = Boolean(k.cooldownUntil && Date.parse(k.cooldownUntil) > Date.now());
              const isAuthErr = k.cooldownReason === 'auth_error';
              return (
                <span
                  key={k.slot}
                  title={`${k.propertyName}${k.last4 ? ` (••••${k.last4})` : ''} – ${k.checkMessage || ''}`}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums ring-1 ${
                    !k.configured
                      ? 'bg-slate-100 text-slate-400 ring-slate-200'
                      : isAuthErr
                        ? 'bg-red-50 text-red-700 ring-red-200'
                        : isCooled
                          ? 'bg-orange-50 text-orange-800 ring-orange-200'
                          : 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                  }`}
                >
                  <KeyRound className="h-3 w-3 shrink-0" />
                  <span>{k.slot}</span>
                  {k.configured ? (
                    <>
                      <span className="opacity-70">
                        {k.mode === 'free'
                          ? `${k.usedToday}/${k.dailySoftLimit}`
                          : `${k.usedToday} lượt`}
                      </span>
                      {isAuthErr && <span className="font-bold">(Lỗi)</span>}
                      {isCooled && !isAuthErr && (
                        <span className="font-bold">
                          ({k.cooldownReason === 'daily' ? 'Hết ngày' : 'Chờ'})
                        </span>
                      )}
                    </>
                  ) : (
                    <span>Chưa cài</span>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Cảnh báo quyền riêng tư BẮT BUỘC (Mục 2) */}
      {apiMode === 'free' ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-amber-950 shadow-xs flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-xs sm:text-sm">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold text-amber-950">
                Gói free có thể được Google dùng để cải thiện sản phẩm. Chỉ tải phiếu mẫu hoặc phiếu đã che thông tin công dân.
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                {config.autoFallbackToPaid
                  ? 'Đang BẬT tự chuyển sang gói trả phí khi cả 3 key free hết hạn mức.'
                  : 'Khi cả 3 key free hết hạn mức, hàng đợi sẽ tự tạm dừng (không tự sang trả phí).'}
              </p>
            </div>
          </div>
          <label className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-400 bg-white px-3 py-2 text-xs font-extrabold text-amber-950 cursor-pointer select-none shadow-2xs">
            <input
              type="checkbox"
              checked={freePrivacyAccepted}
              onChange={(e) => onFreePrivacyChange(e.target.checked)}
              className="h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
            />
            Tôi xác nhận đây là dữ liệu thử
          </label>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs sm:text-sm text-emerald-950 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            <strong>Chế độ B – Trả phí:</strong> dữ liệu gửi qua gói trả phí (<code>GEMINI_PAID_1</code>, song song tối đa {config.paidConcurrency} luồng). Phù hợp dùng cho phiếu dữ liệu thật.
          </span>
        </div>
      )}

      {/* Thanh 5 Tab chức năng */}
      <div className="overflow-x-auto no-scrollbar">
        <div className="inline-flex w-max min-w-full sm:min-w-0 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-2xs gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange(tab.key)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-[#0B2A5B] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] font-extrabold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
