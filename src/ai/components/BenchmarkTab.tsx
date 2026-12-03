import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Download,
  Loader2,
  Play,
  RefreshCw,
  Square,
} from 'lucide-react';
import { formatInt, formatPercent } from '../../utils/format';
import { aiBenchmarkResult, aiExtract } from '../aiApi';
import { benchmarkToCsv, computeModelBenchmarks } from '../benchmark';
import { triggerFileDownload } from '../excelExporter';
import {
  AiConfig,
  AiPhieu,
  AiRunResult,
  ApiMode,
  KeySlotStatus,
  NormalizedRowFields,
  SchoolItem,
} from '../types';

interface BenchmarkTabProps {
  pin: string;
  isDemo: boolean;
  apiMode: ApiMode;
  config: AiConfig;
  schools: SchoolItem[];
  phieus: AiPhieu[];
  freePrivacyAccepted: boolean;
  onKeysUpdate: (keys: KeySlotStatus[]) => void;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const BenchmarkTab: React.FC<BenchmarkTabProps> = ({
  pin,
  isDemo,
  apiMode,
  config,
  schools,
  phieus,
  freePrivacyAccepted,
  onKeysUpdate,
  notify,
}) => {
  const [selectedPhieuIds, setSelectedPhieuIds] = useState<string[]>([]);
  const [selectedModels, setSelectedModels] = useState<string[]>(() =>
    config.models.slice(0, 2).map((m) => m.id)
  );
  const [projectedK, setProjectedK] = useState<number>(60000);
  const [loadingResults, setLoadingResults] = useState(false);
  const [runs, setRuns] = useState<AiRunResult[]>([]);
  const [groundTruthByPhieu, setGroundTruthByPhieu] = useState<Record<string, NormalizedRowFields[]>>({});

  const [running, setRunning] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const cancelRef = useRef(false);

  const loadBenchmarkData = async () => {
    setLoadingResults(true);
    const res = await aiBenchmarkResult(
      pin,
      config,
      selectedPhieuIds.length > 0 ? selectedPhieuIds : null,
      isDemo
    );
    setLoadingResults(false);
    if (res.ok) {
      setRuns(res.runs || []);
      setGroundTruthByPhieu(res.groundTruthByPhieu || {});
    } else {
      notify('error', res.error || 'Không tải được dữ liệu so sánh model.');
    }
  };

  useEffect(() => {
    void loadBenchmarkData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const metrics = useMemo(
    () =>
      computeModelBenchmarks({
        runs,
        groundTruthByPhieu,
        models: config.models,
        config,
        schools,
        projectedFormsK: projectedK,
      }),
    [runs, groundTruthByPhieu, config, schools, projectedK]
  );

  const canRun = apiMode === 'paid' || freePrivacyAccepted;

  const handleRunBenchmark = async () => {
    if (!canRun) {
      notify('error', 'Vui lòng tích xác nhận dữ liệu thử ở banner vàng phía trên.');
      return;
    }
    const targetPhieus =
      selectedPhieuIds.length > 0 ? selectedPhieuIds : phieus.map((p) => p.phieuId);
    if (targetPhieus.length === 0 || selectedModels.length === 0) {
      notify('error', 'Hãy chọn ít nhất 1 phiếu và 1 model để chạy so sánh.');
      return;
    }

    cancelRef.current = false;
    setRunning(true);
    const totalTasks = targetPhieus.length * selectedModels.length;
    let completed = 0;

    for (const modelId of selectedModels) {
      if (cancelRef.current) break;
      let modelNotFound = false;

      for (const phieuId of targetPhieus) {
        if (cancelRef.current || modelNotFound) break;
        setProgressText(`Đang chạy ${modelId} trên phiếu ${phieuId} (${completed + 1}/${totalTasks})...`);

        for (let attempt = 0; attempt < 4; attempt++) {
          const res = await aiExtract(
            pin,
            { phieuId, model: modelId, mode: apiMode, isBenchmark: true },
            isDemo
          );
          if (res.keys) onKeysUpdate(res.keys);
          if (res.ok) break;
          if (res.code === 'KEY_COOLDOWN_WAIT' && res.waitMs) {
            setProgressText(`Chờ hết cooldown ${Math.ceil(res.waitMs / 1000)}s...`);
            await new Promise((r) => setTimeout(r, res.waitMs! + 400));
            continue;
          }
          if (res.code === 'MODEL_NOT_FOUND') {
            notify('error', `Bỏ qua model ${modelId}: không khả dụng ở chế độ này (404).`);
            modelNotFound = true;
            break;
          }
          if (res.code === 'ALL_KEYS_EXHAUSTED') {
            notify('error', res.error || 'Hết hạn mức cả 3 key miễn phí. Dừng phiên so sánh.');
            cancelRef.current = true;
            break;
          }
          break;
        }

        completed++;
        setProgressPct(Math.round((completed / totalTasks) * 100));
      }
    }

    setRunning(false);
    setProgressText('');
    await loadBenchmarkData();
    notify('success', 'Đã hoàn tất phiên chạy so sánh model.');
  };

  const handleExportCsv = () => {
    const csv = benchmarkToCsv(metrics, projectedK);
    triggerFileDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `SoSanhModel_PCGD_${projectedK}phieu.csv`
    );
    notify('success', 'Đã xuất bảng so sánh model ra CSV.');
  };

  const fmtUsd = (val: number | null, digits = 5) =>
    val === null ? '—' : `$${val.toFixed(digits)}`;
  const fmtVnd = (val: number | null) =>
    val === null ? '—' : `${formatInt(Math.round(val))} đ`;

  return (
    <div className="space-y-5">
      {/* Thiết lập phiên so sánh */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Chọn phiếu */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase text-[#0B2A5B]">
                1. Chọn N phiếu chạy so sánh ({selectedPhieuIds.length}/{phieus.length})
              </h3>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectedPhieuIds(phieus.map((p) => p.phieuId))}
                  className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPhieuIds(
                      phieus.filter((p) => p.trangThai === 'da_xac_nhan').map((p) => p.phieuId)
                    )
                  }
                  className="rounded-lg bg-emerald-50 px-2 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  Đã có bản chuẩn
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPhieuIds(phieus.slice(0, 50).map((p) => p.phieuId))}
                  className="rounded-lg bg-blue-50 px-2 py-1 font-semibold text-[#0B2A5B] hover:bg-blue-100 cursor-pointer"
                >
                  50 đầu
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPhieuIds([])}
                  className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-500 cursor-pointer"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>

            <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-slate-200 p-2 space-y-1">
              {phieus.length === 0 ? (
                <p className="text-xs text-slate-400 p-2">Chưa có phiếu nào được tải lên.</p>
              ) : (
                phieus.map((p) => {
                  const checked = selectedPhieuIds.includes(p.phieuId);
                  return (
                    <label
                      key={p.phieuId}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedPhieuIds((prev) =>
                              e.target.checked
                                ? [...prev, p.phieuId]
                                : prev.filter((id) => id !== p.phieuId)
                            )
                          }
                          className="h-3.5 w-3.5 rounded text-[#0B2A5B]"
                        />
                        <span className="font-bold text-[#0B2A5B]">{p.kpId}</span>
                        <span className="truncate text-slate-700">
                          #{p.soPhieu || p.phieuId.slice(-4)} {p.chuHo ? `– ${p.chuHo}` : ''}
                        </span>
                      </span>
                      {p.trangThai === 'da_xac_nhan' && (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.2 text-[10px] font-bold text-emerald-800">
                          Có bản chuẩn
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Chọn nhiều model + K phiếu ước tính */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase text-[#0B2A5B]">
              2. Chọn các model cần so sánh
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {config.models.map((m) => {
                const checked = selectedModels.includes(m.id);
                return (
                  <label
                    key={m.id}
                    className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs cursor-pointer ${
                      checked
                        ? 'border-[#0B2A5B] bg-blue-50/50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedModels((prev) =>
                          e.target.checked
                            ? [...prev, m.id]
                            : prev.filter((id) => id !== m.id)
                        )
                      }
                      className="mt-0.5 h-4 w-4 rounded text-[#0B2A5B]"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-[#0B2A5B] truncate">{m.label}</p>
                      <p className="text-[11px] text-slate-500 truncate">{m.id}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Ước tính chi phí cho K phiếu
                </label>
                <input
                  type="number"
                  min={1}
                  step={1000}
                  value={projectedK}
                  onChange={(e) => setProjectedK(Math.max(1, Number(e.target.value) || 60000))}
                  className="mt-1 w-36 min-h-[40px] rounded-xl border border-slate-300 px-3 text-sm font-bold tabular-nums text-[#0B2A5B]"
                />
              </div>

              {!running ? (
                <button
                  type="button"
                  disabled={!canRun}
                  onClick={() => void handleRunBenchmark()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B2A5B] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#003A7A] disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Chạy so sánh lần lượt
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    cancelRef.current = true;
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
                >
                  <Square className="h-4 w-4" />
                  Dừng
                </button>
              )}

              <button
                type="button"
                disabled={loadingResults}
                onClick={() => void loadBenchmarkData()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingResults ? 'animate-spin' : ''}`} />
                Tải lại kết quả
              </button>
            </div>
          </div>
        </div>

        {running && (
          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-2 text-slate-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B2A5B]" />
                {progressText}
              </span>
              <span className="font-bold text-[#0B2A5B] tabular-nums">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[#0B2A5B] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Bảng kết quả so sánh */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0B2A5B] flex items-center gap-2">
              <BarChart2 className="h-4 w-4" />
              Bảng so sánh độ chính xác, tốc độ &amp; chi phí (ước tính {formatInt(projectedK)} phiếu)
            </h2>
            <p className="text-xs text-slate-500">
              Độ chính xác tính so với bản chuẩn đã xác nhận ở tab <strong>Đối chiếu</strong> (<code>AI_Dong</code>). Tỷ giá: {formatInt(config.usdToVnd)} đ/USD · Giảm giá Batch: {config.batchDiscountPct}%.
            </p>
          </div>
          <button
            type="button"
            disabled={metrics.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất bảng CSV
          </button>
        </div>

        {metrics.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Chưa có dữ liệu chạy model nào để so sánh.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-max min-w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="bg-[#0B2A5B] text-[11px] font-bold text-white">
                  <th className="py-2.5 px-3">Model</th>
                  <th className="py-2.5 px-2 text-right">Phiếu (Chuẩn)</th>
                  <th className="py-2.5 px-2 text-right">% Phiếu chuẩn</th>
                  <th className="py-2.5 px-2 text-right">% Ô sai</th>
                  <th className="py-2.5 px-2 text-right">Họ tên</th>
                  <th className="py-2.5 px-2 text-right">Ngày sinh</th>
                  <th className="py-2.5 px-2 text-right">Giới tính</th>
                  <th className="py-2.5 px-2 text-right">Trường</th>
                  <th className="py-2.5 px-2 text-right">Tốt nghiệp</th>
                  <th className="py-2.5 px-2 text-right">Xong/Bỏ</th>
                  <th className="py-2.5 px-2 text-right">Mù chữ</th>
                  <th className="py-2.5 px-2 text-right">Độ trễ TB</th>
                  <th className="py-2.5 px-2 text-right">Token vào/ra</th>
                  <th className="py-2.5 px-2 text-right">Chi phí/phiếu</th>
                  <th className="py-2.5 px-3 text-right">
                    {formatInt(projectedK)} phiếu (Thường / Batch)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {metrics.map((m) => (
                  <tr key={m.modelId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3">
                      <p className="font-extrabold text-[#0B2A5B]">{m.modelLabel}</p>
                      <p className="text-[10px] text-slate-500">{m.modelId}</p>
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <strong>{m.totalForms}</strong> ({m.evaluatedForms})
                    </td>
                    <td className="py-2.5 px-2 text-right font-extrabold text-emerald-700">
                      {formatPercent(m.perfectFormPct)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-red-700">
                      {formatPercent(m.cellErrorPct)}
                    </td>
                    <td className="py-2.5 px-2 text-right">{formatPercent(m.fieldGroupAccuracy.hoTen)}</td>
                    <td className="py-2.5 px-2 text-right">{formatPercent(m.fieldGroupAccuracy.ngaySinh)}</td>
                    <td className="py-2.5 px-2 text-right">{formatPercent(m.fieldGroupAccuracy.gioiTinh)}</td>
                    <td className="py-2.5 px-2 text-right">{formatPercent(m.fieldGroupAccuracy.tenTruong)}</td>
                    <td className="py-2.5 px-2 text-right">{formatPercent(m.fieldGroupAccuracy.totNghiep)}</td>
                    <td className="py-2.5 px-2 text-right">{formatPercent(m.fieldGroupAccuracy.hocXongBoHoc)}</td>
                    <td className="py-2.5 px-2 text-right">{formatPercent(m.fieldGroupAccuracy.muChu)}</td>
                    <td className="py-2.5 px-2 text-right">{formatInt(m.avgLatencyMs)} ms</td>
                    <td className="py-2.5 px-2 text-right">
                      {formatInt(m.avgTokensIn)} / {formatInt(m.avgTokensOut)}
                      {m.avgTokensThinking > 0 && (
                        <div className="text-[10px] text-slate-500">
                          +{formatInt(m.avgTokensThinking)} think
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold">
                      {fmtUsd(m.avgCostUsdPerForm, 5)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="font-bold text-[#0B2A5B]">
                        {fmtUsd(m.projectedCostUsd, 2)} ({fmtVnd(m.projectedCostVnd)})
                      </div>
                      {config.batchDiscountPct > 0 && m.projectedBatchCostUsd !== null && (
                        <div className="text-[10px] font-semibold text-emerald-700">
                          Batch: {fmtUsd(m.projectedBatchCostUsd, 2)} ({fmtVnd(m.projectedBatchCostVnd)})
                        </div>
                      )}
                    </td>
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
