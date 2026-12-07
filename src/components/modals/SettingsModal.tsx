import React, { useEffect, useState } from 'react';
import { X, Key, BookOpen, CheckCircle2, Sparkles } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';
import {
  MODEL_SLOTS,
  MAIN_ASSISTANT_MODEL_ID,
  CHILD_AGENT_MODEL_ID,
} from '../../config/models-config';
import {
  CHILD_AGENT_STORAGE_KEY,
  MAIN_ASSISTANT_STORAGE_KEY,
} from '../../hooks/app-logic/useModelManager';

export type SettingsSection = 'api' | 'guide';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: SettingsSection;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, initialSection = 'api' }) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection);
  const [geminiKey, setGeminiKey] = useState('');
  const [mainAssistantModel, setMainAssistantModel] = useState(MAIN_ASSISTANT_MODEL_ID);
  const [childAgentModel, setChildAgentModel] = useState(CHILD_AGENT_MODEL_ID);
  // Voice mode is now always 'unified' — no state needed
  const [geminiVoice, setGeminiVoice] = useState('Charon');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { playClick } = useAudio();
  const electronAPI = (window as any).electronAPI;

  useEffect(() => {
    if (!isOpen) return;
    setActiveSection(initialSection === 'guide' ? 'guide' : 'api');
  }, [initialSection, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    electronAPI.invoke('get-gemini-token').then((key: string) => setGeminiKey(key || ''));
    // Voice mode is now unified — no user selection needed
    setMainAssistantModel(localStorage.getItem(MAIN_ASSISTANT_STORAGE_KEY) || MAIN_ASSISTANT_MODEL_ID);
    setChildAgentModel(localStorage.getItem(CHILD_AGENT_STORAGE_KEY) || CHILD_AGENT_MODEL_ID);
    setGeminiVoice(localStorage.getItem('GEMINI_VOICE_NAME') || 'Charon');
  }, [electronAPI, isOpen]);

  const saveSettings = async () => {
    playClick();
    setIsSaving(true);
    setMessage(null);

    try {
      const results = await Promise.all([
        electronAPI.invoke('save-gemini-token', geminiKey),
        electronAPI.invoke('save-voice-assistant-mode', 'unified'),
      ]);

      localStorage.setItem(MAIN_ASSISTANT_STORAGE_KEY, mainAssistantModel);
      localStorage.setItem(CHILD_AGENT_STORAGE_KEY, childAgentModel);
      localStorage.setItem('GEMINI_VOICE_NAME', geminiVoice);

      if (results.every((result: boolean) => result === true)) {
        setMessage({ type: 'success', text: 'Configuration saved' });
        window.dispatchEvent(new CustomEvent('cortexa-settings-updated'));
        window.setTimeout(() => setMessage(null), 3000);
      } else {
        setMessage({ type: 'error', text: 'Some values could not be saved' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="absolute inset-0" onClick={onClose}></div>

      <div className="relative w-full max-w-5xl h-[80vh] bg-[#0a0a0a] border border-white/[0.08] rounded-2xl flex overflow-hidden shadow-2xl">
        <div className="w-64 border-r border-white/5 bg-[#0a0a0a] flex flex-col">
          <div className="p-6 border-b border-white/5 space-y-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40 mb-1">Developer Mode</p>
              <h2 className="text-base font-medium text-white tracking-tight flex items-center gap-2">
                <Sparkles size={14} className="text-white/60" /> Settings
              </h2>
            </div>
            <p className="text-[11px] text-white/40 leading-relaxed font-light">
              Unified Gemini Live main assistant with Gemini child-agent delegation.
            </p>
          </div>

          <div className="flex-1 p-4 space-y-2">
            {([
              { id: 'api', label: 'API Keys', icon: <Key size={14} /> },
              { id: 'guide', label: 'Developer Guide', icon: <BookOpen size={14} /> },
            ] as const).map((section) => (
              <button
                key={section.id}
                onClick={() => { playClick(); setActiveSection(section.id); }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  activeSection === section.id
                    ? 'bg-white/10 text-white shadow-sm'
                    : 'text-white/50 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {section.icon}
                <span>{section.label}</span>
              </button>
            ))}
          </div>

          <div className="p-4 mt-auto">
            <button
              onClick={onClose}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-transparent hover:border-white/10 text-white/40 hover:text-white hover:bg-white/5 transition-all text-xs font-medium"
            >
              <X size={14} />
              Close
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden bg-[#0a0a0a]">
          <div className="flex-1 overflow-y-auto custom-scrollbar px-10 py-10">
            {activeSection === 'api' && (
              <div className="max-w-4xl mx-auto space-y-10">
                <header className="space-y-2 border-b border-white/10 pb-6">
                  <h1 className="text-xl font-medium text-white tracking-tight">Unified Assistant Configuration</h1>
                  <p className="text-xs text-white/50 leading-relaxed font-light">
                    Main assistant stays on Gemini Live 3.1. Child-agent delegation now also uses Gemini.
                  </p>
                </header>

                <section className="space-y-4">
                  <h3 className="text-sm font-medium text-white">Provider Keys</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ProviderKeyCard
                      label="Gemini API Key"
                      helper="Main + child agents"
                      value={geminiKey}
                      onChange={setGeminiKey}
                    />
                  </div>
                </section>

                <section className="space-y-4 pt-4 border-t border-white/5">
                  <h3 className="text-sm font-medium text-white">Model Slots</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ModelSlotCard
                      title="Main Assistant"
                      description="All voice AI and right-side typed chat use this same live model."
                      value={mainAssistantModel}
                      onChange={setMainAssistantModel}
                      options={MODEL_SLOTS.mainAssistant}
                    />
                    <ModelSlotCard
                      title="Child Agent"
                      description="Background delegated tasks use this dedicated worker model only."
                      value={childAgentModel}
                      onChange={setChildAgentModel}
                      options={MODEL_SLOTS.childAgent}
                    />
                  </div>
                </section>

                <section className="space-y-4 pt-4 border-t border-white/5">
                  <h3 className="text-sm font-medium text-white">Voice Selection</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ModelSlotCard
                      title="AI Persona Voice"
                      description="Select the voice persona for the live Gemini assistant."
                      value={geminiVoice}
                      onChange={setGeminiVoice}
                      options={[
                        { id: 'Charon', name: 'Male', description: '' },
                        { id: 'Aoede', name: 'Female', description: '' },
                      ]}
                    />
                  </div>
                </section>

                <div className="pt-6">
                  <button
                    onClick={saveSettings}
                    disabled={isSaving}
                    className="px-6 py-2 rounded-lg bg-white text-black font-semibold text-xs hover:bg-white/90 focus:ring-2 focus:ring-white/20 transition-all disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : 'Save Configuration'}
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'guide' && (
              <div className="max-w-3xl mx-auto space-y-6">
                <header className="space-y-2 border-b border-white/10 pb-6">
                  <h1 className="text-xl font-medium text-white tracking-tight">Setup Guide</h1>
                  <p className="text-xs text-white/50 leading-relaxed font-light">
                    Focused setup for the unified Gemini Live assistant stack.
                  </p>
                </header>

                <GuideStep
                  title="1. Add Gemini key"
                  content="Gemini key is required for the main live assistant and for delegated child-agent tasks."
                />
                <GuideStep
                  title="2. Child agent uses Gemini"
                  content="Background child-agent delegation now runs on Gemini as well, so no separate Kimi key is needed."
                />
                <GuideStep
                  title="3. Keep model slots aligned"
                  content="Main Assistant should stay on Gemini 3.1 Flash Live Preview, and Child Agent should stay on Gemini 3 Flash Preview."
                />
                <GuideStep
                  title="4. Start a live session"
                  content="Voice start and right-side manual chat now share the same Gemini Live session. If the session is off, manual chat will auto-connect it."
                />
              </div>
            )}
          </div>
        </div>

        {message && (
          <div className={`absolute bottom-6 right-6 flex items-center gap-2 px-4 py-2 rounded-md shadow-lg border animate-in fade-in slide-in-from-bottom-2 duration-300 ${
            message.type === 'success' ? 'bg-[#0a0a0a] border-emerald-500/30 text-emerald-400' : 'bg-[#0a0a0a] border-red-500/30 text-red-500'
          }`}>
            <CheckCircle2 size={14} />
            <span className="text-[11px] font-medium">{message.text}</span>
          </div>
        )}
      </div>
    </div>
  );
};

const ProviderKeyCard: React.FC<{
  label: string;
  helper: string;
  value: string;
  onChange: (value: string) => void;
}> = ({ label, helper, value, onChange }) => (
  <div className="p-4 rounded-xl border border-white/5 bg-white/[0.01] hover:border-white/10 transition-colors space-y-3">
    <div className="flex justify-between items-center">
      <h4 className="text-xs font-medium text-white/90">{label}</h4>
      <span className="text-[10px] text-white/30 font-mono hidden sm:block">{helper}</span>
    </div>
    <input
      type="password"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Paste your key here..."
      className="w-full bg-transparent border border-white/10 rounded-lg px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-white/30 focus:bg-white/[0.03] transition-all"
    />
  </div>
);

const ModelSlotCard: React.FC<{
  title: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ id: string; name: string; description: string }>;
}> = ({ title, description, value, onChange, options }) => (
  <div className="p-4 rounded-xl border border-white/5 bg-white/[0.01] space-y-4">
    <div>
      <h4 className="text-xs font-medium text-white/90">{title}</h4>
      <p className="text-[10px] text-white/40 mt-1">{description}</p>
    </div>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-transparent border border-white/10 rounded-lg px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-white/30 focus:bg-white/[0.03] transition-all"
    >
      {options.map((option) => (
        <option key={option.id} value={option.id} className="bg-[#0a0a0a]">
          {option.name}
        </option>
      ))}
    </select>
    <p className="text-[10px] text-white/30 leading-relaxed">
      {options.find((option) => option.id === value)?.description}
    </p>
  </div>
);

const GuideStep: React.FC<{ title: string; content: string }> = ({ title, content }) => (
  <div className="p-4 rounded-xl border border-white/5 bg-white/[0.01] hover:border-white/10 transition-colors space-y-1.5">
    <h4 className="text-[13px] font-medium text-white/90">{title}</h4>
    <p className="text-[11px] text-white/50 leading-relaxed font-light">{content}</p>
  </div>
);

export default SettingsModal;
