import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Search,
  X,
} from 'lucide-react';
import {
  ContentType,
  DashboardConfig,
  KpComputedRow,
  WardContentSummary,
} from '../types';
import {
  formatDateVN,
  formatInt,
  formatPercent,
  normalizeVietnameseSearch,
} from '../utils/format';
import { ProgressBar } from '../components/ProgressBar';
import {
  DeltaIndicator,
  getStatusTextColor,
  MissingStaffBadge,
  ProgressStatusBadge,
} from '../components/StatusBadges';

export type KpFilterOption =
  | 'all'
  | 'missing_staff'
  | 'red'
  | 'yellow'
  | 'green'
  | 'no_target';

export type KpSortOption = 'kp_asc' | 'progress_asc' | 'progress_desc';

interface KhuPhoTabProps {
  content: ContentType;
  summary: WardContentSummary;
  config: DashboardConfig;
  filter: KpFilterOption;
  sort: KpSortOption;
  onFilterChange: (f: KpFilterOption) => void;
  onSortChange: (s: KpSortOption) => void;
}

const StaffCell: React.FC<{ value: string }> = ({ value }) => {
  if (value.trim()) {
    return <span className="text-slate-800">{value}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 font-medium text-orange-700">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-orange-500" />
      Chưa có
    </span>
  );
};

