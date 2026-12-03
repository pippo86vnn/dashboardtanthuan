import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  FileCheck2,
  Wallet,
} from 'lucide-react';
import { useDashboard } from '../context/DashboardContext';
import {
  computeContentSummary,
  computeDailyNeeded,
  getDeadlineInfo,
} from '../utils/calculations';
import { formatDateVN, formatInt, formatIsoDateVN, formatPercent } from '../utils/format';
import { DeadlineStrip } from '../components/DeadlineStrip';
import { ProgressBar } from '../components/ProgressBar';
import {
  DeltaIndicator,
  getStatusTextColor,
  ProgressStatusBadge,
} from '../components/StatusBadges';
import { ErrorState, PageSkeleton } from '../components/CommonStates';
import { WardContentSummary } from '../types';

interface ContentSummaryCardProps {
  title: string;
  subtitle: string;
  to: string;
  icon: React.ReactNode;
  iconBg: string;
  summary: WardContentSummary;
}

const ContentSummaryCard: React.FC<ContentSummaryCardProps> = ({
  title,
  subtitle,
  to,
  icon,
  iconBg,
  summary,
}) => {
  const hasTarget = summary.giao.total > 0;

  return (
    <Link
      to={to}
      className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs transition-all hover:border-[#0B2A5B]/30 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/30"
    >
      <div>
        {/* Đầu thẻ: Icon + Nhãn năm 2026 */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
            >
              {icon}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#0B2A5B] leading-snug group-hover:text-[#003A7A]">
                {title}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-500">{subtitle}</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-[#EEF4FB] px-2.5 py-1 text-xs font-bold text-[#0B2A5B] ring-1 ring-inset ring-blue-200/80">
            2026
          </span>
        </div>

        {/* Con số % tiến độ lớn */}
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            {hasTarget ? (
              <>
                <span
                  className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${getStatusTextColor(
                    summary.status
                  )}`}
                >
                  {formatPercent(summary.tienDo)}
                </span>
                <span className="text-xs sm:text-sm font-medium text-slate-500">
                  đã nhập liệu
                </span>
              </>
            ) : (
              <span className="text-xl sm:text-2xl font-bold text-slate-400">
                Chưa có chỉ tiêu
              </span>
            )}
          </div>
          <ProgressStatusBadge status={summary.status} />
        </div>

        {/* Thanh tiến độ */}
        <div className="mt-3">
          <ProgressBar percent={summary.tienDo} status={summary.status} height="lg" />
        </div>

        {/* Chênh lệch so với hôm qua */}
        <div className="mt-3">
          <DeltaIndicator delta={summary.chenhLech} />
        </div>

        {/* Tóm tắt số phiếu và nhân sự */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-700 ring-1 ring-inset ring-slate-200/70">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <FileCheck2 className="h-4 w-4 shrink-0 text-[#0B2A5B]" />
            {hasTarget ? (
              <>
                <strong className="font-bold text-[#0B2A5B]">
                  {formatInt(summary.nhap.total)}/{formatInt(summary.giao.total)}
                </strong>{' '}
                phiếu đã nhập liệu
              </>
            ) : (
              <span>Chưa cập nhật phiếu giao</span>
            )}
          </span>
          <span className="text-slate-300 hidden sm:inline">·</span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <AlertTriangle
              className={`h-4 w-4 shrink-0 ${
                summary.missingStaffCount > 0 ? 'text-orange-600' : 'text-emerald-600'
              }`}
            />
            <strong
              className={`font-bold ${
                summary.missingStaffCount > 0 ? 'text-orange-700' : 'text-emerald-700'
              }`}
            >
              {summary.missingStaffCount}/{summary.totalKps} KP
            </strong>{' '}
            thiếu nhân sự
          </span>
        </div>
      </div>

      {/* Link Xem chi tiết */}
      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
        <span className="text-xs text-slate-500 tabular-nums">
          {summary.kpsWithTarget}/{summary.totalKps} KP đã giao chỉ tiêu
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-bold text-[#0B2A5B] transition-transform group-hover:translate-x-0.5">
          Xem chi tiết
          <ArrowRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
};

export const HomePage: React.FC = () => {
  const { data, loading, error, isDemo, refresh } = useDashboard();
  const demoQuery = isDemo ? '?demo=1' : '';

  const pcgdSummary = useMemo(
    () => (data ? computeContentSummary(data, 'PCGD') : null),
    [data]
  );
  const tnbqSummary = useMemo(
    () => (data ? computeContentSummary(data, 'TNBQ') : null),
    [data]
  );

  if (loading && !data) {
    return <PageSkeleton />;
  }

  if (!data || !pcgdSummary || !tnbqSummary) {
    return (
      <ErrorState
        message={error || 'Không có dữ liệu hiển thị.'}
        onRetry={() => void refresh()}
      />
    );
  }

  const deadline = getDeadlineInfo(data.config.deadline);
  const latestDataDate =
    [pcgdSummary.referenceDate, tnbqSummary.referenceDate]
      .filter((d): d is string => Boolean(d))
      .sort()
      .pop() || null;

  const updatedDisplay = latestDataDate
    ? formatDateVN(latestDataDate)
    : formatIsoDateVN(data.updatedAt);

  const pcgdDaily = computeDailyNeeded(
    pcgdSummary.giao.total,
    pcgdSummary.nhap.total,
    deadline.daysRemaining
  );
  const tnbqDaily = computeDailyNeeded(
    tnbqSummary.giao.total,
    tnbqSummary.nhap.total,
    deadline.daysRemaining
  );

  return (
    <main className="mx-auto w-full max-w-7xl px-3.5 py-6 sm:px-6 sm:py-8">
      {/* Tiêu đề trung tâm */}
      <section className="mx-auto max-w-3xl text-center">
        <p className="text-[11px] sm:text-xs font-bold tracking-[0.16em] text-[#003A7A] uppercase">
          THEO DÕI TIẾN ĐỘ · BÁO CÁO HẰNG NGÀY
        </p>
        <h1 className="mt-2 text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#0B2A5B] leading-tight">
          Theo dõi tiến độ điều tra Phường Tân Thuận
        </h1>
        <p className="mt-2 text-xs sm:text-sm text-slate-600">
          Số liệu cập nhật đến <strong className="font-semibold text-slate-800">{updatedDisplay}</strong> · 2 nội dung đang theo dõi
        </p>
      </section>

      {/* Dải đếm ngược hạn chót */}
      <section className="mt-5 sm:mt-6">
        <DeadlineStrip
          deadline={deadline}
          rates={[
            { label: 'PCGD-XMC', neededPerDay: pcgdDaily },
            { label: 'Thu nhập BQ', neededPerDay: tnbqDaily },
          ]}
        />
      </section>

      {/* 2 thẻ nội dung lớn */}
      <section className="mt-5 sm:mt-6 grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
        <ContentSummaryCard
          title="PCGD-XMC"
          subtitle="Phiếu Phổ cập giáo dục – Xóa mù chữ"
          to={`/pcgd${demoQuery}`}
          icon={<BookOpenCheck className="h-6 w-6 text-[#0B2A5B]" />}
          iconBg="bg-blue-50 ring-1 ring-blue-200/80"
          summary={pcgdSummary}
        />

        <ContentSummaryCard
          title="TNBQ"
          subtitle="Phiếu điều tra Thu nhập bình quân"
          to={`/tnbq${demoQuery}`}
          icon={<Wallet className="h-6 w-6 text-emerald-800" />}
          iconBg="bg-emerald-50 ring-1 ring-emerald-200/80"
          summary={tnbqSummary}
        />
      </section>

      {/* Ghi chú ngưỡng màu */}
      <section className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-xl border border-slate-200/80 bg-white/80 px-4 py-3 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Quy ước mức tiến độ:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          Đạt (≥ {data.config.yellowBelow}%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Cần theo dõi ({data.config.redBelow}% – &lt;{data.config.yellowBelow}%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
          Cần quan tâm (&lt; {data.config.redBelow}%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          Chưa có chỉ tiêu
        </span>
      </section>
    </main>
  );
};
