import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  Heart,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserX,
  Volume2,
} from 'lucide-react';
import {
  ARCHETYPE_LABELS,
  buildCompanionPrompt,
  CompanionArchetype,
  CompanionData,
  CompanionRole,
  CompanionTraits,
  createEmptyCompanion,
  MAX_COMPANION_BYTES,
  parsePersonaMarkdown,
  serializePersonaMarkdown,
  utf8ByteLength,
} from '../../services/soul/buildCompanionPrompt';
import { GEMINI_PREBUILT_VOICES, geminiVoiceProvider } from '../../services/voice/voiceProvider';
import { countTokens } from '../../lib/token-utils';
import type { CompanionSettingsState } from '../../services/soul/loadActiveCompanion';

interface CompanionsTabProps {
  isVoiceConnected?: boolean;
}

const TRAIT_META: Array<{ key: keyof CompanionTraits; label: string }> = [
  { key: 'affection', label: 'Affection' },
  { key: 'clinginess', label: 'Clinginess' },
  { key: 'jealousy', label: 'Playful Jealousy' },
  { key: 'teasing', label: 'Teasing' },
  { key: 'expressiveness', label: 'Expressiveness' },
  { key: 'analyticalDepth', label: 'Analytical Depth' },
];

const ROLES: CompanionRole[] = ['girlfriend', 'wife', 'boyfriend', 'husband', 'custom'];

const DEFAULT_SETTINGS: CompanionSettingsState = {
  activePersonaId: null,
  adultConfirmed: false,
  disclaimerShown: false,
  affectiveDialog: false,
  proactiveAudio: true,
};

