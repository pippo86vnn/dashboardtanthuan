import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Link2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Scissors,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { SEED_KPS } from '../../data/seedData';
import { aiExtract, aiUploadPhieu } from '../aiApi';
import { autoPairFiles, ImagePairDraft, prepareImageBase64 } from '../imageUtils';
import { AiConfig, AiPhieu, ApiMode, DataMode, KeySlotStatus } from '../types';

interface UploadTabProps {
  pin: string;
  isDemo: boolean;
  apiMode: ApiMode;
  selectedModelId: string;
  config: AiConfig;
  phieus: AiPhieu[];
  freePrivacyAccepted: boolean;
  onKeysUpdate: (keys: KeySlotStatus[]) => void;
  onPhieusRefresh: () => Promise<void>;
  onJumpToReview: (phieuId: string) => void;
  notify: (type: 'success' | 'error', text: string) => void;
}

interface QueueState {
  running: boolean;
  paused: boolean;
  total: number;
  done: number;
  failed: number;
  currentText: string;
  cooldownSecLeft: number;
}

export const UploadTab: React.FC<UploadTabProps> = ({
  pin,
  isDemo,
  apiMode,
  selectedModelId,
  config,
  phieus,
  freePrivacyAccepted,
  onKeysUpdate,
  onPhieusRefresh,
  onJumpToReview,
  notify,
}) => {
  const [kpId, setKpId] = useState('KP06');
  const [dataMode, setDataMode] = useState<DataMode>('mau');
  const [keepOriginal, setKeepOriginal] = useState(false);
  const [pairs, setPairs] = useState<ImagePairDraft[]>([]);
  const [queue, setQueue] = useState<QueueState>({
    running: false,
    paused: false,
    total: 0,
    done: 0,
    failed: 0,
    currentText: '',
    cooldownSecLeft: 0,
  });

  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const pendingServerPhieus = useMemo(
    () => phieus.filter((p) => p.trangThai === 'cho_xu_ly' || p.trangThai === 'loi'),
    [phieus]
  );

  const canRun = apiMode === 'paid' || freePrivacyAccepted;

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      notify('error', 'Vui lòng chọn tệp ảnh (JPG, PNG, HEIC/WebP).');
      return;
    }
    const newPairs = autoPairFiles(files, kpId);
    setPairs((prev) => [...prev, ...newPairs]);
  };

  const handleSwapPair = (idx: number) => {
    setPairs((prev) =>
      prev.map((p, i) =>
        i === idx
          ? {
              ...p,
              frontFile: p.backFile,
              backFile: p.frontFile,
              frontPreviewUrl: p.backPreviewUrl,
              backPreviewUrl: p.frontPreviewUrl,
            }
          : p
      )
    );
  };

  const handleSplitPair = (idx: number) => {
    setPairs((prev) => {
      const target = prev[idx];
      if (!target || !target.frontFile || !target.backFile) return prev;
      const first: ImagePairDraft = {
        ...target,
        id: `${target.id}-a`,
        backFile: null,
        backPreviewUrl: '',
      };
      const second: ImagePairDraft = {
        id: `${target.id}-b`,
        kpId: target.kpId,
        frontFile: target.backFile,
        backFile: null,
        frontPreviewUrl: target.backPreviewUrl,
        backPreviewUrl: '',
      };
      return [...prev.slice(0, idx), first, second, ...prev.slice(idx + 1)];
    });
  };

  const handleMergeWithNext = (idx: number) => {
    setPairs((prev) => {
      const curr = prev[idx];
      const next = prev[idx + 1];
      if (!curr || !next) return prev;
      if (curr.backFile || next.backFile) {
        notify('error', 'Chỉ ghép được 2 mục đang có 1 ảnh lẻ.');
        return prev;
      }
      const merged: ImagePairDraft = {
        ...curr,
        backFile: next.frontFile,
        backPreviewUrl: next.frontPreviewUrl,
      };
      return [...prev.slice(0, idx), merged, ...prev.slice(idx + 2)];
    });
  };

  const handleRemovePair = (idx: number) => {
    setPairs((prev) => prev.filter((_, i) => i !== idx));
  };

  const sleepWithControl = async (ms: number): Promise<boolean> => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (cancelledRef.current) return false;
      const secLeft = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setQueue((q) => ({ ...q, cooldownSecLeft: secLeft }));
      await new Promise((r) => setTimeout(r, 350));
    }
    setQueue((q) => ({ ...q, cooldownSecLeft: 0 }));
    return true;
  };

  const waitWhilePaused = async (): Promise<boolean> => {
    while (pausedRef.current) {
      if (cancelledRef.current) return false;
      await new Promise((r) => setTimeout(r, 300));
    }
    return !cancelledRef.current;
  };

  /**
   * Điều phối hàng đợi chạy AI ở phía client (mỗi aiExtract là 1 request riêng tránh giới hạn 6 phút GAS).
   */
  const runExtractionQueue = async (phieuIds: string[]) => {
    if (phieuIds.length === 0) return;
    pausedRef.current = false;
    cancelledRef.current = false;

    setQueue({
      running: true,
      paused: false,
      total: phieuIds.length,
      done: 0,
      failed: 0,
      currentText: `Bắt đầu xử lý ${phieuIds.length} phiếu bằng ${selectedModelId}...`,
      cooldownSecLeft: 0,
    });

    let doneCount = 0;
    let failCount = 0;
    let lastSuccessId = '';

    const processSingle = async (pid: string): Promise<'ok' | 'stop_all' | 'failed'> => {
      for (let retryWait = 0; retryWait < 5; retryWait++) {
        if (!(await waitWhilePaused())) return 'stop_all';

        setQueue((q) => ({
          ...q,
          currentText: `Đang trích xuất phiếu ${pid} (${selectedModelId})...`,
        }));

        const res = await aiExtract(
          pin,
          { phieuId: pid, model: selectedModelId, mode: apiMode },
          isDemo
        );

        if (res.keys) onKeysUpdate(res.keys);

        if (res.ok) {
          lastSuccessId = pid;
          return 'ok';
        }

        if (res.code === 'KEY_COOLDOWN_WAIT' && res.waitMs && res.waitMs > 0) {
          setQueue((q) => ({
            ...q,
            currentText: res.error || 'Đang chờ hết thời gian giãn cách / cooldown...',
          }));
          const cont = await sleepWithControl(res.waitMs + 500);
          if (!cont) return 'stop_all';
          continue;
        }

        if (res.code === 'ALL_KEYS_EXHAUSTED') {
          notify(
            'error',
            res.error || 'Cả 3 key miễn phí đã hết hạn mức. Hàng đợi đã tạm dừng.'
          );
          return 'stop_all';
        }

        if (res.code === 'MODEL_NOT_FOUND') {
          notify('error', res.error || 'Model không khả dụng ở chế độ này (404).');
          return 'stop_all';
        }

        notify('error', `Phiếu ${pid}: ${res.error || 'Trích xuất thất bại.'}`);
        return 'failed';
      }
      return 'failed';
    };

    const concurrency = apiMode === 'paid' ? Math.max(1, Math.min(3, config.paidConcurrency || 2)) : 1;
    let cursor = 0;
    let stoppedAll = false;

    const worker = async () => {
      while (!stoppedAll && !cancelledRef.current) {
        const idx = cursor++;
        if (idx >= phieuIds.length) break;
        const pid = phieuIds[idx];
        const outcome = await processSingle(pid);
        if (outcome === 'stop_all') {
          stoppedAll = true;
          break;
        }
        if (outcome === 'ok') doneCount++;
        else failCount++;
        setQueue((q) => ({ ...q, done: doneCount, failed: failCount }));
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    setQueue((q) => ({
      ...q,
      running: false,
      paused: false,
      cooldownSecLeft: 0,
      currentText: cancelledRef.current
        ? 'Đã hủy hàng đợi.'
        : stoppedAll
          ? 'Hàng đợi tạm dừng do hết hạn mức hoặc lỗi model.'
          : `Hoàn tất: ${doneCount} thành công, ${failCount} lỗi.`,
    }));

    await onPhieusRefresh();
    if (doneCount > 0) {
      notify('success', `Đã trích xuất xong ${doneCount}/${phieuIds.length} phiếu.`);
      if (lastSuccessId && phieuIds.length === 1) {
        onJumpToReview(lastSuccessId);
      }
    }
  };

  const handleUploadAndRun = async () => {
    if (!canRun) {
      notify('error', 'Vui lòng tích xác nhận dữ liệu thử ở banner vàng phía trên.');
      return;
    }
    if (pairs.length === 0) {
      notify('error', 'Chưa có ảnh phiếu nào được chọn.');
      return;
    }

    const uploadedIds: string[] = [];
    setQueue({
      running: true,
      paused: false,
      total: pairs.length,
      done: 0,
      failed: 0,
      currentText: 'Đang nén và tải ảnh lên thư mục Drive riêng...',
      cooldownSecLeft: 0,
    });

    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      if (!pair.frontFile) continue;
      setQueue((q) => ({
        ...q,
        currentText: `Đang nén & tải phiếu ${i + 1}/${pairs.length} (${pair.kpId})...`,
      }));
      try {
        const mat1Base64 = await prepareImageBase64(pair.frontFile, { keepOriginal });
        const mat2Base64 = pair.backFile
          ? await prepareImageBase64(pair.backFile, { keepOriginal })
          : '';
        const upRes = await aiUploadPhieu(
          pin,
          { kpId: pair.kpId, cheDoDuLieu: dataMode, mat1Base64, mat2Base64 },
          isDemo
        );
        if (upRes.ok && upRes.phieu) {
          uploadedIds.push(upRes.phieu.phieuId);
        } else {
          notify('error', upRes.error || `Lỗi tải phiếu #${i + 1}.`);
        }
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Lỗi xử lý ảnh.');
      }
    }

    setPairs([]);
    await onPhieusRefresh();

    if (uploadedIds.length > 0) {
      await runExtractionQueue(uploadedIds);
    } else {
      setQueue((q) => ({ ...q, running: false, currentText: '' }));
    }
  };

  return (
    <div className="space-y-5">
      {/* Form chọn KP, loại dữ liệu & vùng tải ảnh */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="ai-upload-kp" className="block text-xs font-bold text-slate-700 uppercase">
              Khu phố (51 KP)
            </label>
            <select
              id="ai-upload-kp"
              value={kpId}
              onChange={(e) => setKpId(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-[#0B2A5B]"
            >
              {SEED_KPS.map((kp) => (
                <option key={kp.kpId} value={kp.kpId}>
                  {kp.name} ({kp.kpId})
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              Diện cư trú (Thường trú / Tạm trú) sẽ do AI tự đọc từ phiếu.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase">
              Loại dữ liệu phiếu
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(['mau', 'that'] as DataMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDataMode(m)}
                  className={`min-h-[44px] rounded-xl border text-sm font-bold cursor-pointer ${
                    dataMode === m
                      ? 'border-[#0B2A5B] bg-[#0B2A5B] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {m === 'mau' ? 'Phiếu mẫu' : 'Phiếu thật'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase">
              Tối ưu ảnh trước khi tải
            </label>
            <label className="mt-2 inline-flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={keepOriginal}
                onChange={(e) => setKeepOriginal(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0B2A5B]"
              />
              <span>
                <strong>Giữ nguyên ảnh gốc</strong> (mặc định tắt: tự xoay EXIF, cạnh dài 1800px, JPEG 80% để giảm token).
              </span>
            </label>
          </div>
        </div>

        {/* Nút chọn ảnh / chụp camera */}
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <p className="text-sm font-bold text-[#0B2A5B]">
            Chọn nhiều ảnh cùng lúc để hệ thống tự ghép cặp Mặt 1 – Mặt 2
          </p>
          <p className="text-xs text-slate-500">
            Hỗ trợ tự ghép theo tên file (<code>_1/_2</code>, <code>a/b</code>) hoặc cứ 2 ảnh liên tiếp thành 1 phiếu. Có thể đổi chỗ, tách hoặc ghép lại bằng tay bên dưới.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0B2A5B] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#003A7A] cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              Chọn nhiều ảnh phiếu
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              Chụp trực tiếp bằng camera
            </button>
          </div>
        </div>
      </div>

      {/* Danh sách cặp ảnh chờ tải */}
      {pairs.length > 0 && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-extrabold text-[#0B2A5B]">
              Danh sách cặp ảnh chuẩn bị tải ({pairs.length} phiếu)
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPairs([])}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Xóa tất cả
              </button>
              <button
                type="button"
                disabled={!canRun || queue.running}
                onClick={() => void handleUploadAndRun()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {queue.running ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Tải lên &amp; chạy AI ({pairs.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pairs.map((pair, idx) => (
              <div
                key={pair.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#0B2A5B] px-2 py-0.5 text-xs font-bold text-white">
                      Phiếu #{idx + 1}
                    </span>
                    <select
                      value={pair.kpId}
                      onChange={(e) =>
                        setPairs((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, kpId: e.target.value } : p))
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                    >
                      {SEED_KPS.map((kp) => (
                        <option key={kp.kpId} value={kp.kpId}>
                          {kp.kpId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSwapPair(idx)}
                      title="Đổi chỗ Mặt 1 ↔ Mặt 2"
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-[#0B2A5B] cursor-pointer"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                    </button>
                    {pair.frontFile && pair.backFile && (
                      <button
                        type="button"
                        onClick={() => handleSplitPair(idx)}
                        title="Tách thành 2 mục lẻ"
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-[#0B2A5B] cursor-pointer"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {!pair.backFile && pairs[idx + 1] && !pairs[idx + 1].backFile && (
                      <button
                        type="button"
                        onClick={() => handleMergeWithNext(idx)}
                        title="Ghép với ảnh lẻ tiếp theo"
                        className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-[#0B2A5B] hover:bg-blue-100 cursor-pointer"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemovePair(idx)}
                      title="Xóa cặp này"
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-200 bg-white p-1.5">
                    <p className="text-[11px] font-bold text-[#0B2A5B] mb-1 truncate">
                      Mặt 1: {pair.frontFile?.name || 'Trống'}
                    </p>
                    {pair.frontPreviewUrl ? (
                      <img
                        src={pair.frontPreviewUrl}
                        alt="Mặt 1"
                        className="h-28 w-full rounded object-cover bg-slate-100"
                      />
                    ) : (
                      <div className="flex h-28 items-center justify-center rounded bg-slate-100 text-xs text-slate-400">
                        Chưa có ảnh
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-1.5">
                    <p className="text-[11px] font-bold text-slate-600 mb-1 truncate">
                      Mặt 2: {pair.backFile?.name || '(Không có)'}
                    </p>
                    {pair.backPreviewUrl ? (
                      <img
                        src={pair.backPreviewUrl}
                        alt="Mặt 2"
                        className="h-28 w-full rounded object-cover bg-slate-100"
                      />
                    ) : (
                      <div className="flex h-28 items-center justify-center rounded bg-slate-100 text-xs text-slate-400">
                        1 mặt / Chưa ghép
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hàng đợi đang chạy / Tiếp tục các phiếu đang chờ */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0B2A5B]">
              Hàng đợi trích xuất AI
            </h2>
            <p className="text-xs text-slate-500">
              Trạng thái lưu trên <code>AI_Phieu</code> nên có thể tiếp tục chạy sau khi tải lại trang.
            </p>
          </div>

          {!queue.running && pendingServerPhieus.length > 0 && (
            <button
              type="button"
              disabled={!canRun}
              onClick={() => void runExtractionQueue(pendingServerPhieus.map((p) => p.phieuId))}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B2A5B] px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#003A7A] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Chạy {pendingServerPhieus.length} phiếu đang chờ / lỗi
            </button>
          )}

          {queue.running && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  pausedRef.current = !pausedRef.current;
                  setQueue((q) => ({ ...q, paused: pausedRef.current }));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 cursor-pointer"
              >
                {queue.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {queue.paused ? 'Tiếp tục' : 'Tạm dừng'}
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelledRef.current = true;
                  pausedRef.current = false;
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                Hủy
              </button>
            </div>
          )}
        </div>

        {(queue.running || queue.total > 0) && (
          <div className="space-y-2 rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200">
            <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
              <span className="text-slate-700">{queue.currentText}</span>
              <span className="text-[#0B2A5B]">
                {queue.done + queue.failed}/{queue.total} (Thành công: {queue.done} · Lỗi: {queue.failed})
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[#0B2A5B] transition-all duration-300"
                style={{
                  width: `${queue.total > 0 ? Math.round(((queue.done + queue.failed) / queue.total) * 100) : 0}%`,
                }}
              />
            </div>
            {queue.cooldownSecLeft > 0 && (
              <p className="text-xs font-semibold text-amber-800">
                Tự tiếp tục sau {queue.cooldownSecLeft} giây (hết cooldown / giãn cách)...
              </p>
            )}
          </div>
        )}

        {!queue.running && pendingServerPhieus.length === 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              Không có phiếu nào đang chờ xử lý. Hiện có tổng cộng <strong>{phieus.length}</strong> phiếu trong hệ thống.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
