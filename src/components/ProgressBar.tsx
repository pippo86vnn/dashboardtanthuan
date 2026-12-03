import React from 'react';
import { ProgressStatus } from '../types';

interface ProgressBarProps {
  percent: number | null;
  status: ProgressStatus;
  height?: 'sm' | 'md' | 'lg';
  className?: string;
}

const BAR_COLORS: Record<ProgressStatus, string> = {
  green: 'bg-emerald-600',
  yellow: 'bg-amber-500',
  red: 'bg-red-600',
  no_target: 'bg-slate-300',
};

const HEIGHT_CLASS = {
  sm: 'h-2',
  md: 'h-2.5',
  lg: 'h-3',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  percent,
  status,
  height = 'md',
  className = '',
}) => {
  const clamped =
    percent === null || !Number.isFinite(percent)
      ? 0
      : Math.max(0, Math.min(100, percent));

  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-slate-200/90 ${HEIGHT_CLASS[height]} ${className}`}
      role="progressbar"
      aria-valuenow={percent !== null ? Math.round(clamped) : undefined}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all duration-500 ease-out ${BAR_COLORS[status]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
