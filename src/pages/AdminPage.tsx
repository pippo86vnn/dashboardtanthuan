import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  ClipboardEdit,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  LogOut,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { useDashboard } from '../context/DashboardContext';
import { ContentType, DashboardPayload } from '../types';
import { computeContentSummary } from '../utils/calculations';
import {
  extractKpNumber,
  formatDateVN,
  formatInt,
  formatPercent,
  getTodayVN,
  normalizeVietnameseSearch,
} from '../utils/format';
import { ErrorState, PageSkeleton } from '../components/CommonStates';
import { ToastContainer, ToastMessage } from '../components/Toast';

const SESSION_PIN_KEY = 'vhxh_tan_thuan_admin_pin';
type AdminTab = 'progress' | 'targets' | 'staff';

function parseNonNegIntInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (cleaned === '') return 0;
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

function parseOptionalNonNegInt(raw: string): { valid: boolean; value: number | null } {
  const cleaned = raw.trim();
  if (cleaned === '') return { valid: true, value: null };
  if (!/^\d+$/.test(cleaned)) return { valid: false, value: null };
  const n = Number(cleaned);
  if (!Number.isSafeInteger(n) || n < 0) return { valid: false, value: null };
  return { valid: true, value: n };
}

// =============================================================================
// TAB 1: CẬP NHẬT TIẾN ĐỘ
// =============================================================================

