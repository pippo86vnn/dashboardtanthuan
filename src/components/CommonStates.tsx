import React from 'react';
import { AlertCircle, FlaskConical, RefreshCw } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export const PageSkeleton: React.FC = () => (
  <div className="mx-auto max-w-7xl space-y-5 px-3.5 py-6 sm:px-6 animate-pulse">
    <div className="mx-auto h-4 w-56 rounded-full bg-slate-200" />
    <div className="mx-auto h-8 w-80 max-w-full rounded-xl bg-slate-200" />
    <div className="h-16 rounded-2xl bg-white border border-slate-200/80" />
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="h-56 rounded-2xl bg-white border border-slate-200/80" />
      <div className="h-56 rounded-2xl bg-white border border-slate-200/80" />
    </div>
  </div>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry: () => void;
}> = ({ message, onRetry }) => {
  const location = useLocation();
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-base font-bold text-slate-900">
          Không thể tải dữ liệu báo cáo
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{message}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2A5B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#003A7A] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Thử lại
          </button>
          <Link
            to={`${location.pathname}?demo=1`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
          >
            <FlaskConical className="h-4 w-4" />
            Xem dữ liệu mẫu
          </Link>
        </div>
      </div>
    </div>
  );
};

export const Footer: React.FC = () => (
  <footer className="mt-auto border-t border-slate-200/90 bg-white">
    <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-1.5 px-3.5 py-4 text-center sm:flex-row sm:px-6 sm:text-left">
      <p className="text-xs sm:text-sm font-semibold text-[#0B2A5B]">
        UBND Phường Tân Thuận – Phòng Văn hóa - Xã hội
      </p>
      <p className="text-xs text-slate-500">
        Hệ thống theo dõi tiến độ PCGD-XMC &amp; Thu nhập bình quân (51 khu phố)
      </p>
    </div>
  </footer>
);
