import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, MinusCircle, TrendingDown, TrendingUp } from 'lucide-react';
import { MissingStaffType, ProgressStatus } from '../types';
import { getMissingStaffLabel } from '../utils/calculations';
import { formatDeltaPoints } from '../utils/format';

export const ProgressStatusBadge: React.FC<{ status: ProgressStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  const sizeClass = compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  switch (status) {
    case 'green':
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200 font-semibold whitespace-nowrap ${sizeClass}`}
        >
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Đạt
        </span>
      );
    case 'yellow':
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200 font-semibold whitespace-nowrap ${sizeClass}`}
        >
          <Clock className="h-3 w-3 shrink-0" />
          Cần theo dõi
        </span>
      );
    case 'red':
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-red-50 text-red-700 ring-1 ring-inset ring-red-200 font-semibold whitespace-nowrap ${sizeClass}`}
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Cần quan tâm
        </span>
      );
    default:
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200 font-medium whitespace-nowrap ${sizeClass}`}
        >
          <MinusCircle className="h-3 w-3 shrink-0" />
          Chưa có chỉ tiêu
        </span>
      );
  }
};

export const MissingStaffBadge: React.FC<{
  type: MissingStaffType;
  compact?: boolean;
}> = ({ type, compact = false }) => {
  if (type === 'none') return null;
  const label = getMissingStaffLabel(type);
  const sizeClass = compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-orange-50 text-orange-800 ring-1 ring-inset ring-orange-300 font-semibold whitespace-nowrap ${sizeClass}`}
    >
      <AlertTriangle className="h-3 w-3 shrink-0 text-orange-600" />
      {label}
    </span>
  );
};

export const DeltaIndicator: React.FC<{
  delta: number | null;
  suffix?: string;
  compact?: boolean;
}> = ({ delta, suffix = 'so với hôm qua', compact = false }) => {
  if (delta === null || !Number.isFinite(delta)) {
    return (
      <span className="text-xs text-slate-400 tabular-nums">
        {compact ? '—' : 'Chưa có dữ liệu so sánh'}
      </span>
    );
  }

  const rounded = Math.round(delta * 100) / 100;
  if (rounded > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 tabular-nums">
        <TrendingUp className="h-3.5 w-3.5 shrink-0" />
        <span>
          {formatDeltaPoints(rounded)}
          {!compact && suffix ? ` ${suffix}` : ''}
        </span>
      </span>
    );
  }

  if (rounded < 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 tabular-nums">
        <TrendingDown className="h-3.5 w-3.5 shrink-0" />
        <span>
          {formatDeltaPoints(rounded)}
          {!compact && suffix ? ` ${suffix}` : ''}
        </span>
      </span>
    );
  }

  return (
    <span className="text-xs font-medium text-slate-500 tabular-nums">
      {compact ? '0,00 điểm' : `Không đổi ${suffix}`}
    </span>
  );
};

export function getStatusTextColor(status: ProgressStatus): string {
  switch (status) {
    case 'green':
      return 'text-emerald-700';
    case 'yellow':
      return 'text-amber-700';
    case 'red':
      return 'text-red-700';
    default:
      return 'text-slate-500';
  }
}