const CompanionsTab: React.FC<CompanionsTabProps> = ({ isVoiceConnected = false }) => {
  const [personas, setPersonas] = useState<CompanionData[]>([]);
  const [settings, setSettings] = useState<CompanionSettingsState>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isPreviewingVoice, setIsPreviewingVoice] = useState(false);
  const [status, setStatus] = useState<{ type: 'error' | 'warning' | 'success'; text: string } | null>(null);

  const [editing, setEditing] = useState<CompanionData | null>(null);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [previewVariant, setPreviewVariant] = useState<'voice' | 'text'>('voice');
  const [pendingAdultPersonaId, setPendingAdultPersonaId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const electronAPI = (window as any).electronAPI;

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [listRes, settingsRes] = await Promise.all([
        electronAPI.invoke('companion-list'),
        electronAPI.invoke('companion-get-settings'),
      ]);
      const parsedList: CompanionData[] = [];
      for (const item of listRes?.personas || []) {
        const p = parsePersonaMarkdown(item.raw);
        if (p) parsedList.push(p);
      }
      setPersonas(parsedList);
      if (settingsRes?.settings) {
        setSettings({ ...DEFAULT_SETTINGS, ...settingsRes.settings });
      }
      if (Array.isArray(listRes?.warnings) && listRes.warnings.length > 0) {
        setStatus({ type: 'warning', text: listRes.warnings.join(' ') });
      }
    } catch (err: any) {
      setStatus({ type: 'error', text: err?.message || 'Failed to load companion personas.' });
    } finally {
      setIsLoading(false);
    }
  }, [electronAPI]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activePersona = useMemo(
    () => personas.find((p) => p.id === settings.activePersonaId) || null,
    [personas, settings.activePersonaId]
  );

  const draftRaw = useMemo(() => (editing ? serializePersonaMarkdown(editing) : ''), [editing]);
  const draftBytes = useMemo(() => utf8ByteLength(draftRaw), [draftRaw]);
  const isOverLimit = draftBytes > MAX_COMPANION_BYTES;

  const compiledPreview = useMemo(() => {
    if (!editing) return '';
    return buildCompanionPrompt(editing, previewVariant);
  }, [editing, previewVariant]);

  const dismissDisclaimer = async () => {
    const res = await electronAPI.invoke('companion-save-settings', { disclaimerShown: true });
    if (res?.settings) setSettings(res.settings);
  };

  const handleActivate = async (personaId: string) => {
    setStatus(null);
    const res = await electronAPI.invoke('companion-set-active', personaId);
    if (res?.needsAdultConfirmation) {
      setPendingAdultPersonaId(personaId);
      return;
    }
    if (res?.success && res.settings) {
      setSettings(res.settings);
      window.dispatchEvent(new CustomEvent('cortexa-companion-updated'));
      setStatus({ type: 'success', text: 'Companion activated.' });
    } else {
      setStatus({ type: 'error', text: res?.error || 'Could not activate companion.' });
    }
  };

  const handleConfirmAdultAndActivate = async () => {
    if (!pendingAdultPersonaId) return;
    const saved = await electronAPI.invoke('companion-save-settings', {
      adultConfirmed: true,
      disclaimerShown: true,
    });
    if (saved?.settings) setSettings(saved.settings);
    const targetId = pendingAdultPersonaId;
    setPendingAdultPersonaId(null);
    await handleActivate(targetId);
  };

  const handleNormalMode = async () => {
    setStatus(null);
    const res = await electronAPI.invoke('companion-set-active', null);
    if (res?.success && res.settings) {
      setSettings(res.settings);
      window.dispatchEvent(new CustomEvent('cortexa-companion-updated'));
      setStatus({ type: 'success', text: 'Switched back to Normal mode.' });
    }
  };

  const handleActiveIntensityChange = async (newIntensity: number) => {
    if (!activePersona) return;
    const updated = { ...activePersona, intensity: newIntensity };
    const raw = serializePersonaMarkdown(updated);
    const res = await electronAPI.invoke('companion-save-persona', { id: updated.id, raw });
    if (res?.success) {
      setPersonas((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      window.dispatchEvent(new CustomEvent('cortexa-companion-updated'));
    }
  };

  const handleSaveEditing = async () => {
    if (!editing || isOverLimit) return;
    setIsSaving(true);
    setStatus(null);
    try {
      const res = await electronAPI.invoke('companion-save-persona', {
        id: editing.id,
        raw: draftRaw,
      });
      if (!res?.success) {
        setStatus({ type: 'error', text: res?.error || 'Failed to save persona.' });
        return;
      }
      await loadAll();
      setEditing(null);
      window.dispatchEvent(new CustomEvent('cortexa-companion-updated'));
      setStatus({ type: 'success', text: 'Persona saved.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicate = (persona: CompanionData) => {
    const suffix = Date.now().toString(36).slice(-4);
    const copy: CompanionData = {
      ...persona,
      id: `${persona.id}-${suffix}`.slice(0, 48),
      name: `${persona.name} Copy`,
    };
    setEditing(copy);
    setShowPromptPreview(false);
  };

  const handleDelete = async (id: string) => {
    const res = await electronAPI.invoke('companion-delete-persona', id);
    setConfirmDeleteId(null);
    if (res?.success) {
      if (editing?.id === id) setEditing(null);
      await loadAll();
      window.dispatchEvent(new CustomEvent('cortexa-companion-updated'));
      setStatus({ type: 'success', text: 'Persona deleted.' });
    }
  };

  const handleExport = async () => {
    const res = await electronAPI.invoke('companion-export');
    if (res?.success) {
      setStatus({ type: 'success', text: `Exported ${res.count} personas.` });
    } else if (!res?.canceled) {
      setStatus({ type: 'error', text: res?.error || 'Export failed.' });
    }
  };

  const handleDeleteAll = async () => {
    const res = await electronAPI.invoke('companion-delete-all');
    setConfirmDeleteAll(false);
    if (res?.success) {
      setEditing(null);
      setSettings(DEFAULT_SETTINGS);
      setPersonas([]);
      window.dispatchEvent(new CustomEvent('cortexa-companion-updated'));
      setStatus({ type: 'success', text: 'All companion data removed.' });
    }
  };

  const handleVoicePreview = async (voiceName: string, personaName?: string) => {
    setIsPreviewingVoice(true);
    setStatus(null);
    try {
      const apiKey = (await electronAPI.invoke('get-gemini-token')) || '';
      const result = await geminiVoiceProvider.previewVoice({
        voiceName,
        apiKey,
        sampleText: personaName
          ? `Hey, it's ${personaName}. Ready whenever you are.`
          : undefined,
      });
      if (!result.success) {
        setStatus({ type: 'warning', text: result.error || 'Voice preview unavailable.' });
      }
    } finally {
      setIsPreviewingVoice(false);
    }
  };

  if (isLoading) {
    return <div className="py-16 text-center text-xs text-white/40">Loading companions...</div>;
  }

  return (
    <div className="space-y-4">
      {/* One-time notice */}
      {!settings.disclaimerShown && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-3.5 py-2.5 text-[11px] text-cyan-200/90">
          <span>AI character. Fictional, playful roleplay.</span>
          <button
            type="button"
            onClick={() => void dismissDisclaimer()}
            className="px-2 py-0.5 rounded border border-cyan-400/30 text-[10px] hover:bg-cyan-500/15"
          >
            Got it
          </button>
        </div>
      )}

      {status && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] ${
            status.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-200'
              : status.type === 'warning'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {status.type === 'success' ? <Check size={13} /> : <AlertTriangle size={13} />}
          <span>{status.text}</span>
        </div>
      )}

      {/* 18+ Adult Gate */}
      {pendingAdultPersonaId && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <ShieldCheck size={15} />
            <span>Adult Confirmation Required (18+)</span>
          </div>
          <p className="text-[11px] text-amber-100/80 leading-relaxed">
            Companion personas are adult fictional romantic characters for playful roleplay. Confirm you are 18 or older to activate them.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleConfirmAdultAndActivate()}
              className="px-3 py-1.5 rounded-lg bg-amber-400 text-black text-[11px] font-semibold hover:bg-amber-300"
            >
              I confirm I am 18 or older
            </button>
            <button
              type="button"
              onClick={() => setPendingAdultPersonaId(null)}
              className="px-3 py-1.5 rounded-lg border border-white/15 text-[11px] text-white/70 hover:bg-white/5"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Top Controls Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Heart size={15} className={activePersona ? 'text-rose-400' : 'text-white/40'} />
          <div>
            <div className="text-xs font-medium text-white">
              {activePersona ? `Active: ${activePersona.name} (${activePersona.role})` : 'Normal Mode Active'}
            </div>
            <div className="text-[10px] text-white/45">
              {isVoiceConnected
                ? 'Voice & persona changes apply from the next voice session.'
                : 'Applies immediately to typed chat and next voice session.'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activePersona && (
            <div className="flex items-center gap-2 pr-2 border-r border-white/10">
              <span className="text-[10px] text-white/50">Intensity {activePersona.intensity}/5</span>
              <input
                type="range"
                min={1}
                max={5}
                value={activePersona.intensity}
                onChange={(e) => void handleActiveIntensityChange(Number(e.target.value))}
                aria-label="Active companion intensity"
                className="w-20 accent-rose-400"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleNormalMode()}
            disabled={!activePersona}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
              activePersona
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                : 'border-white/10 text-white/40 cursor-default'
            }`}
          >
            <UserX size={12} />
            <span>Normal mode</span>
          </button>

          {!editing && (
            <button
              type="button"
              onClick={() => {
                const id = `custom-${Date.now().toString(36).slice(-4)}`;
                setEditing(createEmptyCompanion(id, 'Aria'));
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-white/90"
            >
              <Plus size={12} />
              <span>New Persona</span>
            </button>
          )}
        </div>
      </div>

      {/* Editor or Gallery */}
      {editing ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
            <div>
              <h3 className="text-xs font-semibold text-white">Editing: {editing.name}</h3>
              <p className="text-[10px] text-white/45">
                {draftBytes} / {MAX_COMPANION_BYTES} B · ~{countTokens(draftRaw)} tok
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPromptPreview((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] ${
                  showPromptPreview ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200' : 'border-white/10 text-white/70'
                }`}
              >
                <Eye size={12} />
                <span>Preview Prompt</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-white/70 hover:bg-white/5"
              >
                Back
              </button>
            </div>
          </div>

          {showPromptPreview && (
            <div className="rounded-xl border border-cyan-500/20 bg-black/50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  Compiled Companion Block (~{countTokens(compiledPreview)} tok)
                </span>
                <div className="flex gap-1">
                  {(['voice', 'text'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPreviewVariant(m)}
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        previewVariant === m ? 'bg-cyan-500/20 text-cyan-200' : 'text-white/50'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap text-[11px] text-white/80 font-mono">
                {compiledPreview}
              </pre>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-[11px] text-white/60">Name</span>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] text-white/60">Role</span>
              <select
                value={editing.role}
                onChange={(e) => setEditing({ ...editing, role: e.target.value as CompanionRole })}
                className="w-full bg-[#111] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] text-white/60">Archetype</span>
              <select
                value={editing.archetype}
                onChange={(e) => setEditing({ ...editing, archetype: e.target.value as CompanionArchetype })}
                className="w-full bg-[#111] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
              >
                {(Object.keys(ARCHETYPE_LABELS) as CompanionArchetype[]).map((a) => (
                  <option key={a} value={a}>
                    {ARCHETYPE_LABELS[a].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-[11px] text-white/60">Your Nickname</span>
              <input
                type="text"
                value={editing.userNickname}
                onChange={(e) => setEditing({ ...editing, userNickname: e.target.value })}
                className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] text-white/60">Languages</span>
              <input
                type="text"
                value={editing.languages}
                onChange={(e) => setEditing({ ...editing, languages: e.target.value })}
                placeholder="e.g. English, Japanese"
                className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[11px] text-white/60 block">Prebuilt HD Voice</span>
              <div className="flex gap-1.5">
                <select
                  value={editing.voice}
                  onChange={(e) => setEditing({ ...editing, voice: e.target.value })}
                  className="flex-1 bg-[#111] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  {GEMINI_PREBUILT_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} ({v.tone}, {v.presentation})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isPreviewingVoice}
                  onClick={() => void handleVoicePreview(editing.voice, editing.name)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 text-[11px] text-white/80 hover:bg-white/5 disabled:opacity-50"
                >
                  <Volume2 size={12} />
                  <span>{isPreviewingVoice ? '...' : 'Preview'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {TRAIT_META.map((t) => (
              <div key={t.key} className="rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2 space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/80">{t.label}</span>
                  <span className="font-mono text-white/45">{editing.traits[t.key]}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={editing.traits[t.key]}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      traits: { ...editing.traits, [t.key]: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-rose-400"
                />
              </div>
            ))}
          </div>

          <label className="space-y-1 block">
            <span className="text-[11px] text-white/60">Speech Style</span>
            <input
              type="text"
              value={editing.speechStyle}
              onChange={(e) => setEditing({ ...editing, speechStyle: e.target.value })}
              className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-[11px] text-white/60">Identity &amp; Mannerisms</span>
              <textarea
                rows={4}
                value={editing.identity}
                onChange={(e) => setEditing({ ...editing, identity: e.target.value })}
                className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] text-white/60">Shared History</span>
              <textarea
                rows={4}
                value={editing.sharedHistory}
                onChange={(e) => setEditing({ ...editing, sharedHistory: e.target.value })}
                className="w-full bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/8">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 py-1.5 rounded-lg border border-white/10 text-xs text-white/70 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving || isOverLimit}
              onClick={() => void handleSaveEditing()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-white/90 disabled:opacity-40"
            >
              <Save size={12} />
              <span>{isSaving ? 'Saving...' : 'Save Persona'}</span>
            </button>
          </div>
        </div>
      ) : personas.length === 0 ? (
        <div className="rounded-xl border border-white/8 bg-white/[0.02] p-8 text-center space-y-2">
          <Sparkles size={18} className="mx-auto text-white/40" />
          <p className="text-xs text-white/70">No companion personas found.</p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-3 py-1.5 rounded-lg border border-white/15 text-[11px] text-white/80 hover:bg-white/5"
          >
            Reload / Seed Starter Personas
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {personas.map((p) => {
            const isActive = settings.activePersonaId === p.id;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  isActive
                    ? 'border-rose-500/40 bg-rose-500/[0.06]'
                    : 'border-white/8 bg-white/[0.02] hover:border-white/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{p.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/75 capitalize">
                        {p.role}
                      </span>
                      {isActive && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/30">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-white/50 mt-0.5">
                      {ARCHETYPE_LABELS[p.archetype]?.label || p.archetype} · Voice: {p.voice}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleVoicePreview(p.voice, p.name)}
                    title={`Preview ${p.voice}`}
                    className="p-1.5 rounded-lg border border-white/10 text-white/60 hover:text-white hover:bg-white/5"
                  >
                    <Volume2 size={12} />
                  </button>
                </div>

                <p className="text-[11px] text-white/70 line-clamp-2">{p.speechStyle || p.identity}</p>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleActivate(p.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      isActive
                        ? 'bg-rose-500/25 text-rose-100 border border-rose-500/40'
                        : 'bg-white text-black hover:bg-white/90'
                    }`}
                  >
                    {isActive ? 'Active' : 'Activate'}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(p)}
                      className="px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-white/75 hover:bg-white/5"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(p)}
                      title="Duplicate"
                      className="p-1.5 rounded-lg border border-white/10 text-white/60 hover:text-white hover:bg-white/5"
                    >
                      <Copy size={12} />
                    </button>
                    {confirmDeleteId === p.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(p.id)}
                        className="px-2 py-1 rounded-lg border border-red-500/40 bg-red-500/15 text-[10px] text-red-200"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        title="Delete"
                        className="p-1.5 rounded-lg border border-white/10 text-white/50 hover:text-red-300 hover:border-red-500/30"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Local Data Management */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8 flex-wrap">
        <span className="text-[10px] text-white/40">
          Stored locally in .cortexa/personas/. Never sent anywhere except your active Gemini session.
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-white/75 hover:bg-white/5"
          >
            <Download size={12} />
            <span>Export Companions</span>
          </button>
          {confirmDeleteAll ? (
            <button
              type="button"
              onClick={() => void handleDeleteAll()}
              className="px-2.5 py-1 rounded-lg border border-red-500/40 bg-red-500/20 text-[11px] text-red-200"
            >
              Confirm Delete All
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteAll(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/25 text-[11px] text-red-300/80 hover:bg-red-500/10"
            >
              <Trash2 size={12} />
              <span>Delete All Companion Data</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default CompanionsTab;
