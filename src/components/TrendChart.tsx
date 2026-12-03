import React, { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { TrendPoint } from '../types';
import { formatDateVN, formatInt, formatPercent } from '../utils/format';

interface TrendChartProps {
  points: TrendPoint[];
}

type ChartMetric = 'nhap' | 'thu';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: TrendPoint }>;
  metric: ChartMetric;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, metric }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const pct = metric === 'nhap' ? pt.nhapPercent : pt.thuPercent;
  const count = metric === 'nhap' ? pt.nhapTotal : pt.thuTotal;
  const metricLabel = metric === 'nhap' ? 'Tiến độ nhập liệu' : 'Tỷ lệ thu vào';

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-bold text-[#0B2A5B]">Ngày {formatDateVN(pt.date)}</p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <p className="text-slate-600">
          {metricLabel}:{' '}
          <span className="font-bold text-[#0B2A5B]">{formatPercent(pct)}</span>
        </p>
        <p className="text-slate-600">
          Số phiếu:{' '}
          <span className="font-semibold text-slate-900">
            {formatInt(count)} / {formatInt(pt.giaoTotal)}
          </span>
        </p>
      </div>
    </div>
  );
};

export const TrendChart: React.FC<TrendChartProps> = ({ points }) => {
  const [metric, setMetric] = useState<ChartMetric>('nhap');

  const dataKey = metric === 'nhap' ? 'nhapPercent' : 'thuPercent';
  const strokeColor = metric === 'nhap' ? '#0B2A5B' : '#0284C7';
  const titleText =
    metric === 'nhap'
      ? 'Xu hướng 14 ngày: tiến độ nhập liệu (%)'
      : 'Xu hướng 14 ngày: phiếu thu vào (%)';

  const maxVal = points.reduce(
    (max, pt) => Math.max(max, metric === 'nhap' ? pt.nhapPercent : pt.thuPercent),
    0
  );
  const yMax = maxVal > 100 ? Math.ceil(maxVal / 10) * 10 : 100;

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#0B2A5B]">{titleText}</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Tính cộng dồn trên tổng chỉ tiêu các khu phố đã được giao
          </p>
        </div>

        <div className="inline-flex self-start rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMetric('nhap')}
            className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
              metric === 'nhap'
                ? 'bg-white text-[#0B2A5B] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tiến độ nhập liệu (%)
          </button>
          <button
            type="button"
            onClick={() => setMetric('thu')}
            className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
              metric === 'thu'
                ? 'bg-white text-[#0B2A5B] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Phiếu thu vào (%)
          </button>
        </div>
      </div>

      {points.length < 2 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-12 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-200/70 text-slate-500">
            <TrendingUp className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-700">
            Chưa đủ dữ liệu để vẽ xu hướng
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Cần tối thiểu 2 ngày có cập nhật số liệu để hiển thị biểu đồ diễn biến theo ngày.
          </p>
        </div>
      ) : (
        <div className="mt-4 h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 10, right: 14, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={[0, yMax]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip metric={metric} />} />
              <Line
                type="monotone"
                dataKey={dataKey}
                stroke={strokeColor}
                strokeWidth={2.75}
                dot={{ r: 4, fill: '#FFFFFF', stroke: strokeColor, strokeWidth: 2.25 }}
                activeDot={{ r: 6, fill: strokeColor, stroke: '#FFFFFF', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
