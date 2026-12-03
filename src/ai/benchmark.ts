import { mapExtractedJsonToRows, normalizeCompareText, normalizeSchoolYear } from './normalizer';
import {
  AiConfig,
  AiModelConfig,
  AiRunResult,
  ModelBenchmarkMetrics,
  NormalizedRowFields,
  SchoolItem,
} from './types';

const BENCHMARK_COMPARE_FIELDS: Array<keyof NormalizedRowFields> = [
  'ho_dem',
  'ten',
  'ngay',
  'thang',
  'nam_sinh',
  'nu',
  'dan_toc',
  'ton_giao',
  'chu_ho_ho_dem',
  'chu_ho_ten',
  'dia_chi',
  'so_phieu',
  'dien_cu_tru',
  'khoi_hoc',
  'lop_hoc',
  'ma_truong',
  'bac_tn',
  'bo_tuc',
  'nam_tn',
  'bac_tn_nghe',
  'nam_tn_nghe',
  'hoc_xong_lop',
  'hoc_xong_nam',
  'bo_hoc_lop',
  'bo_hoc_nam',
  'hoc_xmc',
  'cn_bc',
  'tai_mu',
  'qh_chu_ho',
  'ho_ten_cha_me',
  'dien_thoai',
];

const FIELD_GROUPS: Record<
  keyof ModelBenchmarkMetrics['fieldGroupAccuracy'],
  Array<keyof NormalizedRowFields>
> = {
  hoTen: ['ho_dem', 'ten'],
  ngaySinh: ['ngay', 'thang', 'nam_sinh'],
  gioiTinh: ['nu'],
  tenTruong: ['ma_truong', '_rawSchoolName'],
  totNghiep: ['bac_tn', 'bo_tuc', 'nam_tn', 'bac_tn_nghe', 'nam_tn_nghe'],
  hocXongBoHoc: ['hoc_xong_lop', 'hoc_xong_nam', 'bo_hoc_lop', 'bo_hoc_nam'],
  muChu: ['hoc_xmc', 'cn_bc', 'tai_mu'],
};

function normalizeCellForComparison(field: keyof NormalizedRowFields, raw: string): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (field === 'nam_tn' || field === 'nam_tn_nghe' || field === 'hoc_xong_nam' || field === 'bo_hoc_nam') {
    return normalizeSchoolYear(val);
  }
  if (field === 'ngay' || field === 'thang') {
    return val.replace(/^0+/, '').padStart(2, '0');
  }
  return normalizeCompareText(val);
}

/**
 * Tính chi phí 1 lần gọi (USD) dựa trên bảng giá model (tính cả token suy luận vào token đầu ra).
 * Trả về null nếu model chưa điền bảng giá.
 */
export function computeRunCostUsd(
  model: AiModelConfig | undefined,
  tokensIn: number,
  tokensOut: number,
  tokensThinking: number
): number | null {
  if (
    !model ||
    model.inputPricePer1M === null ||
    model.outputPricePer1M === null
  ) {
    return null;
  }
  const inCost = (tokensIn / 1_000_000) * model.inputPricePer1M;
  const outCost = ((tokensOut + tokensThinking) / 1_000_000) * model.outputPricePer1M;
  return inCost + outCost;
}

/**
 * Tính bảng so sánh model (Mục 5.3):
 * - % phiếu không cần sửa, % ô sai
 * - Độ chính xác theo 7 nhóm trường
 * - Độ trễ TB, token vào/ra TB, chi phí TB/phiếu
 * - Ước tính chi phí cho K phiếu (có/không dùng Batch)
 */
