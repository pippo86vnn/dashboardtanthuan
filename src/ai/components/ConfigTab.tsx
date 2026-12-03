import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SearchCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { aiCheckKeys, aiImportSchools, aiListModels, aiResetKeyCooldown, aiSaveConfig } from '../aiApi';
import { ALL_NORMALIZED_FIELD_KEYS } from '../constants';
import {
  AiConfig,
  AiModelConfig,
  KeySlot,
  KeySlotStatus,
  ModelCheckResult,
  SchoolItem,
  ThinkingParamType,
} from '../types';

interface ConfigTabProps {
  pin: string;
  isDemo: boolean;
  config: AiConfig;
  keys: KeySlotStatus[];
  schools: SchoolItem[];
  onConfigSaved: (cfg: AiConfig, keys?: KeySlotStatus[]) => void;
  onKeysUpdate: (keys: KeySlotStatus[]) => void;
  onSchoolsUpdated: (schools: SchoolItem[]) => void;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const ConfigTab: React.FC<ConfigTabProps> = ({
  pin,
  isDemo,
  config,
  keys,
  schools,
  onConfigSaved,
  onKeysUpdate,
  onSchoolsUpdated,
  notify,
}) => {
  const [draft, setDraft] = useState<AiConfig>(() => structuredClone(config));
  const [saving, setSaving] = useState(false);
  const [checkingKeys, setCheckingKeys] = useState(false);
  const [checkingModels, setCheckingModels] = useState(false);
  const [modelChecks, setModelChecks] = useState<ModelCheckResult[]>([]);
  const [promptNote, setPromptNote] = useState('');
  const [schoolCsvText, setSchoolCsvText] = useState('');
  const [importingSchools, setImportingSchools] = useState(false);
  const [showColumnTable, setShowColumnTable] = useState(true);

  const handleSave = async () => {
    setSaving(true);
    let nextDraft = structuredClone(draft);
    // Nếu prompt thay đổi so với bản mới nhất, lưu thêm 1 phiên bản mới
    const latestVer = nextDraft.promptVersions[0];
    if (!latestVer || latestVer.text !== nextDraft.systemPrompt) {
      const nextNum = (latestVer?.version || 0) + 1;
      nextDraft.promptVersions = [
        {
          version: nextNum,
          updatedAt: new Date().toISOString(),
          note: promptNote.trim() || `Cập nhật phiên bản ${nextNum}`,
          text: nextDraft.systemPrompt,
        },
        ...nextDraft.promptVersions,
      ].slice(0, 15);
      setPromptNote('');
    }

    const res = await aiSaveConfig(pin, nextDraft, isDemo);
    setSaving(false);
    if (res.ok && res.config) {
      setDraft(structuredClone(res.config));
      onConfigSaved(res.config, res.keys);
      notify('success', res.message || 'Đã lưu cấu hình AI.');
    } else {
      notify('error', res.error || 'Không thể lưu cấu hình AI.');
    }
  };

  const handleCheckKeys = async () => {
    setCheckingKeys(true);
    const res = await aiCheckKeys(pin, isDemo);
    setCheckingKeys(false);
    if (res.ok && res.keys) {
      onKeysUpdate(res.keys);
      notify('success', 'Đã kiểm tra kết nối toàn bộ API Key.');
    } else {
      notify('error', res.error || 'Lỗi khi kiểm tra key.');
    }
  };

  const handleResetCooldown = async (slot: KeySlot | 'all') => {
    const res = await aiResetKeyCooldown(pin, slot, isDemo);
    if (res.ok && res.keys) {
      onKeysUpdate(res.keys);
      notify('success', res.message || 'Đã mở lại key.');
    } else {
      notify('error', res.error || 'Không thể mở lại key.');
    }
  };

  const handleCheckModels = async () => {
    setCheckingModels(true);
    const res = await aiListModels(pin, isDemo);
    setCheckingModels(false);
    if (res.ok && res.checks) {
      setModelChecks(res.checks);
      notify('success', 'Đã đối chiếu danh sách model với Gemini API.');
    } else {
      notify('error', res.error || 'Lỗi khi kiểm tra model.');
    }
  };

  const updateModel = (idx: number, patch: Partial<AiModelConfig>) => {
    setDraft((prev) => ({
      ...prev,
      models: prev.models.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    }));
  };

  const handleImportSchools = async () => {
    const lines = schoolCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      notify('error', 'Vui lòng dán nội dung CSV danh mục trường.');
      return;
    }

    const parsed: SchoolItem[] = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(/[,\t;]/).map((c) => c.replace(/^"|"$/g, '').trim());
      if (i === 0 && cols[0].toLowerCase().includes('ma_truong')) continue;
      if (!cols[0] && !cols[1]) continue;
      parsed.push({
        maTruong: cols[0] || '',
        tenTruong: cols[1] || '',
        capHoc: cols[2] || '',
        quanHuyen: cols[3] || '',
      });
    }

