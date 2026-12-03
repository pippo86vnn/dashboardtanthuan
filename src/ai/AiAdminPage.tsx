import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { useDashboard } from '../context/DashboardContext';
import { ToastContainer, ToastMessage } from '../components/Toast';
import { aiGetConfig, aiListPhieu } from './aiApi';
import { DEFAULT_AI_CONFIG } from './constants';
import { AiConfig, AiPhieu, ApiMode, KeySlotStatus, SchoolItem } from './types';
import { AiTabKey, AiTopBar } from './components/AiTopBar';
import { UploadTab } from './components/UploadTab';
import { ReviewTab } from './components/ReviewTab';
import { BenchmarkTab } from './components/BenchmarkTab';
import { ExportTab } from './components/ExportTab';
import { ConfigTab } from './components/ConfigTab';

const SESSION_PIN_KEY = 'vhxh_tan_thuan_admin_pin';

export const AiAdminPage: React.FC = () => {
  const { isDemo, verifyPin } = useDashboard();
  const [pin, setPin] = useState<string>(() => sessionStorage.getItem(SESSION_PIN_KEY) || '');
  const [authenticated, setAuthenticated] = useState<boolean>(() =>
    Boolean(sessionStorage.getItem(SESSION_PIN_KEY))
  );
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [loadingInit, setLoadingInit] = useState(false);
  const [config, setConfig] = useState<AiConfig>(() => structuredClone(DEFAULT_AI_CONFIG));
  const [keys, setKeys] = useState<KeySlotStatus[]>([]);
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [phieus, setPhieus] = useState<AiPhieu[]>([]);

  const [activeTab, setActiveTab] = useState<AiTabKey>('review');
  const [apiMode, setApiMode] = useState<ApiMode>('free');
  const [selectedModelId, setSelectedModelId] = useState<string>(DEFAULT_AI_CONFIG.models[1].id);
  const [freePrivacyAccepted, setFreePrivacyAccepted] = useState(false);
  const [activePhieuId, setActivePhieuId] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToasts((prev) => [...prev, { id: Date.now() + Math.random(), type, text }]);
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshPhieus = useCallback(async () => {
    if (!pin) return;
    const res = await aiListPhieu(pin, isDemo);
    if (res.ok && res.phieus) {
      setPhieus(res.phieus);
    }
  }, [pin, isDemo]);

  const loadAllAiState = useCallback(async () => {
    if (!pin) return;
    setLoadingInit(true);
    const [cfgRes, phieuRes] = await Promise.all([
      aiGetConfig(pin, isDemo),
      aiListPhieu(pin, isDemo),
    ]);
    setLoadingInit(false);

    if (cfgRes.ok && cfgRes.config) {
      setConfig(cfgRes.config);
      setKeys(cfgRes.keys || []);
      setSchools(cfgRes.schools || []);
      if (cfgRes.config.models.length > 0) {
        setSelectedModelId((prev) =>
          cfgRes.config!.models.some((m) => m.id === prev)
            ? prev
            : cfgRes.config!.models[0].id
        );
      }
    } else if (cfgRes.error) {
      notify('error', cfgRes.error);
    }

    if (phieuRes.ok && phieuRes.phieus) {
      setPhieus(phieuRes.phieus);
      if (phieuRes.phieus.length === 0) {
        setActiveTab('upload');
      } else {
        setActivePhieuId((prev) => prev || phieuRes.phieus![0].phieuId);
      }
    }
  }, [pin, isDemo, notify]);

  useEffect(() => {
    if (authenticated && pin) {
      void loadAllAiState();
    }
  }, [authenticated, pin, loadAllAiState]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setVerifying(true);
    const res = await verifyPin(pinInput);
    setVerifying(false);
    if (res.ok) {
      const cleaned = pinInput.trim();
      sessionStorage.setItem(SESSION_PIN_KEY, cleaned);
      setPin(cleaned);
      setAuthenticated(true);
      setPinInput('');
      notify('success', 'Xác thực quản trị thành công.');
    } else {
      setPinError(res.error || 'Mã PIN không hợp lệ.');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_PIN_KEY);
    setPin('');
    setAuthenticated(false);
    setFreePrivacyAccepted(false);
    notify('success', 'Đã đăng xuất khỏi module Nhập liệu AI.');
  };

  const pendingReviewCount = useMemo(
    () => phieus.filter((p) => p.trangThai === 'can_kiem_tra').length,
    [phieus]
  );

  if (!authenticated) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B2A5B]/10 text-[#0B2A5B]">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-center text-xl font-extrabold text-[#0B2A5B]">
            Nhập liệu PCGD-XMC bằng AI
          </h1>
          <p className="mt-1 text-center text-xs sm:text-sm text-slate-600">
            Khu vực dành riêng cho cán bộ quản trị (bảo vệ bằng mã PIN <code>ADMIN_PIN</code>)
          </p>

          {isDemo && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <strong>Chế độ dữ liệu mẫu:</strong> Nhập mã PIN bất kỳ từ 4 ký tự trở lên để thử đầy đủ 5 tab (đã nạp sẵn phiếu mẫu 4 nhân khẩu từ <code>phieudieutra_2_mat.xls</code>).
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="ai-admin-pin-input"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
              >
                Mã PIN quản trị
              </label>
              <div className="relative mt-1.5">
                <input
                  id="ai-admin-pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Nhập mã PIN..."
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-4 pr-11 text-base font-bold tracking-widest text-slate-900 focus:border-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#0B2A5B]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {pinError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying || !pinInput.trim()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2A5B] px-4 py-3 text-sm font-bold text-white hover:bg-[#003A7A] disabled:opacity-60 cursor-pointer"
            >
              {verifying ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldCheck className="h-5 w-5" />}
              Đăng nhập quản trị AI
            </button>
          </form>
        </div>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1440px] px-3 sm:px-5 py-4 sm:py-5 space-y-4">
      <AiTopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        apiMode={apiMode}
        onApiModeChange={setApiMode}
        selectedModelId={selectedModelId}
        onSelectedModelChange={setSelectedModelId}
        config={config}
        keys={keys}
        freePrivacyAccepted={freePrivacyAccepted}
        onFreePrivacyChange={setFreePrivacyAccepted}
        pendingReviewCount={pendingReviewCount}
        isDemo={isDemo}
        onLogout={handleLogout}
      />

      {loadingInit ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-sm text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-[#0B2A5B]" />
          Đang tải cấu hình &amp; danh sách phiếu AI...
        </div>
      ) : (
        <>
          {activeTab === 'upload' && (
            <UploadTab
              pin={pin}
              isDemo={isDemo}
              apiMode={apiMode}
              selectedModelId={selectedModelId}
              config={config}
              phieus={phieus}
              freePrivacyAccepted={freePrivacyAccepted}
              onKeysUpdate={setKeys}
              onPhieusRefresh={refreshPhieus}
              onJumpToReview={(pid) => {
                setActivePhieuId(pid);
                setActiveTab('review');
              }}
              notify={notify}
            />
          )}

          {activeTab === 'review' && (
            <ReviewTab
              pin={pin}
              isDemo={isDemo}
              apiMode={apiMode}
              selectedModelId={selectedModelId}
              config={config}
              schools={schools}
              phieus={phieus}
              activePhieuId={activePhieuId}
              freePrivacyAccepted={freePrivacyAccepted}
              onSelectPhieu={setActivePhieuId}
              onKeysUpdate={setKeys}
              onPhieusRefresh={refreshPhieus}
              notify={notify}
            />
          )}

          {activeTab === 'benchmark' && (
            <BenchmarkTab
              pin={pin}
              isDemo={isDemo}
              apiMode={apiMode}
              config={config}
              schools={schools}
              phieus={phieus}
              freePrivacyAccepted={freePrivacyAccepted}
              onKeysUpdate={setKeys}
              notify={notify}
            />
          )}

          {activeTab === 'export' && (
            <ExportTab
              pin={pin}
              isDemo={isDemo}
              config={config}
              notify={notify}
            />
          )}

          {activeTab === 'config' && (
            <ConfigTab
              pin={pin}
              isDemo={isDemo}
              config={config}
              keys={keys}
              schools={schools}
              onConfigSaved={(cfg, updatedKeys) => {
                setConfig(cfg);
                if (updatedKeys) setKeys(updatedKeys);
              }}
              onKeysUpdate={setKeys}
              onSchoolsUpdated={setSchools}
              notify={notify}
            />
          )}
        </>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </main>
  );
};
