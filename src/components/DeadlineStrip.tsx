import React from 'react';
import { AlertCircle, CalendarClock, Target } from 'lucide-react';
import { DeadlineInfo } from '../types';
import { formatInt } from '../utils/format';

interface DailyRateItem {
  label: string;
  neededPerDay: number | null;
}

interface DeadlineStripProps {
  deadline: DeadlineInfo;
  rates: DailyRateItem[];
}

export const DeadlineStrip: React.FC<DeadlineStripProps> = ({ deadline, rates }) => {
  const isUrgent = deadline.isOverdue || deadline.daysRemaining <= 3;

  return (
    <div
      className={`rounded-2xl border px-4 py-3 sm:px-5 sm:py-3.5 shadow-xs ${
        deadline.isOverdue
          ? 'border-red-300 bg-red-50 text-red-900'
          : isUrgent
            ? 'border-amber-300 bg-amber-50/90 text-amber-950'
            : 'border-blue-200/80 bg-white text-slate-800'
      }`}
    >
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              deadline.isOverdue
                ? 'bg-red-100 text-red-700'
                : isUrgent
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-[#0B2A5B]/10 text-[#0B2A5B]'
            }`}
          >
            {deadline.isOverdue ? (
              <AlertCircle className="h-5 w-5" />
            ) : (
              <CalendarClock className="h-5 w-5" />
            )}
          </div>
          <div>
            <p
              className={`text-sm sm:text-[15px] font-bold ${
                deadline.isOverdue ? 'text-red-700' : 'text-[#0B2A5B]'
              }`}
            >
              {deadline.label}
            </p>
            <p className="text-xs text-slate-500">
              Mốc hoàn thành toàn phường: {deadline.deadlineDisplay}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rates.map((item) => (
            <div
              key={item.label}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium tabular-nums ${
                deadline.isOverdue
                  ? 'bg-white/80 text-red-800 ring-1 ring-red-200'
                  : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200/90'
              }`}
            >
              <Target className="h-3.5 w-3.5 shrink-0 text-[#003A7A]" />
              <span className="font-semibold text-slate-600">{item.label}:</span>
              {item.neededPerDay === null ? (
                <span className="text-slate-500">Chưa có chỉ tiêu</span>
              ) : item.neededPerDay === 0 ? (
                <span className="font-bold text-emerald-700">Đã đạt chỉ tiêu</span>
              ) : (
                <span className="font-bold text-[#0B2A5B]">
                  Cần thêm ~{formatInt(item.neededPerDay)} phiếu/ngày
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
