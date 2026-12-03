import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  FileCheck2,
  Inbox,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ContentType,
  DashboardConfig,
  DeadlineInfo,
  KpComputedRow,
  TrendPoint,
  WardContentSummary,
} from '../types';
import {
  computeDailyNeeded,
  getAttentionKps,
  getMostImprovedKps,
} from '../utils/calculations';
import {
  formatDateVN,
  formatDeltaCount,
  formatInt,
  formatPercent,
} from '../utils/format';
import { DeadlineStrip } from '../components/DeadlineStrip';
import { ProgressBar } from '../components/ProgressBar';
import {
  DeltaIndicator,
  getStatusTextColor,
  MissingStaffBadge,
} from '../components/StatusBadges';
import { TrendChart } from '../components/TrendChart';
import { KpFilterOption, KpSortOption } from './KhuPhoTab';

interface OverviewTabProps {
  content: ContentType;
  summary: WardContentSummary;
  trendPoints: TrendPoint[];
  deadline: DeadlineInfo;
  config: DashboardConfig;
  onJumpToKhuPho: (filter: KpFilterOption, sort?: KpSortOption) => void;
}

const RankingRow: React.FC<{
  row: KpComputedRow;
  rank: number;
  highlightDelta?: boolean;
}> = ({ row, rank, highlightDelta = false }) => (
  <div className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-600 tabular-nums">
          {rank}
        </span>
        <span className="text-sm font-bold text-[#0B2A5B]">{row.name}</span>
        {row.isMissingStaff && <MissingStaffBadge type={row.missingStaffType} compact />}
      </div>
      <div className="mt-1 pl-6">
        <DeltaIndicator delta={row.chenhLech} compact={false} />
      </div>
    </div>

    <div className="flex items-center gap-3 pl-6 sm:w-44 sm:pl-0 shrink-0">
      <div className="flex-1">
        <ProgressBar percent={row.tienDo} status={row.status} height="sm" />
      </div>
      <span
        className={`w-16 text-right text-sm font-extrabold tabular-nums ${
          highlightDelta ? 'text-emerald-700' : getStatusTextColor(row.status)
        }`}
      >
        {formatPercent(row.tienDo)}
      </span>
    </div>
  </div>
);