export function computeModelBenchmarks(params: {
  runs: AiRunResult[];
  groundTruthByPhieu: Record<string, NormalizedRowFields[]>;
  models: AiModelConfig[];
  config: Pick<AiConfig, 'usdToVnd' | 'batchDiscountPct'>;
  schools?: SchoolItem[];
  projectedFormsK?: number;
}): ModelBenchmarkMetrics[] {
  const K = params.projectedFormsK ?? 60000;
  const modelMap = new Map(params.models.map((m) => [m.id, m]));
  const runsByModel = new Map<string, AiRunResult[]>();

  for (const run of params.runs) {
    const arr = runsByModel.get(run.model);
    if (arr) arr.push(run);
    else runsByModel.set(run.model, [run]);
  }

  const results: ModelBenchmarkMetrics[] = [];

  for (const [modelId, modelRuns] of runsByModel.entries()) {
    const modelCfg = modelMap.get(modelId);

    // Giữ run mới nhất cho mỗi phieuId để tránh tính trùng
    const latestPerPhieu = new Map<string, AiRunResult>();
    for (const r of modelRuns) {
      const prev = latestPerPhieu.get(r.phieuId);
      if (!prev || r.taoLuc >= prev.taoLuc) {
        latestPerPhieu.set(r.phieuId, r);
      }
    }
    const dedupRuns = Array.from(latestPerPhieu.values());
    const okRuns = dedupRuns.filter((r) => r.trangThai === 'ok');
    const errorForms = dedupRuns.length - okRuns.length;

    let evaluatedForms = 0;
    let perfectForms = 0;
    let totalCells = 0;
    let wrongCells = 0;

    const groupStats: Record<
      keyof ModelBenchmarkMetrics['fieldGroupAccuracy'],
      { correct: number; total: number }
    > = {
      hoTen: { correct: 0, total: 0 },
      ngaySinh: { correct: 0, total: 0 },
      gioiTinh: { correct: 0, total: 0 },
      tenTruong: { correct: 0, total: 0 },
      totNghiep: { correct: 0, total: 0 },
      hocXongBoHoc: { correct: 0, total: 0 },
      muChu: { correct: 0, total: 0 },
    };

    for (const run of okRuns) {
      const gtRows = params.groundTruthByPhieu[run.phieuId];
      if (!gtRows || gtRows.length === 0 || !run.jsonTho) continue;

      evaluatedForms++;
      const predRows = mapExtractedJsonToRows(run.jsonTho, {
        schools: params.schools || [],
      });

      const maxRows = Math.max(gtRows.length, predRows.length);
      let formHasAnyDiff = predRows.length !== gtRows.length;

      for (let i = 0; i < maxRows; i++) {
        const gt = gtRows[i];
        const pr = predRows[i];

        for (const field of BENCHMARK_COMPARE_FIELDS) {
          const gtVal = gt ? normalizeCellForComparison(field, String(gt[field] ?? '')) : '';
          const prVal = pr ? normalizeCellForComparison(field, String(pr[field] ?? '')) : '';
          totalCells++;
          if (gtVal !== prVal) {
            wrongCells++;
            formHasAnyDiff = true;
          }
        }

        // Độ chính xác theo 7 nhóm trường
        for (const [gKey, fields] of Object.entries(FIELD_GROUPS) as Array<
          [keyof typeof groupStats, Array<keyof NormalizedRowFields>]
        >) {
          for (const f of fields) {
            const gtVal = gt ? normalizeCellForComparison(f, String(gt[f] ?? '')) : '';
            const prVal = pr ? normalizeCellForComparison(f, String(pr[f] ?? '')) : '';
            // Nếu là _rawSchoolName và cả 2 đều trống thì không tính làm nhiễu
            if (f === '_rawSchoolName' && !gtVal && !prVal) continue;
            groupStats[gKey].total++;
            if (gtVal === prVal) groupStats[gKey].correct++;
          }
        }
      }

      if (!formHasAnyDiff) perfectForms++;
    }

    const avgLatencyMs =
      okRuns.length > 0
        ? Math.round(okRuns.reduce((s, r) => s + r.doTreMs, 0) / okRuns.length)
        : 0;
    const avgTokensIn =
      okRuns.length > 0
        ? Math.round(okRuns.reduce((s, r) => s + r.tokenVao, 0) / okRuns.length)
        : 0;
    const avgTokensOut =
      okRuns.length > 0
        ? Math.round(okRuns.reduce((s, r) => s + r.tokenRa, 0) / okRuns.length)
        : 0;
    const avgTokensThinking =
      okRuns.length > 0
        ? Math.round(okRuns.reduce((s, r) => s + r.tokenSuyLuan, 0) / okRuns.length)
        : 0;

    // Tính chi phí trung bình dựa theo bảng giá hiện tại của model
    const avgCostUsdPerForm =
      okRuns.length > 0
        ? computeRunCostUsd(modelCfg, avgTokensIn, avgTokensOut, avgTokensThinking)
        : null;

    const discountMultiplier = 1 - Math.max(0, Math.min(100, params.config.batchDiscountPct)) / 100;
    const projectedCostUsd = avgCostUsdPerForm !== null ? avgCostUsdPerForm * K : null;
    const projectedCostVnd =
      projectedCostUsd !== null ? projectedCostUsd * params.config.usdToVnd : null;
    const projectedBatchCostUsd =
      projectedCostUsd !== null ? projectedCostUsd * discountMultiplier : null;
    const projectedBatchCostVnd =
      projectedBatchCostUsd !== null ? projectedBatchCostUsd * params.config.usdToVnd : null;

    const pct = (c: number, t: number) => (t > 0 ? Math.round((c / t) * 10000) / 100 : null);

    results.push({
      modelId,
      modelLabel: modelCfg?.label || modelId,
      totalForms: dedupRuns.length,
      evaluatedForms,
      errorForms,
      perfectFormPct: pct(perfectForms, evaluatedForms),
      cellErrorPct: pct(wrongCells, totalCells),
      fieldGroupAccuracy: {
        hoTen: pct(groupStats.hoTen.correct, groupStats.hoTen.total),
        ngaySinh: pct(groupStats.ngaySinh.correct, groupStats.ngaySinh.total),
        gioiTinh: pct(groupStats.gioiTinh.correct, groupStats.gioiTinh.total),
        tenTruong: pct(groupStats.tenTruong.correct, groupStats.tenTruong.total),
        totNghiep: pct(groupStats.totNghiep.correct, groupStats.totNghiep.total),
        hocXongBoHoc: pct(groupStats.hocXongBoHoc.correct, groupStats.hocXongBoHoc.total),
        muChu: pct(groupStats.muChu.correct, groupStats.muChu.total),
      },
      avgLatencyMs,
      avgTokensIn,
      avgTokensOut,
      avgTokensThinking,
      avgCostUsdPerForm,
      projectedCostUsd,
      projectedCostVnd,
      projectedBatchCostUsd,
      projectedBatchCostVnd,
    });
  }

  return results;
}