const PcgdBreakdownPanel: React.FC<{ row: KpComputedRow }> = ({ row }) => {
  const ttThuRate = row.giao.tt > 0 ? (row.thu.tt / row.giao.tt) * 100 : null;
  const ttNhapRate = row.giao.tt > 0 ? (row.nhap.tt / row.giao.tt) * 100 : null;
  const tmThuRate = row.giao.tm > 0 ? (row.thu.tm / row.giao.tm) * 100 : null;
  const tmNhapRate = row.giao.tm > 0 ? (row.nhap.tm / row.giao.tm) * 100 : null;

  return (
    <div className="rounded-xl border border-blue-200/80 bg-[#F8FBFF] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-blue-100">
        <span className="font-bold text-[#0B2A5B]">
          Chi tiết PCGD-XMC – {row.name} (tách Thường trú / Tạm trú)
        </span>
        <span className="text-slate-500">
          {row.latestDate
            ? `Cập nhật gần nhất: ${formatDateVN(row.latestDate)}`
            : 'Chưa có số liệu báo cáo'}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* Thường trú */}
        <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200/80">
          <p className="font-bold text-[#0B2A5B]">Thường trú</p>
          <div className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
            <div>
              <p className="text-[11px] text-slate-500">Giao</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {row.hasTarget ? formatInt(row.giao.tt) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Thu vào</p>
              <p className="mt-0.5 text-sm font-bold text-sky-800">
                {formatInt(row.thu.tt)}
              </p>
              <p className="text-[10px] text-slate-500">{formatPercent(ttThuRate)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Nhập liệu</p>
              <p className="mt-0.5 text-sm font-bold text-emerald-800">
                {formatInt(row.nhap.tt)}
              </p>
              <p className="text-[10px] text-slate-500">{formatPercent(ttNhapRate)}</p>
            </div>
          </div>
        </div>

        {/* Tạm trú */}
        <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200/80">
          <p className="font-bold text-[#0B2A5B]">Tạm trú</p>
          <div className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
            <div>
              <p className="text-[11px] text-slate-500">Giao</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {row.hasTarget ? formatInt(row.giao.tm) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Thu vào</p>
              <p className="mt-0.5 text-sm font-bold text-sky-800">
                {formatInt(row.thu.tm)}
              </p>
              <p className="text-[10px] text-slate-500">{formatPercent(tmThuRate)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Nhập liệu</p>
              <p className="mt-0.5 text-sm font-bold text-emerald-800">
                {formatInt(row.nhap.tm)}
              </p>
              <p className="text-[10px] text-slate-500">{formatPercent(tmNhapRate)}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const KhuPhoTab: React.FC<KhuPhoTabProps> = ({
  content,
  summary,
  config,
  filter,
  sort,
  onFilterChange,
  onSortChange,
}) => {
  const isPcgd = content === 'PCGD';
  const [search, setSearch] = useState('');
  const [expandedKpId, setExpandedKpId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let missing = 0;
    let red = 0;
    let yellow = 0;
    let green = 0;
    let noTarget = 0;
    for (const r of summary.rows) {
      if (r.isMissingStaff) missing++;
      if (r.status === 'red') red++;
      else if (r.status === 'yellow') yellow++;
      else if (r.status === 'green') green++;
      else noTarget++;
    }
    return { all: summary.rows.length, missing, red, yellow, green, noTarget };
  }, [summary.rows]);

  const filteredRows = useMemo(() => {
    const q = normalizeVietnameseSearch(search);

    const list = summary.rows.filter((r) => {
      if (filter === 'missing_staff' && !r.isMissingStaff) return false;
      if (filter === 'red' && r.status !== 'red') return false;
      if (filter === 'yellow' && r.status !== 'yellow') return false;
      if (filter === 'green' && r.status !== 'green') return false;
      if (filter === 'no_target' && r.status !== 'no_target') return false;

      if (!q) return true;
      const haystack = normalizeVietnameseSearch(
        `${r.kpId} ${r.name} ${r.kpNumber} ${r.dtv} ${r.dataEntry}`
      );
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      if (sort === 'kp_asc') return a.kpNumber - b.kpNumber;
      // Đưa các KP chưa có chỉ tiêu xuống cuối khi sắp xếp theo tiến độ
      if (a.tienDo === null && b.tienDo === null) return a.kpNumber - b.kpNumber;
      if (a.tienDo === null) return 1;
      if (b.tienDo === null) return -1;
      const diff =
        sort === 'progress_asc' ? a.tienDo - b.tienDo : b.tienDo - a.tienDo;
      if (Math.abs(diff) > 0.0001) return diff;
      return a.kpNumber - b.kpNumber;
    });
  }, [summary.rows, filter, sort, search]);

  const filterButtons: Array<{
    key: KpFilterOption;
    label: string;
    count: number;
    activeClass: string;
  }> = [
    {
      key: 'all',
      label: 'Tất cả',
      count: counts.all,
      activeClass: 'bg-[#0B2A5B] text-white border-[#0B2A5B]',
    },
    {
      key: 'missing_staff',
      label: 'Thiếu nhân sự',
      count: counts.missing,
      activeClass: 'bg-orange-600 text-white border-orange-600',
    },
    {
      key: 'red',
      label: `Đỏ (<${config.redBelow}%)`,
      count: counts.red,
      activeClass: 'bg-red-600 text-white border-red-600',
    },
    {
      key: 'yellow',
      label: `Vàng (${config.redBelow}–<${config.yellowBelow}%)`,
      count: counts.yellow,
      activeClass: 'bg-amber-500 text-white border-amber-500',
    },
    {
      key: 'green',
      label: `Xanh (≥${config.yellowBelow}%)`,
      count: counts.green,
      activeClass: 'bg-emerald-600 text-white border-emerald-600',
    },
    {
      key: 'no_target',
      label: 'Chưa có chỉ tiêu',
      count: counts.noTarget,
      activeClass: 'bg-slate-700 text-white border-slate-700',
    },
  ];

  const toggleExpand = (kpId: string) => {
    if (!isPcgd) return;
    setExpandedKpId((prev) => (prev === kpId ? null : kpId));
  };

  return (
    <div className="space-y-4">
      {/* Thanh tìm kiếm, bộ lọc và sắp xếp */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm số khu phố (vd: KP05, 14) hoặc tên ĐTV, người nhập liệu..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2A5B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ArrowUpDown className="h-4 w-4 text-slate-400 shrink-0" />
            <select
              aria-label="Sắp xếp danh sách khu phố"
              value={sort}
              onChange={(e) => onSortChange(e.target.value as KpSortOption)}
              className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15 cursor-pointer"
            >
              <option value="kp_asc">Sắp xếp: Số KP (1–51)</option>
              <option value="progress_asc">Tiến độ: Thấp đến cao</option>
              <option value="progress_desc">Tiến độ: Cao đến thấp</option>
            </select>
          </div>
        </div>

        {/* Bộ lọc nhanh */}
        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const active = filter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => onFilterChange(btn.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? btn.activeClass
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-slate-500">
          <span className="tabular-nums">
            Đang hiển thị <strong className="text-slate-800">{filteredRows.length}</strong> /{' '}
            {summary.totalKps} khu phố
          </span>
          {isPcgd && (
            <span className="text-[#003A7A] font-medium">
              Bấm vào từng khu phố để xem chi tiết Thường trú / Tạm trú
            </span>
          )}
        </div>
      </div>

      {/* MOBILE & TABLET VIEW (< lg): Thẻ tổng toàn phường + Danh sách thẻ gọn */}
      <div className="space-y-3 lg:hidden">
        {/* Dòng tổng cộng toàn phường ghim đầu danh sách */}
        <div className="sticky top-0 z-10 rounded-2xl border-2 border-[#0B2A5B]/25 bg-[#EEF4FB] p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-extrabold text-[#0B2A5B]">
                Tổng cộng toàn phường
              </p>
              <p className="text-[11px] text-slate-600 tabular-nums">
                {summary.kpsWithTarget}/{summary.totalKps} KP có chỉ tiêu ·{' '}
                {summary.missingStaffCount} KP thiếu nhân sự
              </p>
            </div>
            <ProgressStatusBadge status={summary.status} compact />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-white/85 p-2.5 text-center tabular-nums">
            <div>
              <p className="text-[10px] font-medium text-slate-500 uppercase">Giao</p>
              <p className="text-sm font-extrabold text-[#0B2A5B]">
                {summary.giao.total > 0 ? formatInt(summary.giao.total) : '—'}
              </p>
            </div>
            <div className="border-x border-slate-200/80">
              <p className="text-[10px] font-medium text-slate-500 uppercase">Thu vào</p>
              <p className="text-sm font-extrabold text-sky-800">
                {summary.giao.total > 0 ? formatInt(summary.thu.total) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium text-slate-500 uppercase">Nhập liệu</p>
              <p className="text-sm font-extrabold text-emerald-800">
                {summary.giao.total > 0 ? formatInt(summary.nhap.total) : '—'}
              </p>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-3">
            <div className="flex-1">
              <ProgressBar percent={summary.tienDo} status={summary.status} height="md" />
            </div>
            <span
              className={`text-sm font-extrabold tabular-nums ${getStatusTextColor(
                summary.status
              )}`}
            >
              {formatPercent(summary.tienDo)}
            </span>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Không tìm thấy khu phố phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          filteredRows.map((row) => {
            const expanded = expandedKpId === row.kpId;
            return (
              <div
                key={row.kpId}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
              >
                <div
                  role={isPcgd ? 'button' : undefined}
                  tabIndex={isPcgd ? 0 : undefined}
                  onClick={() => toggleExpand(row.kpId)}
                  onKeyDown={(e) => {
                    if (isPcgd && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      toggleExpand(row.kpId);
                    }
                  }}
                  className={isPcgd ? 'cursor-pointer' : ''}
                >
                  {/* Dòng 1: Tên KP + Trạng thái */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-base font-extrabold text-[#0B2A5B]">
                          {row.name}
                        </h3>
                        <span className="text-xs font-medium text-slate-400">
                          ({row.kpId})
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <ProgressStatusBadge status={row.status} compact />
                        {row.isMissingStaff && (
                          <MissingStaffBadge type={row.missingStaffType} compact />
                        )}
                      </div>
                    </div>

                    {isPcgd && (
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                        {expanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    )}
                  </div>

                  {/* Dòng 2: Nhân sự */}
                  <div className="mt-3 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 shrink-0">ĐTV:</span>
                      <StaffCell value={row.dtv} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 shrink-0">Nhập liệu:</span>
                      <StaffCell value={row.dataEntry} />
                    </div>
                  </div>

                  {/* Dòng 3: 3 số liệu Giao / Thu / Nhập */}
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center tabular-nums">
                    <div>
                      <p className="text-[10px] font-medium text-slate-500 uppercase">
                        Giao
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900">
                        {row.hasTarget ? formatInt(row.giao.total) : '—'}
                      </p>
                    </div>
                    <div className="border-x border-slate-200/80">
                      <p className="text-[10px] font-medium text-slate-500 uppercase">
                        Thu vào
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-sky-800">
                        {row.hasData || row.hasTarget ? formatInt(row.thu.total) : '—'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {formatPercent(row.tyLeThu)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500 uppercase">
                        Nhập liệu
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-emerald-800">
                        {row.hasData || row.hasTarget ? formatInt(row.nhap.total) : '—'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        N/T: {formatPercent(row.tyLeNhapTrenThu)}
                      </p>
                    </div>
                  </div>

                  {/* Dòng 4: Thanh tiến độ + % + Chênh lệch */}
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex-1">
                      <ProgressBar percent={row.tienDo} status={row.status} height="sm" />
                    </div>
                    <span
                      className={`w-16 text-right text-sm font-extrabold tabular-nums ${getStatusTextColor(
                        row.status
                      )}`}
                    >
                      {formatPercent(row.tienDo)}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <DeltaIndicator delta={row.chenhLech} />
                    {!row.hasData && row.hasTarget && (
                      <span className="italic text-slate-400">Chưa có số liệu</span>
                    )}
                  </div>
                </div>

                {/* Khay chi tiết thường trú / tạm trú cho PCGD */}
                {isPcgd && expanded && (
                  <div className="mt-3">
                    <PcgdBreakdownPanel row={row} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* DESKTOP VIEW (>= lg): Bảng 51 dòng với dòng Tổng cộng toàn phường sticky ở đầu bảng */}
      <div className="hidden lg:block rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
        <div className="max-h-[75vh] overflow-y-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-20">
              <tr className="bg-[#0B2A5B] text-xs font-semibold text-white uppercase tracking-wide">
                <th className="py-3 pl-4 pr-2 w-32">Khu phố</th>
                <th className="py-3 px-2">Điều tra viên</th>
                <th className="py-3 px-2">Người nhập liệu</th>
                <th className="py-3 px-2 text-right w-20">Giao</th>
                <th className="py-3 px-2 text-right w-24">Thu vào</th>
                <th className="py-3 px-2 text-right w-24">Nhập liệu</th>
                <th className="py-3 px-3 w-44">Tiến độ</th>
                <th className="py-3 pl-2 pr-4 w-48">Trạng thái</th>
              </tr>

              {/* Dòng Tổng cộng toàn phường cố định ngay dưới tiêu đề cột */}
              <tr className="border-b-2 border-[#0B2A5B]/20 bg-[#EEF4FB] text-xs font-bold text-[#0B2A5B] shadow-xs">
                <td className="py-3 pl-4 pr-2">
                  <div>Tổng toàn phường</div>
                  <div className="text-[11px] font-medium text-slate-600 tabular-nums">
                    {summary.kpsWithTarget}/{summary.totalKps} KP có chỉ tiêu
                  </div>
                </td>
                <td className="py-3 px-2 text-slate-600 font-medium tabular-nums">
                  {summary.totalKps - summary.missingDtvCount}/{summary.totalKps} có ĐTV
                </td>
                <td className="py-3 px-2 text-orange-700 font-semibold tabular-nums">
                  Thiếu nhập liệu: {summary.missingDataEntryCount}/{summary.totalKps}
                </td>
                <td className="py-3 px-2 text-right text-sm font-extrabold tabular-nums">
                  {summary.giao.total > 0 ? formatInt(summary.giao.total) : '—'}
                </td>
                <td className="py-3 px-2 text-right tabular-nums">
                  <div className="text-sm font-extrabold text-sky-900">
                    {summary.giao.total > 0 ? formatInt(summary.thu.total) : '—'}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600">
                    {formatPercent(summary.tyLeThu)}
                  </div>
                </td>
                <td className="py-3 px-2 text-right tabular-nums">
                  <div className="text-sm font-extrabold text-emerald-900">
                    {summary.giao.total > 0 ? formatInt(summary.nhap.total) : '—'}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600">
                    N/T: {formatPercent(summary.tyLeNhapTrenThu)}
                  </div>
                </td>
                <td className="py-3 px-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <ProgressBar
                        percent={summary.tienDo}
                        status={summary.status}
                        height="sm"
                      />
                    </div>
                    <span
                      className={`w-14 text-right text-xs font-extrabold tabular-nums ${getStatusTextColor(
                        summary.status
                      )}`}
                    >
                      {formatPercent(summary.tienDo)}
                    </span>
                  </div>
                  <div className="mt-1">
                    <DeltaIndicator delta={summary.chenhLech} compact />
                  </div>
                </td>
                <td className="py-3 pl-2 pr-4">
                  <ProgressStatusBadge status={summary.status} compact />
                </td>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-sm text-slate-500"
                  >
                    Không tìm thấy khu phố phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const expanded = expandedKpId === row.kpId;
                  return (
                    <React.Fragment key={row.kpId}>
                      <tr
                        onClick={() => toggleExpand(row.kpId)}
                        className={`transition-colors ${
                          isPcgd ? 'cursor-pointer hover:bg-blue-50/50' : 'hover:bg-slate-50/70'
                        } ${expanded ? 'bg-blue-50/40' : ''}`}
                      >
                        <td className="py-3 pl-4 pr-2 align-top">
                          <div className="flex items-center gap-1.5">
                            {isPcgd && (
                              <span className="text-slate-400">
                                {expanded ? (
                                  <ChevronUp className="h-4 w-4 text-[#0B2A5B]" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </span>
                            )}
                            <div>
                              <div className="font-bold text-[#0B2A5B]">{row.name}</div>
                              <div className="text-[11px] text-slate-400">{row.kpId}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 align-top text-xs sm:text-[13px]">
                          <StaffCell value={row.dtv} />
                        </td>
                        <td className="py-3 px-2 align-top text-xs sm:text-[13px]">
                          <StaffCell value={row.dataEntry} />
                        </td>
                        <td className="py-3 px-2 align-top text-right font-semibold text-slate-900 tabular-nums">
                          {row.hasTarget ? formatInt(row.giao.total) : '—'}
                        </td>
                        <td className="py-3 px-2 align-top text-right tabular-nums">
                          <div className="font-semibold text-sky-900">
                            {row.hasData || row.hasTarget ? formatInt(row.thu.total) : '—'}
                          </div>
                          {row.tyLeThu !== null && (
                            <div className="text-[11px] text-slate-500">
                              {formatPercent(row.tyLeThu)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 align-top text-right tabular-nums">
                          <div className="font-semibold text-emerald-900">
                            {row.hasData || row.hasTarget ? formatInt(row.nhap.total) : '—'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {row.thu.total > 0
                              ? `N/T: ${formatPercent(row.tyLeNhapTrenThu)}`
                              : 'N/T: —'}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="flex items-center gap-2">
                            <div className="flex-1">
                              <ProgressBar
                                percent={row.tienDo}
                                status={row.status}
                                height="sm"
                              />
                            </div>
                            <span
                              className={`w-14 text-right text-xs font-extrabold tabular-nums ${getStatusTextColor(
                                row.status
                              )}`}
                            >
                              {formatPercent(row.tienDo)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-1">
                            <DeltaIndicator delta={row.chenhLech} compact />
                            {!row.hasData && row.hasTarget && (
                              <span className="text-[10px] italic text-slate-400">
                                Chưa có SL
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pl-2 pr-4 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <ProgressStatusBadge status={row.status} compact />
                            {row.isMissingStaff && (
                              <MissingStaffBadge type={row.missingStaffType} compact />
                            )}
                          </div>
                        </td>
                      </tr>

                      {isPcgd && expanded && (
                        <tr className="bg-blue-50/25">
                          <td colSpan={8} className="px-4 py-3">
                            <PcgdBreakdownPanel row={row} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
