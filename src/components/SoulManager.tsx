import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  Ghost,
  RotateCcw,
  Save,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  buildSoulPrompt,
  DEFAULT_SOUL_DATA,
  MAX_SOUL_BYTES,
  parseSoulMarkdown,
  serializeSoulMarkdown,
  SOUL_PRESETS,
  SoulData,
  SoulPresetId,
  SoulTraits,
} from '../services/soul/buildSoulPrompt';
import { countTokens } from '../lib/token-utils';
import CompanionsTab from './soul/CompanionsTab';

interface SoulManagerProps {
  isOpen: boolean;
  onClose: () => void;
  isVoiceConnected?: boolean;
}

type SoulTab = 'identity' | 'personality' | 'boundaries' | 'advanced' | 'companions';

const TRAIT_META: Array<{ key: keyof SoulTraits; label: string; low: string; high: string }> = [
  { key: 'formality', label: 'Formality', low: 'Casual', high: 'Formal' },
  { key: 'verbosity', label: 'Verbosity', low: 'Brief (1-2 sentences)', high: 'Detailed' },
  { key: 'humor', label: 'Humor', low: 'Serious', high: 'Playful wit' },
  { key: 'proactivity', label: 'Proactivity', low: 'Only when asked', high: 'Proactive' },
];

const SoulManager: React.FC<SoulManagerProps> = ({ isOpen, onClose, isVoiceConnected = false }) => {
  const [activeTab, setActiveTab] = useState<SoulTab>('identity');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedRaw, setSavedRaw] = useState('');
  const [draftRaw, setDraftRaw] = useState('');
  const [soulData, setSoulData] = useState<SoulData>(DEFAULT_SOUL_DATA);
  const [statusBanner, setStatusBanner] = useState<{ type: 'error' | 'warning' | 'success'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewMode, setPreviewMode] = useState<'voice' | 'text'>('voice');

  const modalRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const electronAPI = (window as any).electronAPI;

  const loadSoul = useCallback(async () => {
    setIsLoading(true);
    setStatusBanner(null);
    setConfirmReset(false);
    try {
      const res = await electronAPI.invoke('read-soul');
      const raw = typeof res?.raw === 'string' ? res.raw : serializeSoulMarkdown(DEFAULT_SOUL_DATA);
      const parsed = parseSoulMarkdown(raw) || DEFAULT_SOUL_DATA;
      setSavedRaw(raw);
      setDraftRaw(raw);
      setSoulData(parsed);
      if (res?.warning) {
        setStatusBanner({ type: 'warning', text: res.warning });
      } else if (res?.error) {
        setStatusBanner({ type: 'error', text: res.error });
      }
    } catch (err: any) {
      const fallback = serializeSoulMarkdown(DEFAULT_SOUL_DATA);
      setSavedRaw(fallback);
      setDraftRaw(fallback);
      setSoulData(DEFAULT_SOUL_DATA);
      setStatusBanner({ type: 'error', text: err?.message || 'Failed to read SOUL.md' });
    } finally {
      setIsLoading(false);
    }
  }, [electronAPI]);

  useEffect(() => {
    if (isOpen) {
      void loadSoul();
      setTimeout(() => closeBtnRef.current?.focus(), 20);
    }
  }, [isOpen, loadSoul]);

  // Keyboard accessibility: Esc closes + simple focus trap inside modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const byteCount = useMemo(() => new TextEncoder().encode(draftRaw).length, [draftRaw]);
  const isOverLimit = byteCount > MAX_SOUL_BYTES;
  const isNearLimit = !isOverLimit && byteCount >= MAX_SOUL_BYTES * 0.8;
  const isDirty = draftRaw !== savedRaw;

  const updateStructuredField = (patch: Partial<SoulData>) => {
    setSoulData((prev) => {
      const next = { ...prev, ...patch };
      setDraftRaw(serializeSoulMarkdown(next));
      return next;
    });
  };

  const handleRawEdit = (nextRaw: string) => {
    setDraftRaw(nextRaw);
    const parsed = parseSoulMarkdown(nextRaw);
    if (parsed) {
      setSoulData(parsed);
    }
  };

  const handleApplyPreset = (presetId: SoulPresetId) => {
    const preset = SOUL_PRESETS[presetId];
    updateStructuredField({
      preset: presetId,
      traits: { ...preset.traits },
    });
  };

  const handleSave = async () => {
    if (isSaving || isOverLimit) return;
    setIsSaving(true);
    setStatusBanner(null);
    try {
      const res = await electronAPI.invoke('write-soul', { raw: draftRaw });
      if (res?.success) {
        setSavedRaw(res.raw || draftRaw);
        setDraftRaw(res.raw || draftRaw);
        setStatusBanner({ type: 'success', text: 'Soul saved.' });
        window.setTimeout(() => setStatusBanner((prev) => (prev?.type === 'success' ? null : prev)), 2500);
      } else {
        setStatusBanner({ type: 'error', text: res?.error || 'Failed to save Soul.' });
      }
    } catch (err: any) {
      setStatusBanner({ type: 'error', text: err?.message || 'Failed to save Soul.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscard = () => {
    setDraftRaw(savedRaw);
    setSoulData(parseSoulMarkdown(savedRaw) || DEFAULT_SOUL_DATA);
    setConfirmReset(false);
    setStatusBanner(null);
  };

  const handleReset = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    try {
      const res = await electronAPI.invoke('reset-soul');
      if (res?.success && res.raw) {
        setSavedRaw(res.raw);
        setDraftRaw(res.raw);
        setSoulData(parseSoulMarkdown(res.raw) || DEFAULT_SOUL_DATA);
        setStatusBanner({ type: 'success', text: 'Reset to default Soul.' });
      }
    } catch (err: any) {
      setStatusBanner({ type: 'error', text: err?.message || 'Reset failed.' });
    }
  };

  const handleExport = async () => {
    const res = await electronAPI.invoke('export-soul', { raw: draftRaw });
    if (res?.success) {
      setStatusBanner({ type: 'success', text: 'Soul exported.' });
    } else if (res?.error) {
      setStatusBanner({ type: 'error', text: res.error });
    }
  };

  const handleImport = async () => {
    const res = await electronAPI.invoke('import-soul');
    if (res?.success && res.raw) {
      setSavedRaw(res.raw);
      setDraftRaw(res.raw);
      setSoulData(parseSoulMarkdown(res.raw) || DEFAULT_SOUL_DATA);
      setStatusBanner({ type: 'success', text: 'Soul imported and saved.' });
    } else if (res?.error) {
      setStatusBanner({ type: 'error', text: res.error });
    }
  };

  const compiledPreview = useMemo(
    () => buildSoulPrompt(draftRaw, previewMode) || '(Soul is disabled or invalid — no prompt block injected)',
    [draftRaw, previewMode]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 pb-20"
      role="dialog"
      aria-modal="true"
      aria-labelledby="soul-modal-title"
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div
        ref={modalRef}
        className="relative w-full max-w-3xl h-[82vh] bg-[#0a0a0a] rounded-2xl border border-white/8 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-white/8 shrink-0 gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300">
              <Ghost size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 id="soul-modal-title" className="text-[17px] font-semibold text-white tracking-tight">
                  Soul
                </h2>
                <button
                  type="button"
                  role="switch"
                  aria-checked={soulData.enabled}
                  aria-label="Enable Soul"
                  onClick={() => updateStructuredField({ enabled: !soulData.enabled })}
                  className={`relative w-9 h-5 rounded-full transition-colors border focus:outline-none focus:ring-2 focus:ring-white/30 ${
                    soulData.enabled ? 'bg-emerald-500/80 border-emerald-400/60' : 'bg-white/10 border-white/15'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                      soulData.enabled ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
                {isDirty && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Unsaved changes
                  </span>
                )}
                {isVoiceConnected && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                    Applies from the next voice session
                  </span>
                )}
              </div>
              <p className="text-[12px] text-white/45 mt-0.5">Shape who your AI is</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[10px] font-mono px-2 py-1 rounded-md border ${
                isOverLimit
                  ? 'bg-red-500/15 text-red-300 border-red-500/30'
                  : isNearLimit
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-white/[0.03] text-white/50 border-white/10'
              }`}
            >
              {byteCount} / {MAX_SOUL_BYTES} B · ~{countTokens(draftRaw)} tok
            </span>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close Soul panel"
              className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-white/30"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Toolbar & Tabs */}
        <div className="flex items-center justify-between px-6 py-2.5 border-b border-white/5 bg-white/[0.01] shrink-0 gap-3 flex-wrap">
          <div className="flex items-center gap-1">
            {([
              { id: 'identity', label: 'Identity' },
              { id: 'personality', label: 'Personality' },
              { id: 'boundaries', label: 'Values & Boundaries' },
              { id: 'advanced', label: 'Advanced' },
              { id: 'companions', label: 'Companions' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-white/25 ${
                  activeTab === tab.id
                    ? 'bg-white/10 text-white'
                    : 'text-white/50 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                showPreview ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200' : 'border-white/10 text-white/70 hover:bg-white/5'
              }`}
            >
              <Eye size={12} />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => void handleImport()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-white/70 hover:bg-white/5"
            >
              <Upload size={12} />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-white/70 hover:bg-white/5"
            >
              <Download size={12} />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => void handleReset()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                confirmReset
                  ? 'border-red-500/40 bg-red-500/15 text-red-200'
                  : 'border-white/10 text-white/70 hover:bg-white/5'
              }`}
            >
              <RotateCcw size={12} />
              <span>{confirmReset ? 'Confirm Reset?' : 'Reset'}</span>
            </button>
          </div>
        </div>

        {/* Status / Security Warning */}
        <div className="px-6 pt-3 space-y-2 shrink-0">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.02] border border-white/5 text-[10px] text-white/45">
            <ShieldAlert size={12} className="shrink-0 text-white/40" />
            <span>Do not store passwords, secrets, or API keys in Soul. Preferences never override safety or confirmation rules.</span>
          </div>
          {statusBanner && (
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[11px] ${
                statusBanner.type === 'error'
                  ? 'bg-red-500/10 border-red-500/30 text-red-200'
                  : statusBanner.type === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              }`}
            >
              {statusBanner.type === 'success' ? <Check size={13} /> : <AlertTriangle size={13} />}
              <span>{statusBanner.text}</span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5 custom-scrollbar">
          {isLoading ? (
            <div className="py-16 text-center text-xs text-white/40">Loading Soul configuration...</div>
          ) : showPreview ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/80">Compiled Prompt Preview</span>
                <div className="flex items-center gap-1">
                  {(['voice', 'text'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPreviewMode(m)}
                      className={`px-2.5 py-1 rounded-md text-[11px] uppercase font-mono ${
                        previewMode === m ? 'bg-white/15 text-white' : 'text-white/50 hover:bg-white/5'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <pre className="p-4 rounded-xl bg-black/60 border border-white/10 text-[11px] font-mono text-white/80 whitespace-pre-wrap leading-relaxed">
                {compiledPreview}
              </pre>
            </div>
          ) : (
            <>
              {activeTab === 'identity' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1.5 block">
                      <span className="text-[11px] font-medium text-white/70">Assistant Name</span>
                      <input
                        type="text"
                        value={soulData.name}
                        onChange={(e) => updateStructuredField({ name: e.target.value })}
                        className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-[11px] font-medium text-white/70">Preferred Languages</span>
                      <input
                        type="text"
                        value={soulData.languages}
                        placeholder="e.g., English, Urdu"
                        onChange={(e) => updateStructuredField({ languages: e.target.value })}
                        className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                      />
                    </label>
                  </div>
                  <label className="space-y-1.5 block">
                    <span className="text-[11px] font-medium text-white/70">Identity & Role</span>
                    <textarea
                      rows={4}
                      value={soulData.identity}
                      onChange={(e) => updateStructuredField({ identity: e.target.value })}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-[11px] font-medium text-white/70">Custom Instructions</span>
                    <textarea
                      rows={4}
                      value={soulData.customInstructions}
                      placeholder="Optional extra style preferences..."
                      onChange={(e) => updateStructuredField({ customInstructions: e.target.value })}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    />
                  </label>
                </div>
              )}

              {activeTab === 'personality' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <span className="text-[11px] font-medium text-white/70">Presets</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {(Object.keys(SOUL_PRESETS) as SoulPresetId[]).map((pid) => {
                        const preset = SOUL_PRESETS[pid];
                        const active = soulData.preset === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => handleApplyPreset(pid)}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'border-white/35 bg-white/10 text-white'
                                : 'border-white/8 bg-white/[0.01] text-white/65 hover:border-white/20'
                            }`}
                          >
                            <div className="text-xs font-medium">{preset.label}</div>
                            <div className="text-[10px] text-white/40 mt-0.5">{preset.description}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {TRAIT_META.map((t) => (
                      <label key={t.key} className="p-3 rounded-xl border border-white/8 bg-white/[0.01] space-y-2 block">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/85 font-medium">{t.label}</span>
                          <span className="font-mono text-white/60">{soulData.traits[t.key]}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={soulData.traits[t.key]}
                          onChange={(e) =>
                            updateStructuredField({
                              traits: { ...soulData.traits, [t.key]: Number(e.target.value) },
                            })
                          }
                          className="w-full accent-white"
                        />
                        <div className="flex justify-between text-[10px] text-white/35">
                          <span>{t.low}</span>
                          <span>{t.high}</span>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1.5 block">
                      <span className="text-[11px] font-medium text-white/70">Personality Notes</span>
                      <textarea
                        rows={4}
                        value={soulData.personality}
                        onChange={(e) => updateStructuredField({ personality: e.target.value })}
                        className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-[11px] font-medium text-white/70">Communication Style</span>
                      <textarea
                        rows={4}
                        value={soulData.communicationStyle}
                        onChange={(e) => updateStructuredField({ communicationStyle: e.target.value })}
                        className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                      />
                    </label>
                  </div>
                </div>
              )}

              {activeTab === 'boundaries' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1.5 block">
                    <span className="text-[11px] font-medium text-emerald-300/90">Values (Always)</span>
                    <textarea
                      rows={9}
                      value={soulData.values}
                      onChange={(e) => updateStructuredField({ values: e.target.value })}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-[11px] font-medium text-amber-300/90">Boundaries (Never)</span>
                    <textarea
                      rows={9}
                      value={soulData.boundaries}
                      onChange={(e) => updateStructuredField({ boundaries: e.target.value })}
                      className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    />
                  </label>
                </div>
              )}

              {activeTab === 'advanced' && (
                <label className="space-y-1.5 block">
                  <span className="text-[11px] font-medium text-white/70">Raw SOUL.md</span>
                  <textarea
                    rows={16}
                    value={draftRaw}
                    onChange={(e) => handleRawEdit(e.target.value)}
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-3.5 py-3 text-[11px] font-mono text-white/90 focus:outline-none focus:border-white/30 leading-relaxed"
                  />
                </label>
              )}

              {activeTab === 'companions' && (
                <CompanionsTab isVoiceConnected={isVoiceConnected} />
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {activeTab !== 'companions' && (
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/8 bg-white/[0.01] shrink-0">
          <p className="text-[10px] text-white/35">
            {isOverLimit ? 'Exceeds 8 KB limit — trim content before saving.' : 'Stored locally in .cortexa/SOUL.md'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscard}
              disabled={!isDirty || isSaving}
              className="px-4 py-1.5 rounded-lg border border-white/10 text-xs text-white/70 hover:bg-white/5 disabled:opacity-40 transition-colors"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!isDirty || isSaving || isOverLimit}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-white/90 disabled:opacity-40 transition-colors"
            >
              <Save size={13} />
              <span>{isSaving ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};

export default SoulManager;