export function benchmarkToCsv(
  metrics: ModelBenchmarkMetrics[],
  projectedFormsK: number
): string {
  const headers = [
    'Model ID',
    'Tên hiển thị',
    'Tổng phiếu chạy',
    'Phiếu có bản chuẩn',
    'Phiếu lỗi',
    '% Phiếu không cần sửa',
    '% Ô sai',
    'CX Họ tên (%)',
    'CX Ngày sinh (%)',
    'CX Giới tính (%)',
    'CX Tên/Mã trường (%)',
    'CX Tốt nghiệp (%)',
    'CX Học xong/Bỏ học (%)',
    'CX Mù chữ (%)',
    'Độ trễ TB (ms)',
    'Token vào TB',
    'Token ra TB',
    'Token suy luận TB',
    'Chi phí/phiếu (USD)',
    `Ước tính ${projectedFormsK} phiếu (USD)`,
    `Ước tính ${projectedFormsK} phiếu (VND)`,
    `Ước tính Batch ${projectedFormsK} phiếu (USD)`,
    `Ước tính Batch ${projectedFormsK} phiếu (VND)`,
  ];

  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [headers.map(esc).join(',')];
  for (const m of metrics) {
    lines.push(
      [
        m.modelId,
        m.modelLabel,
        m.totalForms,
        m.evaluatedForms,
        m.errorForms,
        m.perfectFormPct ?? '',
        m.cellErrorPct ?? '',
        m.fieldGroupAccuracy.hoTen ?? '',
        m.fieldGroupAccuracy.ngaySinh ?? '',
        m.fieldGroupAccuracy.gioiTinh ?? '',
        m.fieldGroupAccuracy.tenTruong ?? '',
        m.fieldGroupAccuracy.totNghiep ?? '',
        m.fieldGroupAccuracy.hocXongBoHoc ?? '',
        m.fieldGroupAccuracy.muChu ?? '',
        m.avgLatencyMs,
        m.avgTokensIn,
        m.avgTokensOut,
        m.avgTokensThinking,
        m.avgCostUsdPerForm !== null ? m.avgCostUsdPerForm.toFixed(6) : '',
        m.projectedCostUsd !== null ? m.projectedCostUsd.toFixed(2) : '',
        m.projectedCostVnd !== null ? Math.round(m.projectedCostVnd) : '',
        m.projectedBatchCostUsd !== null ? m.projectedBatchCostUsd.toFixed(2) : '',
        m.projectedBatchCostVnd !== null ? Math.round(m.projectedBatchCostVnd) : '',
      ]
        .map(esc)
        .join(',')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}