const ProgressAdminTab: React.FC<{
  pin: string;
  data: DashboardPayload;
  notify: (type: 'success' | 'error', text: string) => void;
}> = ({ pin, data, notify }) => {
  const { saveProgress } = useDashboard();
  const [content, setContent] = useState<ContentType>('PCGD');
  const [kpSearch, setKpSearch] = useState('');
  const [kpId, setKpId] = useState<string>('KP01');
  const [date, setDate] = useState<string>(getTodayVN());

  // Giá trị nhập cho PCGD
  const [thuTT, setThuTT] = useState<string>('0');
  const [thuTM, setThuTM] = useState<string>('0');
  const [nhapTT, setNhapTT] = useState<string>('0');
  const [nhapTM, setNhapTM] = useState<string>('0');

  // Giá trị nhập cho TNBQ
  const [thuTotal, setThuTotal] = useState<string>('0');
  const [nhapTotal, setNhapTotal] = useState<string>('0');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exceedWarning, setExceedWarning] = useState<string | null>(null);

  const sortedKps = useMemo(
    () => [...data.kps].sort((a, b) => extractKpNumber(a.kpId) - extractKpNumber(b.kpId)),
    [data.kps]
  );

  const filteredKps = useMemo(() => {
    const q = normalizeVietnameseSearch(kpSearch);
    if (!q) return sortedKps;
    return sortedKps.filter((kp) =>
      normalizeVietnameseSearch(`${kp.kpId} ${kp.name} ${kp.dtv} ${kp.dataEntry}`).includes(q)
    );
  }, [sortedKps, kpSearch]);

  // Nếu KP đang chọn bị lọc mất khi gõ tìm nhanh, giữ nguyên hoặc chọn KP đầu tiên khớp
  useEffect(() => {
    if (kpSearch.trim() && filteredKps.length > 0) {
      if (!filteredKps.some((k) => k.kpId === kpId)) {
        setKpId(filteredKps[0].kpId);
      }
    }
  }, [kpSearch, filteredKps, kpId]);

  const summary = useMemo(
    () => computeContentSummary(data, content),
    [data, content]
  );

  const selectedRow = useMemo(
    () => summary.rows.find((r) => r.kpId === kpId) || null,
    [summary.rows, kpId]
  );

  const exactDateRecord = useMemo(
    () =>
      data.history.find(
        (h) => h.date === date && h.kpId === kpId && h.content === content
      ) || null,
    [data.history, date, kpId, content]
  );

  // Tự động điền số liệu sẵn có của ngày đang chọn (hoặc số liệu cộng dồn gần nhất)
  useEffect(() => {
    setFormError(null);
    setExceedWarning(null);
    const sourceThu = exactDateRecord?.thu ?? selectedRow?.thu ?? { tt: 0, tm: 0, total: 0 };
    const sourceNhap = exactDateRecord?.nhap ?? selectedRow?.nhap ?? { tt: 0, tm: 0, total: 0 };

    setThuTT(String(sourceThu.tt));
    setThuTM(String(sourceThu.tm));
    setNhapTT(String(sourceNhap.tt));
    setNhapTM(String(sourceNhap.tm));
    setThuTotal(String(sourceThu.total));
    setNhapTotal(String(sourceNhap.total));
  }, [kpId, content, date, exactDateRecord, selectedRow]);

  const isPcgd = content === 'PCGD';
  const parsedThuTT = parseNonNegIntInput(thuTT);
  const parsedThuTM = parseNonNegIntInput(thuTM);
  const parsedNhapTT = parseNonNegIntInput(nhapTT);
  const parsedNhapTM = parseNonNegIntInput(nhapTM);
  const parsedThuTotal = isPcgd
    ? parsedThuTT !== null && parsedThuTM !== null
      ? parsedThuTT + parsedThuTM
      : null
    : parseNonNegIntInput(thuTotal);
  const parsedNhapTotal = isPcgd
    ? parsedNhapTT !== null && parsedNhapTM !== null
      ? parsedNhapTT + parsedNhapTM
      : null
    : parseNonNegIntInput(nhapTotal);

  const validateBeforeConfirm = (): boolean => {
    setFormError(null);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('Vui lòng chọn ngày hợp lệ.');
      return false;
    }

    if (isPcgd) {
      if (
        parsedThuTT === null ||
        parsedThuTM === null ||
        parsedNhapTT === null ||
        parsedNhapTM === null
      ) {
        setFormError('Tất cả ô số phiếu phải là số nguyên không âm (≥ 0).');
        return false;
      }
      if (parsedNhapTT > parsedThuTT) {
        setFormError(
          `Phiếu nhập liệu thường trú (${formatInt(parsedNhapTT)}) không được lớn hơn phiếu thu vào thường trú (${formatInt(parsedThuTT)}).`
        );
        return false;
      }
      if (parsedNhapTM > parsedThuTM) {
        setFormError(
          `Phiếu nhập liệu tạm trú (${formatInt(parsedNhapTM)}) không được lớn hơn phiếu thu vào tạm trú (${formatInt(parsedThuTM)}).`
        );
        return false;
      }
    } else {
      if (parsedThuTotal === null || parsedNhapTotal === null) {
        setFormError('Số phiếu thu vào và nhập liệu phải là số nguyên không âm (≥ 0).');
        return false;
      }
      if (parsedNhapTotal > parsedThuTotal) {
        setFormError(
          `Số phiếu đã nhập liệu (${formatInt(parsedNhapTotal)}) không được lớn hơn số phiếu thu vào (${formatInt(parsedThuTotal)}).`
        );
        return false;
      }
    }
    return true;
  };

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforeConfirm()) return;
    setConfirmOpen(true);
  };

  const executeSave = async (force: boolean) => {
    if (parsedThuTotal === null || parsedNhapTotal === null) return;
    setSubmitting(true);
    setFormError(null);

    const result = await saveProgress(pin, {
      date,
      kpId,
      content,
      thu: isPcgd
        ? { tt: parsedThuTT ?? 0, tm: parsedThuTM ?? 0, total: parsedThuTotal }
        : { tt: 0, tm: 0, total: parsedThuTotal },
      nhap: isPcgd
        ? { tt: parsedNhapTT ?? 0, tm: parsedNhapTM ?? 0, total: parsedNhapTotal }
        : { tt: 0, tm: 0, total: parsedNhapTotal },
      force,
    });

    setSubmitting(false);

    if (result.ok) {
      setConfirmOpen(false);
      setExceedWarning(null);
      notify('success', result.message || 'Đã lưu tiến độ thành công.');
      return;
    }

    if (result.code === 'EXCEEDS_TARGET') {
      setConfirmOpen(false);
      setExceedWarning(
        result.error || 'Số phiếu thu vào vượt chỉ tiêu giao. Bạn có muốn vẫn lưu?'
      );
      return;
    }

    setConfirmOpen(false);
    setExceedWarning(null);
    const errMsg = result.error || 'Không thể lưu tiến độ.';
    setFormError(errMsg);
    notify('error', errMsg);
  };

  const projectedPercent =
    selectedRow?.hasTarget && parsedNhapTotal !== null && selectedRow.giao.total > 0
      ? (parsedNhapTotal / selectedRow.giao.total) * 100
      : null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Cột trái: Form nhập số liệu */}
      <form
        onSubmit={handleOpenConfirm}
        className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-xs space-y-5"
      >
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs sm:text-sm text-[#0B2A5B] flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#003A7A]" />
          <div>
            <strong>Lưu ý quan trọng:</strong> Nhập số <strong>cộng dồn đến hết ngày đã chọn</strong>. Nếu lưu lại cùng một ngày cho cùng khu phố, hệ thống sẽ tự động ghi đè dòng cũ.
          </div>
        </div>

        {/* 1. Chọn nội dung */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
            1. Nội dung điều tra
          </label>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {(['PCGD', 'TNBQ'] as ContentType[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setContent(item)}
                className={`min-h-[46px] rounded-xl border px-3 py-2.5 text-sm font-bold transition cursor-pointer ${
                  content === item
                    ? 'border-[#0B2A5B] bg-[#0B2A5B] text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item === 'PCGD' ? 'PCGD-XMC' : 'Thu nhập BQ'}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Chọn khu phố (có tìm nhanh) & Chọn ngày */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="admin-kp-select"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
            >
              2. Khu phố (51 KP)
            </label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={kpSearch}
                onChange={(e) => setKpSearch(e.target.value)}
                placeholder="Tìm nhanh số KP hoặc tên ĐTV..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0B2A5B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
              />
            </div>
            <select
              id="admin-kp-select"
              value={kpId}
              onChange={(e) => setKpId(e.target.value)}
              className="mt-2 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-[#0B2A5B] focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
            >
              {filteredKps.map((kp) => (
                <option key={kp.kpId} value={kp.kpId}>
                  {kp.name} ({kp.kpId}) – {kp.dtv || 'Chưa có ĐTV'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="admin-date-input"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
            >
              3. Ngày báo cáo
            </label>
            <input
              id="admin-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-2 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              {exactDateRecord
                ? `Đã có số liệu ngày ${formatDateVN(date)} (lưu mới sẽ ghi đè).`
                : 'Chưa có dòng dữ liệu cho ngày này (tự gợi ý số cộng dồn gần nhất).'}
            </p>
          </div>
        </div>

        {/* 4. Ô nhập số liệu */}
        {isPcgd ? (
          <div className="space-y-4">
            {/* Phiếu thu vào PCGD */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#0B2A5B]">
                  Số phiếu thu vào (cộng dồn)
                </span>
                <span className="rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-900 tabular-nums">
                  Tổng thu: {parsedThuTotal !== null ? formatInt(parsedThuTotal) : '—'}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pcgd-thu-tt"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Thường trú
                  </label>
                  <input
                    id="pcgd-thu-tt"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={thuTT}
                    onChange={(e) => setThuTT(e.target.value.replace(/[^\d]/g, ''))}
                    className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 tabular-nums focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pcgd-thu-tm"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Tạm trú
                  </label>
                  <input
                    id="pcgd-thu-tm"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={thuTM}
                    onChange={(e) => setThuTM(e.target.value.replace(/[^\d]/g, ''))}
                    className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 tabular-nums focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
                  />
                </div>
              </div>
            </div>

            {/* Phiếu đã nhập liệu PCGD */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#0B2A5B]">
                  Số phiếu đã nhập liệu (cộng dồn)
                </span>
                <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900 tabular-nums">
                  Tổng nhập: {parsedNhapTotal !== null ? formatInt(parsedNhapTotal) : '—'}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pcgd-nhap-tt"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Thường trú
                  </label>
                  <input
                    id="pcgd-nhap-tt"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={nhapTT}
                    onChange={(e) => setNhapTT(e.target.value.replace(/[^\d]/g, ''))}
                    className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 tabular-nums focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pcgd-nhap-tm"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Tạm trú
                  </label>
                  <input
                    id="pcgd-nhap-tm"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={nhapTM}
                    onChange={(e) => setNhapTM(e.target.value.replace(/[^\d]/g, ''))}
                    className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 tabular-nums focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tnbq-thu-total"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
              >
                Số phiếu thu vào (cộng dồn)
              </label>
              <input
                id="tnbq-thu-total"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={thuTotal}
                onChange={(e) => setThuTotal(e.target.value.replace(/[^\d]/g, ''))}
                className="mt-2 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 tabular-nums focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
              />
            </div>
            <div>
              <label
                htmlFor="tnbq-nhap-total"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
              >
                Số phiếu đã nhập liệu (cộng dồn)
              </label>
              <input
                id="tnbq-nhap-total"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={nhapTotal}
                onChange={(e) => setNhapTotal(e.target.value.replace(/[^\d]/g, ''))}
                className="mt-2 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 tabular-nums focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/15"
              />
            </div>
          </div>
        )}

        {formError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800 flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{formError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2A5B] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#003A7A] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Save className="h-5 w-5" />
          )}
          Lưu số liệu tiến độ
        </button>
      </form>

      {/* Cột phải: So sánh số liệu hiện tại của KP */}
      <aside className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-xs space-y-4">
        <div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
            Số liệu hiện tại để đối chiếu
          </p>
          <h3 className="mt-1 text-lg font-extrabold text-[#0B2A5B]">
            {selectedRow ? `${selectedRow.name} (${selectedRow.kpId})` : kpId}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Nội dung: <strong className="text-slate-700">{isPcgd ? 'PCGD-XMC' : 'Thu nhập bình quân'}</strong>
            {selectedRow?.latestDate
              ? ` · Cập nhật gần nhất: ${formatDateVN(selectedRow.latestDate)}`
              : ' · Chưa có số liệu báo cáo'}
          </p>
        </div>

        {selectedRow && (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200/80 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Chỉ tiêu giao:</span>
                <strong className="text-[#0B2A5B]">
                  {selectedRow.hasTarget ? formatInt(selectedRow.giao.total) : 'Chưa có chỉ tiêu'}
                </strong>
              </div>
              {isPcgd && selectedRow.hasTarget && (
                <div className="flex justify-between text-xs text-slate-500 pl-3">
                  <span>Thường trú / Tạm trú:</span>
                  <span>
                    {formatInt(selectedRow.giao.tt)} / {formatInt(selectedRow.giao.tm)}
                  </span>
                </div>
              )}

              <div className="border-t border-slate-200/70 pt-2 flex justify-between">
                <span className="text-slate-600">Thu vào hiện tại:</span>
                <strong className="text-sky-800">{formatInt(selectedRow.thu.total)}</strong>
              </div>
              {isPcgd && (
                <div className="flex justify-between text-xs text-slate-500 pl-3">
                  <span>Thường trú / Tạm trú:</span>
                  <span>
                    {formatInt(selectedRow.thu.tt)} / {formatInt(selectedRow.thu.tm)}
                  </span>
                </div>
              )}

              <div className="border-t border-slate-200/70 pt-2 flex justify-between">
                <span className="text-slate-600">Đã nhập liệu hiện tại:</span>
                <strong className="text-emerald-800">{formatInt(selectedRow.nhap.total)}</strong>
              </div>
              {isPcgd && (
                <div className="flex justify-between text-xs text-slate-500 pl-3">
                  <span>Thường trú / Tạm trú:</span>
                  <span>
                    {formatInt(selectedRow.nhap.tt)} / {formatInt(selectedRow.nhap.tm)}
                  </span>
                </div>
              )}

              <div className="border-t border-slate-200/70 pt-2 flex justify-between">
                <span className="text-slate-600">Tiến độ hiện tại:</span>
                <strong className="text-[#0B2A5B]">{formatPercent(selectedRow.tienDo)}</strong>
              </div>
              {projectedPercent !== null && (
                <div className="flex justify-between text-xs font-semibold text-emerald-700">
                  <span>Tiến độ dự kiến sau khi lưu:</span>
                  <span>{formatPercent(projectedPercent)}</span>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 text-xs ring-1 ring-slate-200/80 space-y-1">
              <p className="font-bold text-slate-700">Nhân sự phụ trách</p>
              <p className="text-slate-600">
                Điều tra viên:{' '}
                <strong className={selectedRow.dtv ? 'text-slate-900' : 'text-orange-700'}>
                  {selectedRow.dtv || 'Chưa có'}
                </strong>
              </p>
              <p className="text-slate-600">
                Người nhập liệu:{' '}
                <strong className={selectedRow.dataEntry ? 'text-slate-900' : 'text-orange-700'}>
                  {selectedRow.dataEntry || 'Chưa có'}
                </strong>
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Hộp thoại xác nhận trước khi lưu */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl">
            <h3 className="text-base sm:text-lg font-extrabold text-[#0B2A5B]">
              Xác nhận lưu số liệu
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Vui lòng kiểm tra kỹ số liệu cộng dồn trước khi cập nhật lên hệ thống:
            </p>
            <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-sm space-y-1.5 tabular-nums ring-1 ring-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Khu phố:</span>
                <strong className="text-[#0B2A5B]">{selectedRow?.name || kpId}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nội dung:</span>
                <strong>{isPcgd ? 'PCGD-XMC' : 'Thu nhập bình quân'}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ngày báo cáo:</span>
                <strong>{formatDateVN(date)}</strong>
              </div>
              <div className="border-t border-slate-200 pt-1.5 flex justify-between">
                <span className="text-slate-500">Phiếu thu vào:</span>
                <strong className="text-sky-800">
                  {formatInt(parsedThuTotal)}
                  {isPcgd ? ` (TT: ${formatInt(parsedThuTT)} · Tạm trú: ${formatInt(parsedThuTM)})` : ''}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Đã nhập liệu:</span>
                <strong className="text-emerald-800">
                  {formatInt(parsedNhapTotal)}
                  {isPcgd ? ` (TT: ${formatInt(parsedNhapTT)} · Tạm trú: ${formatInt(parsedNhapTM)})` : ''}
                </strong>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Kiểm tra lại
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void executeSave(false)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B2A5B] px-4 py-2 text-sm font-bold text-white hover:bg-[#003A7A] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Xác nhận lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại cảnh báo vượt chỉ tiêu -> nút "Vẫn lưu" */}
      {exceedWarning && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-orange-200 bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-orange-950">
                  Số liệu vượt chỉ tiêu giao
                </h3>
                <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                  {exceedWarning}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Nếu chọn &quot;Vẫn lưu&quot;, hệ thống sẽ ghi nhận số liệu này và lưu ghi chú vào nhật ký kiểm tra.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setExceedWarning(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void executeSave(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Vẫn lưu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// TAB 2: CHỈ TIÊU (SỐ PHIẾU GIAO)
// =============================================================================

interface TargetDraft {
  tt: string;
  tm: string;
  total: string;
}

const TargetsAdminTab: React.FC<{
  pin: string;
  data: DashboardPayload;
  notify: (type: 'success' | 'error', text: string) => void;
}> = ({ pin, data, notify }) => {
  const { saveTarget } = useDashboard();
  const [content, setContent] = useState<ContentType>('PCGD');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, TargetDraft>>({});
  const [savingKpId, setSavingKpId] = useState<string | null>(null);
  const [savedKpIds, setSavedKpIds] = useState<Record<string, boolean>>({});

  const sortedKps = useMemo(
    () => [...data.kps].sort((a, b) => extractKpNumber(a.kpId) - extractKpNumber(b.kpId)),
    [data.kps]
  );

  // Đồng bộ giá trị ban đầu từ server khi đổi nội dung hoặc data mới
  useEffect(() => {
    const map: Record<string, TargetDraft> = {};
    for (const kp of sortedKps) {
      const target = data.targets.find((t) => t.kpId === kp.kpId && t.content === content);
      if (target) {
        map[kp.kpId] = {
          tt: content === 'PCGD' ? String(target.thuongTru) : '',
          tm: content === 'PCGD' ? String(target.tamTru) : '',
          total: String(target.total),
        };
      } else {
        map[kp.kpId] = { tt: '', tm: '', total: '' };
      }
    }
    setDrafts(map);
    setSavedKpIds({});
  }, [data.targets, sortedKps, content]);

  const filteredKps = useMemo(() => {
    const q = normalizeVietnameseSearch(search);
    if (!q) return sortedKps;
    return sortedKps.filter((kp) =>
      normalizeVietnameseSearch(`${kp.kpId} ${kp.name} ${kp.dtv}`).includes(q)
    );
  }, [sortedKps, search]);

  const updateDraft = (kpId: string, field: keyof TargetDraft, rawVal: string) => {
    const cleaned = rawVal.replace(/[^\d]/g, '');
    setDrafts((prev) => ({
      ...prev,
      [kpId]: { ...(prev[kpId] || { tt: '', tm: '', total: '' }), [field]: cleaned },
    }));
    setSavedKpIds((prev) => ({ ...prev, [kpId]: false }));
  };

  const handleSaveRow = async (kpId: string) => {
    const draft = drafts[kpId] || { tt: '', tm: '', total: '' };
    const isPcgd = content === 'PCGD';

    let payloadTT: number | null = null;
    let payloadTM: number | null = null;
    let payloadTotal: number | null = null;

    if (isPcgd) {
      const ttParsed = parseOptionalNonNegInt(draft.tt);
      const tmParsed = parseOptionalNonNegInt(draft.tm);
      if (!ttParsed.valid || !tmParsed.valid) {
        notify('error', 'Số phiếu giao phải là số nguyên không âm.');
        return;
      }
      if (ttParsed.value !== null || tmParsed.value !== null) {
        payloadTT = ttParsed.value ?? 0;
        payloadTM = tmParsed.value ?? 0;
        payloadTotal = payloadTT + payloadTM;
      }
    } else {
      const totalParsed = parseOptionalNonNegInt(draft.total);
      if (!totalParsed.valid) {
        notify('error', 'Số phiếu giao TNBQ phải là số nguyên không âm.');
        return;
      }
      payloadTotal = totalParsed.value;
    }

    setSavingKpId(kpId);
    const res = await saveTarget(pin, {
      kpId,
      content,
      tt: payloadTT,
      tm: payloadTM,
      total: payloadTotal,
    });
    setSavingKpId(null);

    if (res.ok) {
      setSavedKpIds((prev) => ({ ...prev, [kpId]: true }));
      notify('success', res.message || `Đã lưu chỉ tiêu ${kpId}.`);
    } else {
      notify('error', res.error || `Lỗi khi lưu chỉ tiêu ${kpId}.`);
    }
  };

  const isPcgd = content === 'PCGD';

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs sm:text-sm font-bold self-start">
          <button
            type="button"
            onClick={() => setContent('PCGD')}
            className={`rounded-lg px-4 py-2 transition cursor-pointer ${
              isPcgd ? 'bg-[#0B2A5B] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            PCGD-XMC
          </button>
          <button
            type="button"
            onClick={() => setContent('TNBQ')}
            className={`rounded-lg px-4 py-2 transition cursor-pointer ${
              !isPcgd ? 'bg-[#0B2A5B] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Thu nhập BQ
          </button>
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm khu phố..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-[#0B2A5B] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <p className="text-xs text-slate-500 px-1">
        Để trống ô nếu khu phố chưa có chỉ tiêu giao (khác với nhập 0). Lưu riêng từng dòng sau khi chỉnh sửa.
      </p>

      {/* Danh sách chỉnh sửa responsive */}
      <div className="space-y-2.5">
        {filteredKps.map((kp) => {
          const draft = drafts[kp.kpId] || { tt: '', tm: '', total: '' };
          const ttNum = draft.tt === '' ? null : Number(draft.tt);
          const tmNum = draft.tm === '' ? null : Number(draft.tm);
          const computedTotal =
            isPcgd && (ttNum !== null || tmNum !== null)
              ? (ttNum ?? 0) + (tmNum ?? 0)
              : null;
          const isSaving = savingKpId === kp.kpId;
          const isSaved = savedKpIds[kp.kpId];

          return (
            <div
              key={kp.kpId}
              className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:px-4 sm:py-3 shadow-2xs flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0 md:w-44 shrink-0">
                <p className="text-sm font-extrabold text-[#0B2A5B]">{kp.name}</p>
                <p className="text-xs text-slate-500 truncate">{kp.dtv || 'Chưa có ĐTV'}</p>
              </div>

              {isPcgd ? (
                <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500">
                      Thường trú
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="Trống"
                      value={draft.tt}
                      onChange={(e) => updateDraft(kp.kpId, 'tt', e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm font-semibold tabular-nums focus:border-[#0B2A5B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500">
                      Tạm trú
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="Trống"
                      value={draft.tm}
                      onChange={(e) => updateDraft(kp.kpId, 'tm', e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm font-semibold tabular-nums focus:border-[#0B2A5B] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex flex-col justify-end">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Tổng giao (tự tính)
                    </span>
                    <div className="mt-1 flex min-h-[42px] items-center rounded-lg bg-slate-50 px-3 text-sm font-extrabold text-[#0B2A5B] ring-1 ring-slate-200 tabular-nums">
                      {computedTotal !== null ? formatInt(computedTotal) : 'Chưa có'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 md:max-w-xs">
                  <label className="block text-[11px] font-semibold text-slate-500">
                    Tổng số phiếu giao (TNBQ)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Chưa có chỉ tiêu"
                    value={draft.total}
                    onChange={(e) => updateDraft(kp.kpId, 'total', e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm font-semibold tabular-nums focus:border-[#0B2A5B] focus:outline-none"
                  />
                </div>
              )}

              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveRow(kp.kpId)}
                className={`min-h-[42px] md:w-28 shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer disabled:opacity-60 ${
                  isSaved
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-[#0B2A5B] text-white hover:bg-[#003A7A]'
                }`}
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isSaved ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {isSaved ? 'Đã lưu' : 'Lưu'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// =============================================================================
// TAB 3: NHÂN SỰ (CHỈ HỌ TÊN ĐTV & NGƯỜI NHẬP LIỆU)
// =============================================================================

const StaffAdminTab: React.FC<{
  pin: string;
  data: DashboardPayload;
  notify: (type: 'success' | 'error', text: string) => void;
}> = ({ pin, data, notify }) => {
  const { saveStaff } = useDashboard();
  const [search, setSearch] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, { dtv: string; dataEntry: string }>>({});
  const [savingKpId, setSavingKpId] = useState<string | null>(null);
  const [savedKpIds, setSavedKpIds] = useState<Record<string, boolean>>({});

  const sortedKps = useMemo(
    () => [...data.kps].sort((a, b) => extractKpNumber(a.kpId) - extractKpNumber(b.kpId)),
    [data.kps]
  );

  useEffect(() => {
    const map: Record<string, { dtv: string; dataEntry: string }> = {};
    for (const kp of sortedKps) {
      map[kp.kpId] = { dtv: kp.dtv, dataEntry: kp.dataEntry };
    }
    setDrafts(map);
  }, [sortedKps]);

  const filteredKps = useMemo(() => {
    const q = normalizeVietnameseSearch(search);
    return sortedKps.filter((kp) => {
      if (onlyMissing && kp.dtv.trim() && kp.dataEntry.trim()) return false;
      if (!q) return true;
      return normalizeVietnameseSearch(
        `${kp.kpId} ${kp.name} ${kp.dtv} ${kp.dataEntry}`
      ).includes(q);
    });
  }, [sortedKps, search, onlyMissing]);

  const handleSaveRow = async (kpId: string) => {
    const draft = drafts[kpId] || { dtv: '', dataEntry: '' };
    setSavingKpId(kpId);
    const res = await saveStaff(pin, {
      kpId,
      dtv: draft.dtv.trim(),
      dataEntry: draft.dataEntry.trim(),
    });
    setSavingKpId(null);

    if (res.ok) {
      setSavedKpIds((prev) => ({ ...prev, [kpId]: true }));
      notify('success', res.message || `Đã cập nhật nhân sự ${kpId}.`);
    } else {
      notify('error', res.error || `Lỗi khi lưu nhân sự ${kpId}.`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950 flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <span>
          <strong>Quy định bảo mật:</strong> Chỉ nhập họ tên Điều tra viên và Người nhập liệu. Tuyệt đối <strong>không</strong> nhập số điện thoại, số tài khoản ngân hàng hoặc CCCD.
        </span>
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm khu phố hoặc họ tên..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-[#0B2A5B] focus:bg-white focus:outline-none"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyMissing}
            onChange={(e) => setOnlyMissing(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-[#0B2A5B] focus:ring-[#0B2A5B]"
          />
          Chỉ hiện KP đang thiếu nhân sự
        </label>
      </div>

      <div className="space-y-2.5">
        {filteredKps.map((kp) => {
          const draft = drafts[kp.kpId] || { dtv: '', dataEntry: '' };
          const isSaving = savingKpId === kp.kpId;
          const isSaved = savedKpIds[kp.kpId];

          return (
            <div
              key={kp.kpId}
              className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:px-4 sm:py-3 shadow-2xs flex flex-col gap-3 md:flex-row md:items-end"
            >
              <div className="md:w-32 shrink-0 md:pb-2">
                <p className="text-sm font-extrabold text-[#0B2A5B]">{kp.name}</p>
                <p className="text-[11px] text-slate-400">{kp.kpId}</p>
              </div>

              <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">
                    Điều tra viên (chỉ họ tên)
                  </label>
                  <input
                    type="text"
                    placeholder="Chưa có ĐTV"
                    value={draft.dtv}
                    onChange={(e) => {
                      setDrafts((prev) => ({
                        ...prev,
                        [kp.kpId]: { ...draft, dtv: e.target.value },
                      }));
                      setSavedKpIds((prev) => ({ ...prev, [kp.kpId]: false }));
                    }}
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0B2A5B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">
                    Người nhập liệu (chỉ họ tên)
                  </label>
                  <input
                    type="text"
                    placeholder="Chưa có người nhập liệu"
                    value={draft.dataEntry}
                    onChange={(e) => {
                      setDrafts((prev) => ({
                        ...prev,
                        [kp.kpId]: { ...draft, dataEntry: e.target.value },
                      }));
                      setSavedKpIds((prev) => ({ ...prev, [kp.kpId]: false }));
                    }}
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0B2A5B] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveRow(kp.kpId)}
                className={`min-h-[42px] md:w-28 shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer disabled:opacity-60 ${
                  isSaved
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-[#0B2A5B] text-white hover:bg-[#003A7A]'
                }`}
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isSaved ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {isSaved ? 'Đã lưu' : 'Lưu'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// =============================================================================
// TRANG QUẢN TRỊ CHÍNH (#/admin)
// =============================================================================

export const AdminPage: React.FC = () => {
  const { data, loading, error, isDemo, refresh, verifyPin } = useDashboard();
  const [pin, setPin] = useState<string>(() => sessionStorage.getItem(SESSION_PIN_KEY) || '');
  const [authenticated, setAuthenticated] = useState<boolean>(() =>
    Boolean(sessionStorage.getItem(SESSION_PIN_KEY))
  );
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('progress');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToasts((prev) => [...prev, { id: Date.now() + Math.random(), type, text }]);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setVerifying(true);
    const res = await verifyPin(pinInput);
    setVerifying(false);

    if (res.ok) {
      sessionStorage.setItem(SESSION_PIN_KEY, pinInput.trim());
      setPin(pinInput.trim());
      setAuthenticated(true);
      setPinInput('');
      notify('success', res.message || 'Đăng nhập quản trị thành công.');
    } else {
      setPinError(res.error || 'Mã PIN không hợp lệ.');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_PIN_KEY);
    setPin('');
    setAuthenticated(false);
    setPinInput('');
    notify('success', 'Đã đăng xuất khỏi trang Quản trị.');
  };

  if (loading && !data) {
    return <PageSkeleton />;
  }

  if (!data) {
    return (
      <ErrorState
        message={error || 'Không có dữ liệu để quản trị.'}
        onRetry={() => void refresh()}
      />
    );
  }

  // Màn hình nhập mã PIN
  if (!authenticated) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B2A5B]/10 text-[#0B2A5B]">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-center text-xl font-extrabold text-[#0B2A5B]">
            Quản trị số liệu
          </h1>
          <p className="mt-1 text-center text-xs sm:text-sm text-slate-600">
            Dành riêng cho cán bộ Phòng Văn hóa - Xã hội, UBND Phường Tân Thuận
          </p>

          {isDemo && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <strong>Chế độ dữ liệu mẫu:</strong> Nhập mã PIN bất kỳ từ 4 ký tự trở lên để trải nghiệm giao diện nhập liệu (dữ liệu chỉ thay đổi tạm trên trình duyệt).
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="admin-pin-input"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
              >
                Mã PIN quản trị
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Nhập mã PIN..."
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-4 pr-11 text-base font-bold tracking-widest text-slate-900 focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {pinError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-red-700 flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying || !pinInput.trim()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2A5B] px-4 py-3 text-sm sm:text-base font-bold text-white transition hover:bg-[#003A7A] disabled:opacity-60 cursor-pointer"
            >
              {verifying ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
              Xác thực và tiếp tục
            </button>
          </form>
        </div>

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-3.5 py-5 sm:px-6 sm:py-6 space-y-5">
      {/* Header khu quản trị + Đăng xuất */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B2A5B] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-[#0B2A5B]">
              Quản trị dữ liệu điều tra
            </h1>
            <p className="text-xs text-slate-500">
              Cập nhật tiến độ hằng ngày, chỉ tiêu giao và nhân sự 51 khu phố
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/admin/nhap-lieu-ai${isDemo ? '?demo=1' : ''}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2 text-xs sm:text-sm font-bold text-amber-950 hover:bg-amber-100 transition"
          >
            <Sparkles className="h-4 w-4 text-amber-600" />
            Nhập liệu phiếu bằng AI (Test)
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất
          </button>
        </div>
      </div>

      {/* 3 Tab quản trị */}
      <div className="overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
        <div className="inline-flex w-max min-w-full sm:min-w-0 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-2xs gap-1">
          {[
            {
              key: 'progress' as AdminTab,
              label: 'Cập nhật tiến độ',
              shortLabel: 'Tiến độ',
              icon: ClipboardEdit,
            },
            {
              key: 'targets' as AdminTab,
              label: 'Chỉ tiêu (số phiếu giao)',
              shortLabel: 'Chỉ tiêu',
              icon: Target,
            },
            {
              key: 'staff' as AdminTab,
              label: 'Nhân sự',
              shortLabel: 'Nhân sự',
              icon: Users,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex flex-1 sm:flex-none min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-[#0B2A5B] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Nội dung tab */}
      {activeTab === 'progress' && (
        <ProgressAdminTab pin={pin} data={data} notify={notify} />
      )}
      {activeTab === 'targets' && (
        <TargetsAdminTab pin={pin} data={data} notify={notify} />
      )}
      {activeTab === 'staff' && (
        <StaffAdminTab pin={pin} data={data} notify={notify} />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </main>
  );
};