export const OverviewTab: React.FC<OverviewTabProps> = ({
  content,
  summary,
  trendPoints,
  deadline,
  onJumpToKhuPho,
}) => {
  const isPcgd = content === 'PCGD';
  const attentionList = useMemo(() => getAttentionKps(summary.rows, 5), [summary.rows]);
  const improvedList = useMemo(() => getMostImprovedKps(summary.rows, 5), [summary.rows]);
  const hasRedKps = useMemo(
    () => summary.rows.some((r) => r.status === 'red'),
    [summary.rows]
  );

  const dailyNeeded = computeDailyNeeded(
    summary.giao.total,
    summary.nhap.total,
    deadline.daysRemaining
  );

  const title = isPcgd
    ? 'Tiến độ thu thập phiếu PCGD-XMC'
    : 'Tiến độ thu thập phiếu Thu nhập bình quân';

  const dateSubtitle = summary.referenceDate
    ? `Số liệu ngày ${formatDateVN(summary.referenceDate)}`
    : 'Chưa có số liệu cập nhật hằng ngày';

  return (
    <div className="space-y-5">
      {/* Tiêu đề trang tổng quan */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B2A5B]">
            {title}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600">{dateSubtitle}</p>
        </div>
        <p className="text-xs text-slate-500 tabular-nums">
          Tổng hợp trên{' '}
          <strong className="font-semibold text-slate-700">
            {summary.kpsWithTarget}/{summary.totalKps}
          </strong>{' '}
          khu phố đã có chỉ tiêu
        </p>
      </div>

      {/* Đếm ngược hạn chót */}
      <DeadlineStrip
        deadline={deadline}
        rates={[
          {
            label: isPcgd ? 'PCGD-XMC' : 'TNBQ',
            neededPerDay: dailyNeeded,
          },
        ]}
      />

      {/* 4 Thẻ KPI */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Phiếu giao */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Phiếu giao (phát ra)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0B2A5B]">
              <ClipboardList className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-[#0B2A5B] tabular-nums">
            {summary.giao.total > 0 ? formatInt(summary.giao.total) : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {summary.kpsWithTarget}/{summary.totalKps} KP đã cập nhật chỉ tiêu
          </p>
          {isPcgd && (
            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 tabular-nums">
              Thường trú: <strong className="text-slate-700">{formatInt(summary.giao.tt)}</strong> · Tạm trú:{' '}
              <strong className="text-slate-700">{formatInt(summary.giao.tm)}</strong>
            </p>
          )}
        </div>

        {/* KPI 2: Phiếu thu vào */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Phiếu thu vào
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Inbox className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <p className="text-2xl sm:text-3xl font-extrabold text-[#0B2A5B] tabular-nums">
              {summary.giao.total > 0 ? formatInt(summary.thu.total) : '—'}
            </p>
            {summary.tyLeThu !== null && (
              <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-xs font-bold text-sky-800 tabular-nums">
                {formatPercent(summary.tyLeThu)} giao
              </span>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <DeltaIndicator delta={summary.thuRateDelta} compact />
            {summary.giao.total > 0 && summary.thuCountDelta !== 0 && (
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                ({formatDeltaCount(summary.thuCountDelta)} phiếu so với hôm qua)
              </span>
            )}
          </div>
          {isPcgd && (
            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 tabular-nums">
              Thường trú: <strong className="text-slate-700">{formatInt(summary.thu.tt)}</strong> · Tạm trú:{' '}
              <strong className="text-slate-700">{formatInt(summary.thu.tm)}</strong>
            </p>
          )}
        </div>

        {/* KPI 3: Đã nhập liệu */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Đã nhập liệu
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <FileCheck2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
            <p className="text-2xl sm:text-3xl font-extrabold text-[#0B2A5B] tabular-nums">
              {summary.giao.total > 0 ? formatInt(summary.nhap.total) : '—'}
            </p>
            {summary.tienDo !== null && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                  summary.status === 'green'
                    ? 'bg-emerald-50 text-emerald-800'
                    : summary.status === 'yellow'
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-red-50 text-red-700'
                }`}
              >
                {formatPercent(summary.tienDo)} giao
              </span>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-xs text-slate-600 tabular-nums">
              Nhập/thu:{' '}
              <strong className="font-semibold text-slate-800">
                {formatPercent(summary.tyLeNhapTrenThu)}
              </strong>
            </span>
            <span className="text-slate-300">·</span>
            <DeltaIndicator delta={summary.chenhLech} compact />
          </div>
          {isPcgd && (
            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 tabular-nums">
              Thường trú: <strong className="text-slate-700">{formatInt(summary.nhap.tt)}</strong> · Tạm trú:{' '}
              <strong className="text-slate-700">{formatInt(summary.nhap.tm)}</strong>
            </p>
          )}
        </div>

        {/* KPI 4: KP thiếu nhân sự */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                KP thiếu nhân sự
              </span>
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  summary.missingStaffCount > 0
                    ? 'bg-orange-50 text-orange-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <Users className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <p
                className={`text-2xl sm:text-3xl font-extrabold tabular-nums ${
                  summary.missingStaffCount > 0 ? 'text-orange-700' : 'text-emerald-700'
                }`}
              >
                {summary.missingStaffCount}
              </p>
              <span className="text-base font-bold text-slate-400 tabular-nums">
                /{summary.totalKps} KP
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
              Thiếu ĐTV: <strong className="text-slate-800">{summary.missingDtvCount}</strong> · Thiếu nhập liệu:{' '}
              <strong className="text-slate-800">{summary.missingDataEntryCount}</strong>
            </p>
          </div>
          <div className="mt-2 border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={() => onJumpToKhuPho('missing_staff', 'kp_asc')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0B2A5B] hover:text-[#003A7A] cursor-pointer"
            >
              Lọc KP thiếu nhân sự
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Biểu đồ xu hướng 14 ngày */}
      <TrendChart points={trendPoints} />

      {/* Hai bảng xếp hạng song song */}
      <section className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
        {/* Khu phố cần quan tâm */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#0B2A5B]">
                  Khu phố cần quan tâm
                </h3>
                <p className="text-[11px] text-slate-500">
                  5 KP tiến độ thấp nhất (ưu tiên KP thiếu nhân sự)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onJumpToKhuPho(hasRedKps ? 'red' : 'all', 'progress_asc')
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-[#0B2A5B] hover:bg-blue-50 cursor-pointer"
            >
              Xem tất cả
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {attentionList.length === 0 ? (
            <p className="py-8 text-center text-xs sm:text-sm text-slate-500">
              Chưa có khu phố nào được giao chỉ tiêu để xếp hạng.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {attentionList.map((row, idx) => (
                <RankingRow key={row.kpId} row={row} rank={idx + 1} />
              ))}
            </div>
          )}
        </div>

        {/* Khu phố tiến nhiều nhất */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#0B2A5B]">
                  Khu phố tiến nhiều nhất
                </h3>
                <p className="text-[11px] text-slate-500">
                  5 KP tăng điểm tiến độ nhiều nhất so với hôm qua
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onJumpToKhuPho('all', 'progress_desc')}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-[#0B2A5B] hover:bg-blue-50 cursor-pointer"
            >
              Xem tất cả
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {improvedList.length === 0 ? (
            <p className="py-8 text-center text-xs sm:text-sm text-slate-500">
              Chưa có khu phố tăng tiến độ so với ngày trước đó.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {improvedList.map((row, idx) => (
                <RankingRow key={row.kpId} row={row} rank={idx + 1} highlightDelta />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
