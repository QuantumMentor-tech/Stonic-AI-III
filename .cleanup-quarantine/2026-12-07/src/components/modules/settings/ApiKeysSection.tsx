// â”€â”€ API Keys Settings Section â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Shows: API tabs (Gemini/OpenAI/OpenRouter/Groq),
//        Google OAuth, API keys, custom model lists, and Save button.

import React from 'react';
import {
    X, Key, BrainCircuit, Cpu, Activity
} from 'lucide-react';
import { InputField, Switch } from './SettingsUIComponents';

interface ApiKeysSectionProps {
    apiTab: 'gemini' | 'openai' | 'openrouter' | 'groq';
    setApiTab: (v: 'gemini' | 'openai' | 'openrouter' | 'groq') => void;
    geminiKey: string;
    setGeminiKey: (v: string) => void;
    openAIKey: string;
    setOpenAIKey: (v: string) => void;
    groqKey: string;
    setGroqKey: (v: string) => void;
    openRouterKey: string;
    setOpenRouterKey: (v: string) => void;
    preferDirectGemini: boolean;
    setPreferDirectGemini: (v: boolean) => void;
    geminiCustomModels: string[];
    newGeminiModel: string;
    setNewGeminiModel: (v: string) => void;
    handleAddGeminiModel: () => void;
    handleRemoveGeminiModel: (m: string) => void;
    openAICustomModels: string[];
    newOpenAIModel: string;
    setNewOpenAIModel: (v: string) => void;
    handleAddOpenAIModel: () => void;
    handleRemoveOpenAIModel: (m: string) => void;
    openRouterCustomModels: string[];
    newOpenRouterModel: string;
    setNewOpenRouterModel: (v: string) => void;
    handleAddOpenRouterModel: () => void;
    handleRemoveOpenRouterModel: (m: string) => void;
    isSaving: boolean;
    handleSaveAPIKeys: () => void;
    playClick: () => void;
    electronAPI: any;
}

