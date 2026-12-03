import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Loader2,
  Send,
  Users,
} from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext';
import { SEED_KPS } from '../../data/seedData';
import { formatInt, getTodayVN } from '../../utils/format';
import { aiExportRows } from '../aiApi';
import {
  buildMauNhapLieuMatrix,
  buildMauNhapLieuWorkbook,
  exportMatrixToCsv,
  exportWorkbookToBytes,
  triggerFileDownload,
} from '../excelExporter';
import { AiConfig, ExportRowRecord } from '../types';

interface ExportTabProps {
  pin: string;
  isDemo: boolean;
  config: AiConfig;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const ExportTab: React.FC<ExportTabProps> = ({ pin, isDemo, config, notify }) => {
  const { data: dashboardData, saveProgress } = useDashboard();
  const [kpFilter, setKpFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<ExportRowRecord[]>([]);
  const [pushing, setPushing] = useState(false);

  const loadExportRecords = async () => {
    setLoading(true);
    const res = await aiExportRows(
      pin,
      config,
      { kpId: kpFilter, dateFrom, dateTo },
      isDemo
    );
    setLoading(false);
    if (res.ok && res.records) {
      setRecords(res.records);
    } else {
      notify('error', res.error || 'Không tải được dữ liệu AI_Dong.');
    }
  };

  useEffect(() => {
    void loadExportRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kpFilter, dateFrom, dateTo]);

  // Thống kê theo KP và diện cư trú (đếm theo số phiếu duy nhất)
  const stats = useMemo(() => {
    const phieuMap = new Map<string, { kpId: string; dienCuTru: string; countPeople: number }>();
    for (const rec of records) {
      const prev = phieuMap.get(rec.phieuId);
      if (prev) {
        prev.countPeople += 1;
      } else {
        phieuMap.set(rec.phieuId, {
          kpId: rec.kpId,
          dienCuTru: rec.row.dien_cu_tru || '',
          countPeople: 1,
        });
      }
    }

    let thuongTru = 0;
    let tamTru = 0;
    const byKp = new Map<string, { tt: number; tm: number; total: number; people: number }>();

    for (const p of phieuMap.values()) {
      const isTT = p.dienCuTru === 'Thường trú';
      const isTM = p.dienCuTru === 'Tạm trú';
      if (isTT) thuongTru++;
      else if (isTM) tamTru++;

      const cur = byKp.get(p.kpId) || { tt: 0, tm: 0, total: 0, people: 0 };
      if (isTT) cur.tt += 1;
      else if (isTM) cur.tm += 1;
      cur.total += 1;
      cur.people += p.countPeople;
      byKp.set(p.kpId, cur);
    }

    return {
      totalPhieu: phieuMap.size,
      totalPeople: records.length,
      thuongTru,
      tamTru,
      byKp: Array.from(byKp.entries()).sort((a, b) => a[0].localeCompare(b[0])),
    };
  }, [records]);

  const handleExport = (format: 'xls' | 'xlsx' | 'csv') => {
    if (records.length === 0) {
      notify('error', 'Chưa có dòng nhân khẩu nào đã xác nhận để xuất.');
      return;
    }

    const suffix = `${kpFilter === 'ALL' ? 'ToanPhuong' : kpFilter}_${getTodayVN()}`;

    if (format === 'csv') {
      const aoa = buildMauNhapLieuMatrix({
        records,
        columnMapping: config.columnMapping,
        namDieuTra: config.namDieuTra,
      });
      const csv = exportMatrixToCsv(aoa);
      triggerFileDownload(
        new Blob([csv], { type: 'text/csv;charset=utf-8' }),
        `MauNhapLieu_PCGD_${suffix}.csv`
      );
      notify('success', `Đã xuất ${records.length} dòng ra CSV (51 cột).`);
      return;
    }

    const wb = buildMauNhapLieuWorkbook({
      records,
      columnMapping: config.columnMapping,
      namDieuTra: config.namDieuTra,
    });
    const bytes = exportWorkbookToBytes(wb, format);
    const mime =
      format === 'xls'
        ? 'application/vnd.ms-excel'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    triggerFileDownload(
      new Blob([bytes as unknown as BlobPart], { type: mime }),
      `MauNhapLieu_PCGD_${suffix}.${format}`
    );
    notify('success', `Đã xuất ${records.length} dòng ra file .${format} (sheet MauNhapLieu, 51 cột).`);
  };

  /**
   * Đẩy số phiếu đã xác nhận (cộng dồn theo KP) vào tiến độ Nhập liệu của dashboard chính (Mục 5.4)
   */
  const handlePushToDashboard = async () => {
    if (stats.byKp.length === 0) {
      notify('error', 'Chưa có phiếu đã xác nhận để đẩy lên dashboard.');
      return;
    }
    setPushing(true);
    const today = getTodayVN();
    let successCount = 0;

    for (const [kpId, kpStat] of stats.byKp) {
      // Giữ nguyên số thu vào hiện có (đảm bảo thu >= nhap)
      const latestHist = (dashboardData?.history || [])
        .filter((h) => h.kpId === kpId && h.content === 'PCGD')
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .pop();

      const thuTT = Math.max(latestHist?.thu.tt || 0, kpStat.tt);
      const thuTM = Math.max(latestHist?.thu.tm || 0, kpStat.tm);

      const res = await saveProgress(pin, {
        date: today,
        kpId,
        content: 'PCGD',
        thu: { tt: thuTT, tm: thuTM, total: thuTT + thuTM },
        nhap: { tt: kpStat.tt, tm: kpStat.tm, total: kpStat.tt + kpStat.tm },
        force: true,
      });
      if (res.ok) successCount++;
    }

    setPushing(false);
    notify(
      'success',
      `Đã cập nhật số phiếu nhập liệu PCGD cho ${successCount}/${stats.byKp.length} khu phố lên Dashboard chính.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Bộ lọc */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-bold text-slate-600">Khu phố</label>
            <select
              value={kpFilter}
              onChange={(e) => setKpFilter(e.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-[#0B2A5B]"
            >
              <option value="ALL">Tất cả 51 khu phố</option>
              {SEED_KPS.map((kp) => (
                <option key={kp.kpId} value={kp.kpId}>
                  {kp.name} ({kp.kpId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Xác nhận từ ngày</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Đến ngày</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void loadExportRecords()}
              disabled={loading}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              {loading ? 'Đang tải...' : 'Lọc lại dữ liệu'}
            </button>
          </div>
        </div>

        {/* Thẻ thống kê */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-blue-50/70 p-3.5 ring-1 ring-blue-100">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Phiếu đã xác nhận</p>
            <p className="mt-1 text-2xl font-extrabold text-[#0B2A5B] tabular-nums">
              {formatInt(stats.totalPhieu)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200/80">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Tổng dòng nhân khẩu</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatInt(stats.totalPeople)}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50/70 p-3.5 ring-1 ring-emerald-200/80">
            <p className="text-[11px] font-bold text-emerald-800 uppercase">Phiếu Thường trú</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-800 tabular-nums">
              {formatInt(stats.thuongTru)}
            </p>
          </div>
          <div className="rounded-xl bg-sky-50/70 p-3.5 ring-1 ring-sky-200/80">
            <p className="text-[11px] font-bold text-sky-800 uppercase">Phiếu Tạm trú</p>
            <p className="mt-1 text-2xl font-extrabold text-sky-800 tabular-nums">
              {formatInt(stats.tamTru)}
            </p>
          </div>
        </div>

        {/* Nút xuất file đúng mẫu 51 cột */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={records.length === 0}
            onClick={() => handleExport('xls')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0B2A5B] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#003A7A] disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Xuất file .xls (MauNhapLieu 51 cột)
          </button>
          <button
            type="button"
            disabled={records.length === 0}
            onClick={() => handleExport('xlsx')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-600 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Xuất bản .xlsx
          </button>
          <button
            type="button"
            disabled={records.length === 0}
            onClick={() => handleExport('csv')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Xuất bản .csv
          </button>

          {config.pushToDashboard && (
            <button
              type="button"
              disabled={pushing || stats.byKp.length === 0}
              onClick={() => void handlePushToDashboard()}
              className="ml-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
            >
              {pushing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Cập nhật số phiếu đã nhập liệu vào dashboard
            </button>
          )}
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            File xuất giữ đúng 4 dòng tiêu đề mẫu <code>MauNhapLieu</code>, đúng 51 cột, cột TT đánh số liên tục và nhân khẩu cùng hộ nằm liền kề nhau. Lưu ý: thư viện SheetJS khi ghi <code>.xls</code> (BIFF8) không giữ lại macro/data-validation gốc; hãy nhập thử vào phần mềm PCGD hoặc copy vùng dữ liệu từ dòng 5 dán (Values) vào file mẫu gốc của phần mềm (chi tiết trong README).
          </span>
        </div>
      </div>

      {/* Thống kê theo từng KP */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
        <h3 className="text-sm font-extrabold text-[#0B2A5B] flex items-center gap-2">
          <Users className="h-4 w-4" />
          Số phiếu đã xác nhận theo từng khu phố
        </h3>
        {stats.byKp.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Chưa có phiếu nào ở trạng thái Đã xác nhận (<code>da_xac_nhan</code>) khớp bộ lọc.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="py-2 pr-3">Khu phố</th>
                  <th className="py-2 px-3 text-right">Phiếu Thường trú</th>
                  <th className="py-2 px-3 text-right">Phiếu Tạm trú</th>
                  <th className="py-2 px-3 text-right">Tổng phiếu</th>
                  <th className="py-2 pl-3 text-right">Tổng nhân khẩu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {stats.byKp.map(([kp, s]) => (
                  <tr key={kp}>
                    <td className="py-2.5 pr-3 font-bold text-[#0B2A5B]">{kp}</td>
                    <td className="py-2.5 px-3 text-right">{formatInt(s.tt)}</td>
                    <td className="py-2.5 px-3 text-right">{formatInt(s.tm)}</td>
                    <td className="py-2.5 px-3 text-right font-bold">{formatInt(s.total)}</td>
                    <td className="py-2.5 pl-3 text-right">{formatInt(s.people)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
