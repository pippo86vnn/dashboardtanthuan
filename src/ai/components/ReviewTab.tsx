import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns,
  Hand,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Search,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SEED_KPS } from '../../data/seedData';
import { formatIsoDateTimeVN } from '../../utils/format';
import { aiConfirm, aiExtract, aiGetPhieu, aiSaveReview } from '../aiApi';
import {
  DS_BAC_TN,
  DS_BAC_TN_NGHE,
  DS_DAN_TOC,
  DS_DIEN_CU_TRU,
  DS_HOAN_CANH_DB,
  DS_TINH_TRANG_CU_TRU,
  DS_TON_GIAO,
} from '../constants';
import {
  createEmptyNormalizedRow,
  mapExtractedJsonToRows,
  matchSchoolFuzzy,
  splitVietnameseName,
} from '../normalizer';
import {
  AiConfig,
  AiPhieu,
  AiPhieuDetail,
  ApiMode,
  KeySlotStatus,
  NormalizedRowFields,
  PhieuStatus,
  SchoolItem,
  ValidationIssue,
} from '../types';
import { validateFormRows } from '../validator';

interface ReviewTabProps {
  pin: string;
  isDemo: boolean;
  apiMode: ApiMode;
  selectedModelId: string;
  config: AiConfig;
  schools: SchoolItem[];
  phieus: AiPhieu[];
  activePhieuId: string | null;
  freePrivacyAccepted: boolean;
  onSelectPhieu: (phieuId: string) => void;
  onKeysUpdate: (keys: KeySlotStatus[]) => void;
  onPhieusRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error', text: string) => void;
}

const STATUS_META: Record<PhieuStatus, { label: string; cls: string }> = {
  cho_xu_ly: { label: 'Chờ xử lý', cls: 'bg-slate-100 text-slate-700' },
  dang_xu_ly: { label: 'Đang xử lý', cls: 'bg-sky-100 text-sky-800' },
  can_kiem_tra: { label: 'Cần kiểm tra', cls: 'bg-amber-100 text-amber-900' },
  da_xac_nhan: { label: 'Đã xác nhận', cls: 'bg-emerald-100 text-emerald-800' },
  loi: { label: 'Lỗi', cls: 'bg-red-100 text-red-800' },
  nhap_tay: { label: 'Nhập tay', cls: 'bg-purple-100 text-purple-800' },
};

interface EditableColDef {
  key: keyof NormalizedRowFields;
  label: string;
  width: string;
  options?: string[];
  compact?: boolean;
}