const ApiKeysSection: React.FC<ApiKeysSectionProps> = ({
    apiTab, setApiTab,
    geminiKey, setGeminiKey,
    openAIKey, setOpenAIKey,
    groqKey, setGroqKey,
    openRouterKey, setOpenRouterKey,
    preferDirectGemini, setPreferDirectGemini,
    geminiCustomModels, newGeminiModel, setNewGeminiModel, handleAddGeminiModel, handleRemoveGeminiModel,
    openAICustomModels, newOpenAIModel, setNewOpenAIModel, handleAddOpenAIModel, handleRemoveOpenAIModel,
    openRouterCustomModels, newOpenRouterModel, setNewOpenRouterModel, handleAddOpenRouterModel, handleRemoveOpenRouterModel,
    isSaving, handleSaveAPIKeys, playClick, electronAPI,
}) => (
    <div className="space-y-10 animate-in slide-in-from-bottom-4 duration-500">
        {/* Provider Tabs */}
        <div className="flex gap-2 p-1.5 bg-white/[0.03] border border-white/5 rounded-2xl">
            {(['gemini', 'openai', 'openrouter', 'groq'] as const).map((provider) => (
                <button
                    key={provider}
                    onClick={() => { playClick(); (window as any)._activeProvider = provider; setApiTab(provider); }}
                    className={`flex-1 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${apiTab === provider ? 'bg-j-cyan text-black shadow-[0_0_20px_rgba(0,229,255,0.2)]' : 'text-white/30 hover:text-white/60 hover:bg-white/5'}`}
                >
                    {provider}
                </button>
            ))}
        </div>

        {/* Tab Content */}
        <div className="space-y-8">
            {/* Gemini Tab */}
            {apiTab === 'gemini' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="p-8 rounded-[2.5rem] border border-white/5 bg-white/[0.02] space-y-6">
                        <div className="flex items-center gap-4 mb-2">
                            <div className="w-12 h-12 bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-400">
                                <Activity size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-white">Google Gemini</h3>
                                <p className="text-xs text-white/30">Native multimodal intelligence</p>
                            </div>
                        </div>

                        {/* Google OAuth */}
                        <InputField label="API Key" value={geminiKey} onChange={setGeminiKey} helper="Required for direct Gemini access" />
                        <div className="p-5 rounded-2xl border border-white/5 bg-white/[0.02] flex items-center justify-between">
                            <div className="space-y-1">
                                <h4 className="text-sm font-bold text-white">Direct Connect</h4>
                                <p className="text-[10px] text-white/30">Minimize latency by connecting directly to Google</p>
                            </div>
                            <Switch checked={preferDirectGemini} onChange={() => { playClick(); setPreferDirectGemini(!preferDirectGemini); }} />
                        </div>

                        <div className="space-y-4 pt-4 border-t border-white/5">
                            <h4 className="text-[10px] font-black text-white/20 uppercase tracking-widest px-2">Custom Models</h4>
                            <div className="flex gap-2">
                                <input
                                    value={newGeminiModel}
                                    onChange={(e) => setNewGeminiModel(e.target.value)}
                                    placeholder="gemini-2.0-pro-exp-02-05"
                                    className="flex-1 bg-white/[0.03] border border-white/5 rounded-xl px-5 py-3 text-white text-xs font-mono focus:outline-none focus:border-j-cyan/30"
                                />
                                <button onClick={handleAddGeminiModel} className="px-6 bg-white/[0.05] hover:bg-white/[0.1] text-white text-xs font-bold rounded-xl transition-all border border-white/5">Add</button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {geminiCustomModels.map(m => (
                                    <div key={m} className="flex items-center gap-2 px-3 py-2 bg-white/[0.03] border border-white/5 rounded-lg group">
                                        <span className="text-[10px] font-mono text-white/50">{m}</span>
                                        <button onClick={() => handleRemoveGeminiModel(m)} className="text-white/20 hover:text-red-400 transition-colors"><X size={12} /></button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* OpenAI Tab */}
            {apiTab === 'openai' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="p-8 rounded-[2.5rem] border border-white/5 bg-white/[0.02] space-y-6">
                        <div className="flex items-center gap-4 mb-2">
                            <div className="w-12 h-12 bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-400">
                                <BrainCircuit size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-white">OpenAI</h3>
                                <p className="text-xs text-white/30">GPT and Codex models for the right-side chat bot</p>
                            </div>
                        </div>
                        <InputField label="API Key" value={openAIKey} onChange={setOpenAIKey} helper="Required for GPT chat models (Text Agent)" />
                        <div className="space-y-4 pt-4 border-t border-white/5">
                            <h4 className="text-[10px] font-black text-white/20 uppercase tracking-widest px-2">Custom Models</h4>
                            <div className="flex gap-2">
                                <input
                                    value={newOpenAIModel}
                                    onChange={(e) => setNewOpenAIModel(e.target.value)}
                                    placeholder="gpt-5.2-codex"
                                    className="flex-1 bg-white/[0.03] border border-white/5 rounded-xl px-5 py-3 text-white text-xs font-mono focus:outline-none focus:border-j-cyan/30"
                                />
                                <button onClick={handleAddOpenAIModel} className="px-6 bg-white/[0.05] hover:bg-white/[0.1] text-white text-xs font-bold rounded-xl transition-all border border-white/5">Add</button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {openAICustomModels.map(m => (
                                    <div key={m} className="flex items-center gap-2 px-3 py-2 bg-white/[0.03] border border-white/5 rounded-lg group">
                                        <span className="text-[10px] font-mono text-white/50">{m}</span>
                                        <button onClick={() => handleRemoveOpenAIModel(m)} className="text-white/20 hover:text-red-400 transition-colors"><X size={12} /></button>
                                    </div>
                                ))}
                            </div>
                            <p className="text-[10px] text-white/25 px-2">Recommended default: `gpt-5-mini`. Latest coding-focused option: `gpt-5.2-codex`.</p>
                        </div>
                    </div>
                </div>
            )}

            {/* OpenRouter Tab */}
            {apiTab === 'openrouter' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="p-8 rounded-[2.5rem] border border-white/5 bg-white/[0.02] space-y-6">
                        <div className="flex items-center gap-4 mb-2">
                            <div className="w-12 h-12 bg-purple-500/10 rounded-2xl flex items-center justify-center text-purple-400">
                                <BrainCircuit size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-white">OpenRouter</h3>
                                <p className="text-xs text-white/30">Gateway to Claude, GPT-4, & Llama</p>
                            </div>
                        </div>
                        <InputField label="API Key" value={openRouterKey} onChange={setOpenRouterKey} helper="Global inference bridge" />
                        <div className="space-y-4 pt-4 border-t border-white/5">
                            <h4 className="text-[10px] font-black text-white/20 uppercase tracking-widest px-2">Custom Models</h4>
                            <div className="flex gap-2">
                                <input
                                    value={newOpenRouterModel}
                                    onChange={(e) => setNewOpenRouterModel(e.target.value)}
                                    placeholder="anthropic/claude-3.5-sonnet"
                                    className="flex-1 bg-white/[0.03] border border-white/5 rounded-xl px-5 py-3 text-white text-xs font-mono focus:outline-none focus:border-j-cyan/30"
                                />
                                <button onClick={handleAddOpenRouterModel} className="px-6 bg-white/[0.05] hover:bg-white/[0.1] text-white text-xs font-bold rounded-xl transition-all border border-white/5">Add</button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {openRouterCustomModels.map(m => (
                                    <div key={m} className="flex items-center gap-2 px-3 py-2 bg-white/[0.03] border border-white/5 rounded-lg group">
                                        <span className="text-[10px] font-mono text-white/50">{m}</span>
                                        <button onClick={() => handleRemoveOpenRouterModel(m)} className="text-white/20 hover:text-red-400 transition-colors"><X size={12} /></button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Groq Tab */}
            {apiTab === 'groq' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="p-8 rounded-[2.5rem] border border-white/5 bg-white/[0.02] space-y-6">
                        <div className="flex items-center gap-4 mb-2">
                            <div className="w-12 h-12 bg-orange-500/10 rounded-2xl flex items-center justify-center text-orange-400">
                                <Cpu size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-white">Groq Cloud</h3>
                                <p className="text-xs text-white/30">Ultra-fast LPU inference</p>
                            </div>
                        </div>
                        <InputField label="API Key" value={groqKey} onChange={setGroqKey} helper="Required for fast voice & text" />
                    </div>
                </div>
            )}
        </div>

        {/* Save Button */}
        <div className="pt-4">
            <button
                onClick={handleSaveAPIKeys}
                disabled={isSaving}
                className="w-full py-5 bg-j-cyan text-black rounded-[2rem] font-black text-sm uppercase tracking-widest hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-[0_10px_40px_rgba(0,229,255,0.2)]"
            >
                {isSaving ? 'Synchronizing Kernels...' : 'Commit System Configuration'}
            </button>
        </div>
    </div>
);

export default ApiKeysSection;
