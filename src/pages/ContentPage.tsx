import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpenCheck, ListChecks, Wallet } from 'lucide-react';
import { useDashboard } from '../context/DashboardContext';
import { ContentType } from '../types';
import {
  computeContentSummary,
  computeTrendSeries,
  getDeadlineInfo,
} from '../utils/calculations';
import { ErrorState, PageSkeleton } from '../components/CommonStates';
import { OverviewTab } from './OverviewTab';
import { KhuPhoTab, KpFilterOption, KpSortOption } from './KhuPhoTab';

interface ContentPageProps {
  content: ContentType;
}

type SubTab = 'overview' | 'khupho';

export const ContentPage: React.FC<ContentPageProps> = ({ content }) => {
  const { data, loading, error, refresh } = useDashboard();
  const [activeTab, setActiveTab] = useState<SubTab>('overview');
  const [kpFilter, setKpFilter] = useState<KpFilterOption>('all');
  const [kpSort, setKpSort] = useState<KpSortOption>('kp_asc');

  // Reset bộ lọc khi chuyển giữa PCGD và TNBQ
  useEffect(() => {
    setActiveTab('overview');
    setKpFilter('all');
    setKpSort('kp_asc');
  }, [content]);

  const summary = useMemo(
    () => (data ? computeContentSummary(data, content) : null),
    [data, content]
  );

  const trendPoints = useMemo(
    () => (data ? computeTrendSeries(data, content) : []),
    [data, content]
  );

  const handleJumpToKhuPho = (filter: KpFilterOption, sort: KpSortOption = 'kp_asc') => {
    setKpFilter(filter);
    setKpSort(sort);
    setActiveTab('khupho');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading && !data) {
    return <PageSkeleton />;
  }

  if (!data || !summary) {
    return (
      <ErrorState
        message={error || 'Không có dữ liệu hiển thị.'}
        onRetry={() => void refresh()}
      />
    );
  }

  const deadline = getDeadlineInfo(data.config.deadline);
  const isPcgd = content === 'PCGD';

  return (
    <div className="flex flex-1 flex-col">
      {/* Thanh tab con ngay dưới header (giống giao diện Sở GDĐT) */}
      <div className="border-b border-slate-200 bg-white shadow-2xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                isPcgd ? 'bg-blue-50 text-[#0B2A5B]' : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              {isPcgd ? (
                <BookOpenCheck className="h-4 w-4" />
              ) : (
                <Wallet className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <span className="block truncate text-sm sm:text-base font-extrabold text-[#0B2A5B]">
                {isPcgd ? 'PCGD-XMC' : 'Thu nhập bình quân'}
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500">
                {isPcgd
                  ? 'Phiếu Phổ cập giáo dục – Xóa mù chữ'
                  : 'Phiếu điều tra Thu nhập bình quân'}
              </span>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Chế độ xem nội dung"
            className="inline-flex rounded-xl bg-slate-100 p-1 text-xs sm:text-sm font-semibold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-white text-[#0B2A5B] shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              Tổng quan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'khupho'}
              onClick={() => setActiveTab('khupho')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                activeTab === 'khupho'
                  ? 'bg-white text-[#0B2A5B] shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="h-4 w-4" />
              Khu phố
              <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[11px] font-bold text-slate-700 tabular-nums">
                {summary.totalKps}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Nội dung từng tab */}
      <main className="mx-auto w-full max-w-7xl px-3.5 py-5 sm:px-6 sm:py-6">
        {activeTab === 'overview' ? (
          <OverviewTab
            content={content}
            summary={summary}
            trendPoints={trendPoints}
            deadline={deadline}
            config={data.config}
            onJumpToKhuPho={handleJumpToKhuPho}
          />
        ) : (
          <KhuPhoTab
            content={content}
            summary={summary}
            config={data.config}
            filter={kpFilter}
            sort={kpSort}
            onFilterChange={setKpFilter}
            onSortChange={setKpSort}
          />
        )}
      </main>
    </div>
  );
};
