import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, FlaskConical, RefreshCw, WifiOff } from 'lucide-react';
import { useDashboard } from '../context/DashboardContext';
import { formatIsoDateTimeVN } from '../utils/format';

export const StatusBanners: React.FC = () => {
  const { isDemo, cachedAt, error, refresh, refreshing } = useDashboard();
  const location = useLocation();

  return (
    <>
      {isDemo && (
        <div
          role="status"
          className="border-b border-amber-300 bg-amber-50 text-amber-950"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3.5 py-2 sm:px-6">
            <div className="flex items-start sm:items-center gap-2 text-xs sm:text-sm">
              <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-amber-950 uppercase">
                <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                DỮ LIỆU MẪU
              </span>
              <span className="text-amber-900 leading-snug">
                Đang hiển thị số liệu giả lập 14 ngày để xem thử giao diện.
              </span>
            </div>
            <Link
              to={location.pathname}
              className="text-xs font-semibold text-amber-900 underline decoration-amber-600/60 underline-offset-2 hover:text-amber-950"
            >
              Thoát chế độ mẫu
            </Link>
          </div>
        </div>
      )}

      {!isDemo && cachedAt && (
        <div
          role="alert"
          className="border-b border-orange-200 bg-orange-50 text-orange-950"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3.5 py-2 sm:px-6">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <WifiOff className="h-4 w-4 shrink-0 text-orange-700" />
              <span>
                <strong>Dữ liệu lưu tạm lúc {formatIsoDateTimeVN(cachedAt)}</strong>
                {error ? ` (${error})` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Thử lại
            </button>
          </div>
        </div>
      )}

      {!isDemo && !cachedAt && error && (
        <div className="border-b border-red-200 bg-red-50 text-red-900">
          <div className="mx-auto flex max-w-7xl items-center gap-2 px-3.5 py-2 text-xs sm:px-6 sm:text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        </div>
      )}
    </>
  );
};