const REVIEW_COLUMNS: EditableColDef[] = [
  { key: 'ho_dem', label: 'Họ đệm', width: 'w-32', compact: true },
  { key: 'ten', label: 'Tên', width: 'w-20', compact: true },
  { key: 'qh_chu_ho', label: 'QH chủ hộ', width: 'w-24', compact: true },
  { key: 'ngay', label: 'Ngày', width: 'w-14', compact: true },
  { key: 'thang', label: 'Tháng', width: 'w-14', compact: true },
  { key: 'nam_sinh', label: 'Năm sinh', width: 'w-20', compact: true },
  { key: 'nu', label: 'Nữ', width: 'w-12', options: ['', 'x'], compact: true },
  { key: 'dan_toc', label: 'Dân tộc', width: 'w-24', options: DS_DAN_TOC, compact: true },
  { key: 'ton_giao', label: 'Tôn giáo', width: 'w-28', options: ['', ...DS_TON_GIAO], compact: true },
  { key: 'khoi_hoc', label: 'Khối', width: 'w-20', compact: true },
  { key: 'lop_hoc', label: 'Lớp', width: 'w-16', compact: true },
  { key: 'ma_truong', label: 'Mã trường', width: 'w-32', compact: true },
  { key: 'bac_tn', label: 'Bậc TN', width: 'w-20', options: ['', ...DS_BAC_TN], compact: true },
  { key: 'bo_tuc', label: 'Bổ túc', width: 'w-14', options: ['', 'x'], compact: true },
  { key: 'nam_tn', label: 'Năm TN', width: 'w-24', compact: true },
  { key: 'bac_tn_nghe', label: 'TN nghề', width: 'w-24', options: ['', ...DS_BAC_TN_NGHE], compact: true },
  { key: 'nam_tn_nghe', label: 'Năm TN nghề', width: 'w-24', compact: false },
  { key: 'hoc_xong_lop', label: 'Học xong lớp', width: 'w-20', compact: true },
  { key: 'hoc_xong_nam', label: 'Học xong năm', width: 'w-24', compact: true },
  { key: 'bo_hoc_lop', label: 'Bỏ học lớp', width: 'w-20', compact: true },
  { key: 'bo_hoc_nam', label: 'Bỏ học năm', width: 'w-24', compact: true },
  { key: 'hoc_xmc', label: 'Học XMC (32)', width: 'w-16', options: ['', 'x'], compact: true },
  { key: 'cn_bc', label: 'CN BC (33)', width: 'w-16', options: ['', 'x'], compact: true },
  { key: 'tai_mu', label: 'Tái mù (34)', width: 'w-16', options: ['', 'x'], compact: true },
  { key: 'tinh_trang_cu_tru', label: 'TT cư trú', width: 'w-24', options: DS_TINH_TRANG_CU_TRU, compact: false },
  { key: 'dien_uu_tien', label: 'Diện ưu tiên', width: 'w-32', compact: false },
  { key: 'so_bang_tn', label: 'Số bằng TN', width: 'w-24', compact: false },
  { key: 'kt_van_dong', label: 'KT vận động', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kt_nghe_noi', label: 'KT nghe nói', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kt_nhin', label: 'KT nhìn', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kt_than_kinh', label: 'KT thần kinh', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kt_tri_tue', label: 'KT trí tuệ', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kt_hoc_tap', label: 'KT học tập', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kt_tu_ky', label: 'Tự kỷ', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kt_khac', label: 'KT khác', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'co_chung_nhan_kt', label: 'Chứng nhận KT', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'kha_nang_hoc_tap', label: 'Khả năng HT', width: 'w-14', options: ['', 'x'], compact: false },
  { key: 'hoan_canh_db', label: 'Hoàn cảnh ĐB', width: 'w-28', options: ['', ...DS_HOAN_CANH_DB], compact: false },
  { key: 'chi_tiet_hcdb', label: 'Chi tiết HCĐB', width: 'w-32', compact: false },
  { key: 'ho_ten_cha_me', label: 'Cha / Mẹ', width: 'w-32', compact: false },
  { key: 'ghi_chu', label: 'Ghi chú', width: 'w-32', compact: true },
];

export const ReviewTab: React.FC<ReviewTabProps> = ({
  pin,
  isDemo,
  apiMode,
  selectedModelId,
  config,
  schools,
  phieus,
  activePhieuId,
  freePrivacyAccepted,
  onSelectPhieu,
  onKeysUpdate,
  onPhieusRefresh,
  notify,
}) => {
  // Bộ lọc danh sách phiếu bên trái
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [kpFilter, setKpFilter] = useState<string>('ALL');
  const [modelFilter, setModelFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Chi tiết phiếu đang mở
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detail, setDetail] = useState<AiPhieuDetail | null>(null);
  const [rows, setRows] = useState<NormalizedRowFields[]>([]);
  const [activeRunId, setActiveRunId] = useState<string>('');
  const [headerKp, setHeaderKp] = useState<string>('');
  const [headerSoPhieu, setHeaderSoPhieu] = useState<string>('');
  const [headerChuHo, setHeaderChuHo] = useState<string>('');
  const [headerDiaChi, setHeaderDiaChi] = useState<string>('');
  const [headerCuTru, setHeaderCuTru] = useState<string>('Thường trú');
  const [headerSdt, setHeaderSdt] = useState<string>('');

  // Xem ảnh: Mặt 1/2, zoom, xoay 90°, kéo
  const [side, setSide] = useState<1 | 2>(1);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const draggingRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const [showAllCols, setShowAllCols] = useState(false);
  const [acceptWarnings, setAcceptWarnings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [rerunModel, setRerunModel] = useState(selectedModelId);

  useEffect(() => {
    setRerunModel(selectedModelId);
  }, [selectedModelId]);

  const filteredPhieus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return phieus.filter((p) => {
      if (statusFilter !== 'ALL' && p.trangThai !== statusFilter) return false;
      if (kpFilter !== 'ALL' && p.kpId !== kpFilter) return false;
      if (modelFilter !== 'ALL' && p.lastModel !== modelFilter) return false;
      if (q) {
        const hay = `${p.phieuId} ${p.soPhieu || ''} ${p.chuHo || ''} ${p.kpId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [phieus, statusFilter, kpFilter, modelFilter, searchQuery]);

  // Tự chọn phiếu đầu tiên nếu chưa chọn
  useEffect(() => {
    if (!activePhieuId && filteredPhieus.length > 0) {
      onSelectPhieu(filteredPhieus[0].phieuId);
    }
  }, [activePhieuId, filteredPhieus, onSelectPhieu]);

  const applyRowsToHeader = (list: NormalizedRowFields[], fallbackKp: string) => {
    const first = list[0];
    setHeaderKp(first?._kpId || fallbackKp || 'KP01');
    setHeaderSoPhieu(first?.so_phieu || '');
    setHeaderChuHo(
      first ? `${first.chu_ho_ho_dem} ${first.chu_ho_ten}`.trim() : ''
    );
    setHeaderDiaChi(first?.dia_chi || '');
    setHeaderCuTru(first?.dien_cu_tru || 'Thường trú');
    setHeaderSdt(first?.dien_thoai || '');
  };

  const loadPhieuDetail = useCallback(
    async (phieuId: string) => {
      setLoadingDetail(true);
      setAcceptWarnings(false);
      setSide(1);
      setZoom(1);
      setRotation(0);
      setPan({ x: 0, y: 0 });
      const res = await aiGetPhieu(pin, phieuId, config, schools, isDemo);
      setLoadingDetail(false);
      if (res.ok && res.detail) {
        setDetail(res.detail);
        const loadedRows =
          res.detail.reviewRows.length > 0
            ? res.detail.reviewRows
            : [createEmptyNormalizedRow()];
        setRows(loadedRows);
        applyRowsToHeader(loadedRows, res.detail.phieu.kpId);
        const latestOk = [...res.detail.runs].reverse().find((r) => r.trangThai === 'ok');
        setActiveRunId(latestOk?.runId || res.detail.phieu.lastRunId || '');
      } else {
        notify('error', res.error || 'Không tải được chi tiết phiếu.');
      }
    },
    [pin, config, schools, isDemo, notify]
  );

  useEffect(() => {
    if (activePhieuId) {
      void loadPhieuDetail(activePhieuId);
    }
  }, [activePhieuId, loadPhieuDetail]);

  // Đồng bộ phần đầu phiếu xuống mọi nhân khẩu cùng hộ
  const syncHeaderToRows = (
    patch: Partial<{
      kp: string;
      soPhieu: string;
      chuHo: string;
      diaChi: string;
      cuTru: string;
      sdt: string;
    }>
  ) => {
    const nextKp = patch.kp ?? headerKp;
    const nextSoPhieu = patch.soPhieu ?? headerSoPhieu;
    const nextChuHo = patch.chuHo ?? headerChuHo;
    const nextDiaChi = patch.diaChi ?? headerDiaChi;
    const nextCuTru = patch.cuTru ?? headerCuTru;
    const nextSdt = patch.sdt ?? headerSdt;

    if (patch.kp !== undefined) setHeaderKp(patch.kp);
    if (patch.soPhieu !== undefined) setHeaderSoPhieu(patch.soPhieu);
    if (patch.chuHo !== undefined) setHeaderChuHo(patch.chuHo);
    if (patch.diaChi !== undefined) setHeaderDiaChi(patch.diaChi);
    if (patch.cuTru !== undefined) setHeaderCuTru(patch.cuTru);
    if (patch.sdt !== undefined) setHeaderSdt(patch.sdt);

    const split = splitVietnameseName(nextChuHo);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        _kpId: nextKp,
        so_phieu: nextSoPhieu,
        chu_ho_ho_dem: split.hoDem,
        chu_ho_ten: split.ten,
        dia_chi: nextDiaChi,
        dien_cu_tru: nextCuTru,
        dien_thoai: nextSdt,
      }))
    );
  };

  const updateCell = (rowIdx: number, field: keyof NormalizedRowFields, value: string) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIdx) return r;
        const edited = new Set(r._editedFields || []);
        edited.add(String(field));
        const uncertain = (r._uncertainFields || []).filter((f) => f !== String(field));
        return {
          ...r,
          [field]: value,
          _editedFields: Array.from(edited),
          _uncertainFields: uncertain,
        };
      })
    );
  };

  // Kiểm tra lỗi tất cả dòng theo Mục 8
  const issues = useMemo<ValidationIssue[]>(
    () =>
      validateFormRows(rows, {
        namDieuTra: config.namDieuTra,
        hasSchoolCatalog: schools.length > 0,
        kpId: headerKp,
      }),
    [rows, config.namDieuTra, schools.length, headerKp]
  );

  const errorIssues = useMemo(() => issues.filter((i) => i.severity === 'error'), [issues]);
  const warningIssues = useMemo(() => issues.filter((i) => i.severity === 'warning'), [issues]);

  const issueByCell = useMemo(() => {
    const map = new Map<string, ValidationIssue[]>();
    for (const iss of issues) {
      const k = `${iss.rowIndex}:${iss.field}`;
      const arr = map.get(k);
      if (arr) arr.push(iss);
      else map.set(k, [iss]);
    }
    return map;
  }, [issues]);

  const currentIdx = filteredPhieus.findIndex((p) => p.phieuId === activePhieuId);
  const goPrev = () => {
    if (currentIdx > 0) onSelectPhieu(filteredPhieus[currentIdx - 1].phieuId);
  };
  const goNext = useCallback(() => {
    if (currentIdx >= 0 && currentIdx < filteredPhieus.length - 1) {
      onSelectPhieu(filteredPhieus[currentIdx + 1].phieuId);
    }
  }, [currentIdx, filteredPhieus, onSelectPhieu]);

  const canConfirm = errorIssues.length === 0 || acceptWarnings;

  const handleConfirm = useCallback(async () => {
    if (!detail) return;
    if (!canConfirm) {
      notify('error', `Còn ${errorIssues.length} ô báo đỏ vi phạm luật kiểm tra. Hãy sửa hoặc tích "Chấp nhận có cảnh báo".`);
      return;
    }
    setSaving(true);
    const res = await aiConfirm(
      pin,
      {
        phieuId: detail.phieu.phieuId,
        kpId: headerKp || detail.phieu.kpId,
        nguonRunId: activeRunId,
        rows,
        config,
      },
      isDemo
    );
    setSaving(false);
    if (res.ok) {
      notify('success', res.message || 'Đã xác nhận phiếu thành công.');
      await onPhieusRefresh();
      goNext();
    } else {
      notify('error', res.error || 'Lỗi khi xác nhận phiếu.');
    }
  }, [detail, canConfirm, errorIssues.length, pin, headerKp, activeRunId, rows, config, isDemo, notify, onPhieusRefresh, goNext]);

  // Phím tắt Ctrl+Enter để xác nhận và chuyển sang phiếu kế (Mục 5.2)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleConfirm]);

  const handleSaveDraft = async () => {
    if (!detail) return;
    setSaving(true);
    const res = await aiSaveReview(
      pin,
      {
        phieuId: detail.phieu.phieuId,
        rows,
        soPhieu: headerSoPhieu,
        chuHo: headerChuHo,
        dienCuTru: headerCuTru,
      },
      isDemo
    );
    setSaving(false);
    if (res.ok) {
      notify('success', res.message || 'Đã lưu tạm.');
      await onPhieusRefresh();
    } else {
      notify('error', res.error || 'Lỗi lưu tạm.');
    }
  };

  const handleMarkManual = async () => {
    if (!detail) return;
    setSaving(true);
    const res = await aiSaveReview(
      pin,
      { phieuId: detail.phieu.phieuId, rows, trangThai: 'nhap_tay' },
      isDemo
    );
    setSaving(false);
    if (res.ok) {
      notify('success', 'Đã chuyển phiếu sang trạng thái Nhập tay.');
      await onPhieusRefresh();
    } else {
      notify('error', res.error || 'Lỗi cập nhật trạng thái.');
    }
  };

  const handleRerunWithModel = async () => {
    if (!detail) return;
    if (apiMode === 'free' && !freePrivacyAccepted) {
      notify('error', 'Vui lòng tích xác nhận dữ liệu thử ở banner vàng phía trên.');
      return;
    }
    setRerunning(true);
    const res = await aiExtract(
      pin,
      { phieuId: detail.phieu.phieuId, model: rerunModel, mode: apiMode },
      isDemo
    );
    setRerunning(false);
    if (res.keys) onKeysUpdate(res.keys);
    if (res.ok && res.run) {
      notify('success', `Đã chạy lại bằng ${rerunModel} (${res.run.doTreMs} ms).`);
      await onPhieusRefresh();
      await loadPhieuDetail(detail.phieu.phieuId);
    } else {
      notify('error', res.error || 'Không chạy lại được bằng model đã chọn.');
    }
  };

  const handleSwitchRun = (runId: string) => {
    if (!detail) return;
    const run = detail.runs.find((r) => r.runId === runId);
    if (!run || !run.jsonTho) return;
    setActiveRunId(runId);
    const mapped = mapExtractedJsonToRows(run.jsonTho, {
      fallbackKpId: detail.phieu.kpId,
      schools,
    });
    setRows(mapped);
    applyRowsToHeader(mapped, detail.phieu.kpId);
  };

  const visibleCols = useMemo(
    () => (showAllCols ? REVIEW_COLUMNS : REVIEW_COLUMNS.filter((c) => c.compact)),
    [showAllCols]
  );

  const activeImg = side === 1 ? detail?.mat1Base64 || '' : detail?.mat2Base64 || '';

  return (
    <div className="space-y-4">
      {/* Thanh danh sách & bộ lọc phiếu */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm số phiếu, tên chủ hộ, mã phiếu..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs sm:text-sm focus:border-[#0B2A5B] focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Trạng thái: Tất cả ({phieus.length})</option>
            {Object.entries(STATUS_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>
          <select
            value={kpFilter}
            onChange={(e) => setKpFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">KP: Tất cả</option>
            {SEED_KPS.map((kp) => (
              <option key={kp.kpId} value={kp.kpId}>
                {kp.kpId}
              </option>
            ))}
          </select>
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Model: Tất cả</option>
            {config.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* Thanh chọn nhanh phiếu */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {filteredPhieus.length === 0 ? (
            <span className="text-xs text-slate-500">Không có phiếu khớp bộ lọc.</span>
          ) : (
            filteredPhieus.map((p) => {
              const active = p.phieuId === activePhieuId;
              const st = STATUS_META[p.trangThai] || STATUS_META.cho_xu_ly;
              return (
                <button
                  key={p.phieuId}
                  type="button"
                  onClick={() => onSelectPhieu(p.phieuId)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer ${
                    active
                      ? 'border-[#0B2A5B] bg-[#0B2A5B] text-white font-bold shadow-xs'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{p.kpId}</span>
                  <span>#{p.soPhieu || p.phieuId.slice(-4)}</span>
                  {p.chuHo && <span className="max-w-28 truncate opacity-85">· {p.chuHo}</span>}
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : st.cls
                    }`}
                  >
                    {st.label}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Màn hình chính 2 cột (Desktop >= 1024px) */}
      {loadingDetail ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-sm text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-[#0B2A5B]" />
          Đang tải ảnh phiếu &amp; kết quả trích xuất...
        </div>
      ) : !detail ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Chọn một phiếu ở thanh trên (hoặc tải phiếu mới ở tab <strong>Tải phiếu</strong>) để bắt đầu đối chiếu.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
          {/* CỘT TRÁI: TRÌNH XEM ẢNH PHIẾU (Mặt 1/2, Zoom, Kéo, Xoay 90°) */}
          <div className="lg:col-span-5 lg:sticky lg:top-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setSide(1)}
                  className={`rounded-lg px-3 py-1 cursor-pointer ${
                    side === 1 ? 'bg-[#0B2A5B] text-white' : 'text-slate-600'
                  }`}
                >
                  Mặt 1
                </button>
                <button
                  type="button"
                  onClick={() => setSide(2)}
                  disabled={!detail.mat2Base64}
                  className={`rounded-lg px-3 py-1 cursor-pointer disabled:opacity-40 ${
                    side === 2 ? 'bg-[#0B2A5B] text-white' : 'text-slate-600'
                  }`}
                >
                  Mặt 2
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                  title="Thu nhỏ"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="w-12 text-center text-xs font-bold tabular-nums text-slate-700">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.25) * 100) / 100))}
                  title="Phóng to"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  title="Xoay 90°"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Đặt lại
                </button>
              </div>
            </div>

            <div
              onMouseDown={(e) => {
                draggingRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: pan.x,
                  origY: pan.y,
                };
              }}
              onMouseMove={(e) => {
                if (!draggingRef.current.active) return;
                setPan({
                  x: draggingRef.current.origX + (e.clientX - draggingRef.current.startX),
                  y: draggingRef.current.origY + (e.clientY - draggingRef.current.startY),
                });
              }}
              onMouseUp={() => {
                draggingRef.current.active = false;
              }}
              onMouseLeave={() => {
                draggingRef.current.active = false;
              }}
              className="relative h-[420px] lg:h-[620px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900/5 cursor-grab active:cursor-grabbing select-none flex items-center justify-center"
            >
              {activeImg ? (
                <img
                  src={activeImg}
                  alt={`Ảnh phiếu mặt ${side}`}
                  draggable={false}
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                  }}
                  className="max-h-full max-w-full object-contain transition-transform duration-75"
                />
              ) : (
                <p className="text-xs text-slate-400">Không có ảnh cho mặt {side}.</p>
              )}
            </div>

            <p className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>Giữ chuột kéo để di chuyển ảnh · Ảnh lưu riêng tư trên Drive</span>
              {detail.phieu.xacNhanLuc && (
                <span className="font-semibold text-emerald-700">
                  Xác nhận: {formatIsoDateTimeVN(detail.phieu.xacNhanLuc)}
                </span>
              )}
            </p>
          </div>

          {/* CỘT PHẢI: ĐẦU PHIẾU + BẢNG NHÂN KHẨU 51 CỘT + CHÚ THÍCH MÀU */}
          <div className="lg:col-span-7 space-y-3.5 min-w-0">
            {/* Cảnh báo thiếu danh mục trường */}
            {schools.length === 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Thiếu danh mục trường (AI_Truong):</strong> cột Mã trường đang để trống. Hãy dán CSV danh mục trường ở tab <strong>Cấu hình</strong>.
                </span>
              </div>
            )}

            {/* Chọn bản chạy model & Chạy lại với model khác */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-600">Bản trích xuất:</span>
                <select
                  value={activeRunId}
                  onChange={(e) => handleSwitchRun(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B2A5B]"
                >
                  {detail.runs.length === 0 && <option value="">Chưa có lần chạy AI</option>}
                  {detail.runs.map((r) => (
                    <option key={r.runId} value={r.runId}>
                      {r.model} ({r.trangThai}) – {r.doTreMs}ms
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={rerunModel}
                  onChange={(e) => setRerunModel(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700"
                >
                  {config.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={rerunning}
                  onClick={() => void handleRerunWithModel()}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                >
                  {rerunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Chạy lại model khác
                </button>
              </div>
            </div>

            {/* Phần đầu phiếu */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0B2A5B] mb-2.5">
                Thông tin đầu phiếu (áp dụng chung cho mọi nhân khẩu trong hộ)
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">Khu phố</label>
                  <select
                    value={headerKp}
                    onChange={(e) => syncHeaderToRows({ kp: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-[#0B2A5B]"
                  >
                    {SEED_KPS.map((k) => (
                      <option key={k.kpId} value={k.kpId}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">Số phiếu</label>
                  <input
                    type="text"
                    value={headerSoPhieu}
                    onChange={(e) => syncHeaderToRows({ soPhieu: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">Diện cư trú</label>
                  <select
                    value={headerCuTru}
                    onChange={(e) => syncHeaderToRows({ cuTru: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <option value="">-- Chọn --</option>
                    {DS_DIEN_CU_TRU.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">Họ tên chủ hộ</label>
                  <input
                    type="text"
                    value={headerChuHo}
                    onChange={(e) => syncHeaderToRows({ chuHo: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">Địa chỉ</label>
                  <input
                    type="text"
                    value={headerDiaChi}
                    onChange={(e) => syncHeaderToRows({ diaChi: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">Điện thoại</label>
                  <input
                    type="text"
                    value={headerSdt}
                    onChange={(e) => syncHeaderToRows({ sdt: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Bảng nhân khẩu sửa trực tiếp */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <span className="font-extrabold text-[#0B2A5B] text-xs">
                    Danh sách nhân khẩu ({rows.length} người)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-3 rounded border border-amber-400 bg-amber-100" /> AI chưa chắc
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-3 rounded border border-red-400 bg-red-100" /> Lỗi luật
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-3 rounded border border-sky-400 bg-sky-100" /> Đã sửa
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAllCols((s) => !s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Columns className="h-3.5 w-3.5" />
                    {showAllCols ? 'Thu gọn cột' : 'Hiện đủ cột'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextRow = createEmptyNormalizedRow();
                      const split = splitVietnameseName(headerChuHo);
                      nextRow.tt = String(rows.length + 1);
                      nextRow._kpId = headerKp;
                      nextRow.so_phieu = headerSoPhieu;
                      nextRow.chu_ho_ho_dem = split.hoDem;
                      nextRow.chu_ho_ten = split.ten;
                      nextRow.dia_chi = headerDiaChi;
                      nextRow.dien_cu_tru = headerCuTru;
                      nextRow.dien_thoai = headerSdt;
                      setRows((prev) => [...prev, nextRow]);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#0B2A5B] hover:bg-blue-100 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm người
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-max min-w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0B2A5B] text-[11px] font-bold text-white">
                      <th className="sticky left-0 z-10 bg-[#0B2A5B] px-2 py-2 text-center w-9">#</th>
                      {visibleCols.map((col) => (
                        <th key={String(col.key)} className="px-2 py-2 text-left whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                      <th className="px-2 py-2 text-center w-9">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((row, rIdx) => {
                      const schoolMatches =
                        row._rawSchoolName && schools.length > 0
                          ? matchSchoolFuzzy(row._rawSchoolName, schools, 3)
                          : [];

                      return (
                        <tr key={rIdx} className="hover:bg-slate-50/60">
                          <td className="sticky left-0 z-10 bg-slate-50 px-2 py-1.5 text-center font-bold text-slate-600 tabular-nums border-r border-slate-200">
                            {rIdx + 1}
                          </td>

                          {visibleCols.map((col) => {
                            const cellIssues = issueByCell.get(`${rIdx}:${String(col.key)}`) || [];
                            const hasErr = cellIssues.some((i) => i.severity === 'error');
                            const hasWarn = cellIssues.some((i) => i.severity === 'warning');
                            const isUncertain = row._uncertainFields?.includes(String(col.key));
                            const isEdited = row._editedFields?.includes(String(col.key));

                            const colorCls = hasErr
                              ? 'border-red-500 bg-red-50 text-red-950'
                              : isUncertain || hasWarn
                                ? 'border-amber-400 bg-amber-50 text-amber-950'
                                : isEdited
                                  ? 'border-sky-400 bg-sky-50 text-sky-950'
                                  : 'border-slate-200 bg-white text-slate-900';

                            const tooltip = cellIssues.map((i) => i.message).join(' | ') || (isUncertain ? 'AI đánh dấu chưa chắc chắn' : '');

                            return (
                              <td key={String(col.key)} className="p-1 align-top">
                                {col.options ? (
                                  <select
                                    value={String(row[col.key] ?? '')}
                                    title={tooltip}
                                    onChange={(e) => updateCell(rIdx, col.key, e.target.value)}
                                    className={`${col.width} rounded border px-1.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/30 ${colorCls}`}
                                  >
                                    {!col.options.includes(String(row[col.key] ?? '')) && (
                                      <option value={String(row[col.key] ?? '')}>
                                        {String(row[col.key] ?? '')}
                                      </option>
                                    )}
                                    {col.options.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt || '—'}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <div>
                                    <input
                                      type="text"
                                      value={String(row[col.key] ?? '')}
                                      title={tooltip}
                                      onChange={(e) => updateCell(rIdx, col.key, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                                          e.preventDefault();
                                          const inputs = Array.from(
                                            document.querySelectorAll<HTMLElement>(
                                              'tbody input, tbody select'
                                            )
                                          );
                                          const i = inputs.indexOf(e.currentTarget);
                                          if (i >= 0 && i < inputs.length - 1) {
                                            inputs[i + 1].focus();
                                          }
                                        }
                                      }}
                                      className={`${col.width} rounded border px-1.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/30 ${colorCls}`}
                                    />
                                    {/* Gợi ý tối đa 3 trường khớp gần đúng ở cột Mã trường */}
                                    {col.key === 'ma_truong' && row._rawSchoolName && (
                                      <div className="mt-1 space-y-0.5">
                                        <p className="text-[10px] text-slate-500 truncate max-w-32" title={row._rawSchoolName}>
                                          Phiếu: {row._rawSchoolName}
                                        </p>
                                        {schoolMatches.map((m) => (
                                          <button
                                            key={m.school.maTruong}
                                            type="button"
                                            onClick={() => updateCell(rIdx, 'ma_truong', m.school.maTruong)}
                                            className="block w-full truncate rounded bg-blue-50 px-1 py-0.5 text-left text-[10px] font-semibold text-[#0B2A5B] hover:bg-blue-100 cursor-pointer"
                                            title={`${m.school.maTruong} – ${m.school.tenTruong} (${Math.round(m.score * 100)}%)`}
                                          >
                                            {m.school.maTruong}: {m.school.tenTruong}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                            );
                          })}

                          <td className="p-1 text-center align-top">
                            <button
                              type="button"
                              disabled={rows.length <= 1}
                              onClick={() => setRows((prev) => prev.filter((_, i) => i !== rIdx))}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Danh sách thông báo lỗi & cảnh báo */}
              {(errorIssues.length > 0 || warningIssues.length > 0) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
                  {errorIssues.map((iss, idx) => (
                    <p key={`e-${idx}`} className="text-red-700 font-semibold flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Dòng {iss.rowIndex + 1} ({iss.field}): {iss.message}
                      </span>
                    </p>
                  ))}
                  {warningIssues.map((iss, idx) => (
                    <p key={`w-${idx}`} className="text-amber-800 flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span>
                        Dòng {iss.rowIndex + 1} ({iss.field}): {iss.message}
                      </span>
                    </p>
                  ))}
                </div>
              )}

              {/* Thanh nút thao tác */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIdx <= 0}
                    onClick={goPrev}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Phiếu trước
                  </button>
                  <button
                    type="button"
                    disabled={currentIdx < 0 || currentIdx >= filteredPhieus.length - 1}
                    onClick={goNext}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Phiếu sau
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleMarkManual()}
                    className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100 cursor-pointer"
                  >
                    <Hand className="h-3.5 w-3.5" />
                    Chuyển nhập tay
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {errorIssues.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptWarnings}
                        onChange={(e) => setAcceptWarnings(e.target.checked)}
                        className="h-4 w-4 rounded border-amber-400 text-amber-600"
                      />
                      Chấp nhận có cảnh báo ({errorIssues.length})
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveDraft()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Lưu tạm
                  </button>

                  <button
                    type="button"
                    disabled={saving || !canConfirm}
                    onClick={() => void handleConfirm()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-45 cursor-pointer"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Xác nhận phiếu (Ctrl+Enter)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