    setImportingSchools(true);
    const res = await aiImportSchools(pin, parsed, isDemo);
    setImportingSchools(false);
    if (res.ok) {
      onSchoolsUpdated(parsed);
      setSchoolCsvText('');
      notify('success', res.message || `Đã nhập ${parsed.length} trường.`);
    } else {
      notify('error', res.error || 'Lỗi nhập danh mục trường.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Nút lưu tổng nổi bật ở đầu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-base font-extrabold text-[#0B2A5B]">Cấu hình hệ thống AI &amp; Ánh xạ 51 cột</h2>
          <p className="text-xs text-slate-500">
            Mọi khóa API lưu riêng trong Script Properties của Apps Script — không lưu vào Sheet hay mã nguồn.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0B2A5B] px-5 py-2 text-sm font-bold text-white hover:bg-[#003A7A] disabled:opacity-50 cursor-pointer"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Lưu toàn bộ cấu hình
        </button>
      </div>

      {/* 1. TRẠNG THÁI 3+1 API KEY */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0B2A5B] flex items-center gap-1.5">
            <KeyRound className="h-4 w-4" />
            1. Trạng thái 3 key miễn phí + 1 key trả phí (Script Properties)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleResetCooldown('all')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Mở lại tất cả
            </button>
            <button
              type="button"
              disabled={checkingKeys}
              onClick={() => void handleCheckKeys()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2A5B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#003A7A] disabled:opacity-50 cursor-pointer"
            >
              {checkingKeys ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Kiểm tra key
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {keys.map((k) => {
            const isCooled = Boolean(k.cooldownUntil && Date.parse(k.cooldownUntil) > Date.now());
            return (
              <div
                key={k.slot}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-extrabold text-[#0B2A5B]">{k.propertyName}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      k.configured
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {k.configured ? `••••${k.last4}` : 'Chưa cấu hình'}
                  </span>
                </div>
                <p className="text-slate-600 tabular-nums">
                  Hôm nay: <strong>{k.usedToday}</strong>
                  {k.mode === 'free' ? ` / ${k.dailySoftLimit} (ngưỡng mềm)` : ' lượt'}
                </p>
                {k.checkMessage && (
                  <p className={k.checkOk ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                    {k.checkMessage}
                  </p>
                )}
                {(isCooled || k.cooldownReason) && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-bold text-orange-700">
                      {k.cooldownReason === 'daily'
                        ? 'Hết hạn mức ngày'
                        : k.cooldownReason === 'auth_error'
                          ? 'Lỗi xác thực'
                          : 'Đang cooldown'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleResetCooldown(k.slot)}
                      className="rounded-lg bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-900 hover:bg-orange-200 cursor-pointer"
                    >
                      Mở lại
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. MODEL, THINKING CONFIG & BẢNG GIÁ */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B2A5B]">
              2. Danh sách Model, tham số suy luận (Thinking) &amp; Bảng giá (USD / 1M token)
            </h3>
            <p className="text-xs text-slate-500">
              Gemini 2.5 dùng <code>thinkingBudget</code> (0, -1, 1024...); Gemini 3.x dùng <code>thinkingLevel</code> (minimal/low/medium/high). Để trống = mặc định của model. Ô giá trống sẽ hiển thị &quot;—&quot;.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  models: [
                    ...prev.models,
                    {
                      id: '',
                      label: 'Model mới',
                      inputPricePer1M: null,
                      outputPricePer1M: null,
                      thinkingParam: 'thinkingLevel',
                      thinkingValue: '',
                    },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm model
            </button>
            <button
              type="button"
              disabled={checkingModels}
              onClick={() => void handleCheckModels()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {checkingModels ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <SearchCheck className="h-3.5 w-3.5" />}
              Kiểm tra model
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[11px] font-bold text-slate-600 uppercase">
                <th className="py-2 pr-2">Nhãn hiển thị</th>
                <th className="py-2 px-2">Model ID</th>
                <th className="py-2 px-2">Loại Thinking</th>
                <th className="py-2 px-2">Giá trị Thinking</th>
                <th className="py-2 px-2">Giá vào ($/1M)</th>
                <th className="py-2 px-2">Giá ra ($/1M)</th>
                <th className="py-2 px-2">Trạng thái kiểm tra</th>
                <th className="py-2 pl-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {draft.models.map((m, idx) => {
                const check = modelChecks.find((c) => c.modelId === m.id);
                return (
                  <tr key={idx} className="align-top">
                    <td className="py-2 pr-2">
                      <input
                        type="text"
                        value={m.label}
                        onChange={(e) => updateModel(idx, { label: e.target.value })}
                        className="w-40 rounded-lg border border-slate-300 px-2 py-1.5 font-semibold"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={m.id}
                        onChange={(e) => updateModel(idx, { id: e.target.value.trim(), needsVerification: false })}
                        className="w-48 rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-[11px]"
                      />
                      {m.needsVerification && (
                        <p className="mt-0.5 text-[10px] font-bold text-amber-700">
                          [XÁC MINH] ID chưa kiểm chứng
                        </p>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      <select
                        value={m.thinkingParam}
                        onChange={(e) =>
                          updateModel(idx, {
                            thinkingParam: e.target.value as ThinkingParamType,
                            thinkingValue: '',
                          })
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1.5"
                      >
                        <option value="none">Không hỗ trợ</option>
                        <option value="thinkingBudget">thinkingBudget (2.5)</option>
                        <option value="thinkingLevel">thinkingLevel (3.x)</option>
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      {m.thinkingParam === 'thinkingLevel' ? (
                        <select
                          value={m.thinkingValue}
                          onChange={(e) => updateModel(idx, { thinkingValue: e.target.value })}
                          className="w-32 rounded-lg border border-slate-300 px-2 py-1.5"
                        >
                          <option value="">Mặc định model</option>
                          <option value="minimal">minimal</option>
                          <option value="low">low</option>
                          <option value="medium">medium</option>
                          <option value="high">high</option>
                        </select>
                      ) : m.thinkingParam === 'thinkingBudget' ? (
                        <input
                          type="text"
                          placeholder="Mặc định (0/-1/1024)"
                          value={m.thinkingValue}
                          onChange={(e) => updateModel(idx, { thinkingValue: e.target.value.trim() })}
                          className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 tabular-nums"
                        />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="—"
                        value={m.inputPricePer1M ?? ''}
                        onChange={(e) =>
                          updateModel(idx, {
                            inputPricePer1M: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="—"
                        value={m.outputPricePer1M ?? ''}
                        onChange={(e) =>
                          updateModel(idx, {
                            outputPricePer1M: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-2 max-w-xs">
                      {!check ? (
                        <span className="text-slate-400">Chưa kiểm tra</span>
                      ) : check.exists ? (
                        <div className="text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Tồn tại (Free: {check.availableInFree ? 'Có' : 'Không'} · Paid: {check.availableInPaid ? 'Có' : 'Không'})
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <p className="font-bold text-red-700">Không tìm thấy ID này</p>
                          {check.suggestions.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {check.suggestions.map((sug) => (
                                <button
                                  key={sug}
                                  type="button"
                                  onClick={() => updateModel(idx, { id: sug, needsVerification: false })}
                                  className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#0B2A5B] hover:bg-blue-100 cursor-pointer"
                                >
                                  Dùng: {sug}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pl-2">
                      <button
                        type="button"
                        disabled={draft.models.length <= 1}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            models: prev.models.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Tỷ giá, Batch, Năm điều tra, Giãn cách & Các cờ hệ thống */}
        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <div>
            <label className="block font-bold text-slate-600">Năm điều tra</label>
            <input
              type="number"
              value={draft.namDieuTra}
              onChange={(e) => setDraft({ ...draft, namDieuTra: Number(e.target.value) || 2026 })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600">Tỷ giá USD→VND</label>
            <input
              type="number"
              value={draft.usdToVnd}
              onChange={(e) => setDraft({ ...draft, usdToVnd: Number(e.target.value) || 25500 })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600">Giảm giá Batch (%)</label>
            <input
              type="number"
              min={0}
              max={90}
              value={draft.batchDiscountPct}
              onChange={(e) => setDraft({ ...draft, batchDiscountPct: Number(e.target.value) || 0 })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600">Giãn cách Free (giây)</label>
            <input
              type="number"
              min={0}
              value={draft.freeMinIntervalSec}
              onChange={(e) => setDraft({ ...draft, freeMinIntervalSec: Number(e.target.value) || 0 })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600">Ngưỡng mềm/ngày (Free)</label>
            <input
              type="number"
              min={1}
              value={draft.freeDailySoftLimit}
              onChange={(e) => setDraft({ ...draft, freeDailySoftLimit: Number(e.target.value) || 200 })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600">Song song Trả phí</label>
            <input
              type="number"
              min={1}
              max={5}
              value={draft.paidConcurrency}
              onChange={(e) => setDraft({ ...draft, paidConcurrency: Number(e.target.value) || 2 })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoFallbackToPaid}
              onChange={(e) => setDraft({ ...draft, autoFallbackToPaid: e.target.checked })}
              className="h-4 w-4 rounded text-[#0B2A5B]"
            />
            Tự chuyển sang trả phí khi free hết hạn mức (mặc định TẮT)
          </label>

          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.pushToDashboard}
              onChange={(e) => setDraft({ ...draft, pushToDashboard: e.target.checked })}
              className="h-4 w-4 rounded text-[#0B2A5B]"
            />
            Bật nút &quot;Cập nhật số phiếu đã nhập liệu vào dashboard&quot; (<code>push_to_dashboard</code>)
          </label>
        </div>
      </section>

      {/* 3. DANH MỤC TRƯỜNG (AI_Truong) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B2A5B]">
              3. Danh mục trường (<code>AI_Truong</code>) – Đang có {schools.length} trường
            </h3>
            <p className="text-xs text-slate-500">
              Dán CSV 4 cột: <code>ma_truong,ten_truong,cap_hoc,quan_huyen</code> (phân tách bằng dấu phẩy, chấm phẩy hoặc tab).
            </p>
          </div>
        </div>

        <textarea
          rows={4}
          value={schoolCsvText}
          onChange={(e) => setSchoolCsvText(e.target.value)}
          placeholder={'ma_truong,ten_truong,cap_hoc,quan_huyen\n79778001,Trường Tiểu học Đặng Thùy Trâm,TH,Quận 7'}
          className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs focus:border-[#0B2A5B] focus:outline-none"
        />

        <button
          type="button"
          disabled={importingSchools || !schoolCsvText.trim()}
          onClick={() => void handleImportSchools()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2A5B] px-4 py-2 text-xs font-bold text-white hover:bg-[#003A7A] disabled:opacity-50 cursor-pointer"
        >
          {importingSchools ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          Nhập danh mục trường vào AI_Truong
        </button>
      </section>

      {/* 4. LỜI NHẮC HỆ THỐNG (SYSTEM PROMPT) CÓ PHIÊN BẢN */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <h3 className="text-sm font-extrabold text-[#0B2A5B]">
          4. Lời nhắc hệ thống (System Prompt) – Có lưu phiên bản
        </h3>
        <textarea
          rows={7}
          value={draft.systemPrompt}
          onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
          className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed focus:border-[#0B2A5B] focus:outline-none"
        />
        <input
          type="text"
          value={promptNote}
          onChange={(e) => setPromptNote(e.target.value)}
          placeholder="Ghi chú thay đổi cho phiên bản prompt mới (tùy chọn)..."
          className="w-full sm:max-w-md rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
        />

        {draft.promptVersions.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-bold text-slate-600 flex items-center gap-1">
              <History className="h-3.5 w-3.5" />
              Lịch sử phiên bản prompt:
            </p>
            <div className="space-y-1">
              {draft.promptVersions.map((pv) => (
                <div
                  key={pv.version}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs ring-1 ring-slate-200/80"
                >
                  <span>
                    <strong>v{pv.version}</strong> – {pv.note}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft({ ...draft, systemPrompt: pv.text });
                      notify('success', `Đã nạp lại nội dung prompt v${pv.version}. Bấm "Lưu toàn bộ cấu hình" để áp dụng.`);
                    }}
                    className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#0B2A5B] hover:bg-blue-100 cursor-pointer"
                  >
                    Khôi phục
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 5. BẢNG ÁNH XẠ 51 CỘT MAUNHAPLIEU + CẢNH BÁO [XÁC MINH] CỘT 32–34 */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0B2A5B]">
            5. Bảng ánh xạ 51 cột mẫu nhập liệu (<code>MauNhapLieu</code>)
          </h3>
          <button
            type="button"
            onClick={() => setShowColumnTable((s) => !s)}
            className="text-xs font-bold text-[#003A7A] underline cursor-pointer"
          >
            {showColumnTable ? 'Thu gọn bảng' : 'Mở bảng 51 cột'}
          </button>
        </div>

        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-xs text-amber-950 flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong>[XÁC MINH] Cột 32–34 (Xóa mù chữ):</strong> Sheet <code>HuongDan</code> gọi cột 32–34 là <em>Tái mù chữ / Học xóa mù chữ / Công nhận biết chữ</em> (giá trị <code>x</code>), còn tiêu đề sheet <code>MauNhapLieu</code> ghi <em>Đang học lớp / Hoàn thành lớp / Tái mù chữ mức</em>. Hệ thống đang tạm ánh xạ: <code>hoc_xmc → cột 32</code>, <code>cn_bc → cột 33</code>, <code>tai_mu → cột 34</code>. Admin hãy kiểm tra khi nhập thử vào phần mềm PCGD và đổi ánh xạ ngay dưới đây nếu cần.
          </div>
        </div>

        {showColumnTable && (
          <div className="max-h-96 overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-100 text-[11px] font-bold text-slate-700">
                <tr>
                  <th className="px-3 py-2 w-16">Vị trí</th>
                  <th className="px-3 py-2">Tiêu đề MauNhapLieu (Dòng 2 / 3)</th>
                  <th className="px-3 py-2">Trường dữ liệu ánh xạ</th>
                  <th className="px-3 py-2">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draft.columnMapping.map((col, idx) => (
                  <tr
                    key={col.colIndex}
                    className={col.needsVerification ? 'bg-amber-50/70' : ''}
                  >
                    <td className="px-3 py-1.5 font-bold tabular-nums text-slate-600">
                      Cột {col.colIndex}
                    </td>
                    <td className="px-3 py-1.5 font-medium text-slate-800">
                      {col.headerRow2.replace(/\n/g, ' ')}
                      {col.headerRow3 ? ` / ${col.headerRow3}` : ''}
                    </td>
                    <td className="px-3 py-1.5">
                      <select
                        value={col.fieldKey}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            columnMapping: prev.columnMapping.map((c, i) =>
                              i === idx ? { ...c, fieldKey: e.target.value } : c
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-[#0B2A5B]"
                      >
                        {ALL_NORMALIZED_FIELD_KEYS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label} ({f.key})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-1.5 text-[11px] text-amber-800">
                      {col.warningNote || ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
