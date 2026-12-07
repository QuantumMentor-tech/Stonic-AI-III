import {
  buildCompanionPrompt,
  CompanionData,
  CompanionVariant,
  parsePersonaMarkdown,
} from './buildCompanionPrompt';

export interface CompanionSettingsState {
  activePersonaId: string | null;
  adultConfirmed: boolean;
  disclaimerShown: boolean;
  affectiveDialog: boolean;
  proactiveAudio: boolean;
}

export interface ActiveCompanionResult {
  block: string;
  persona: CompanionData | null;
  settings: CompanionSettingsState;
}

const DEFAULT_SETTINGS: CompanionSettingsState = {
  activePersonaId: null,
  adultConfirmed: false,
  disclaimerShown: false,
  affectiveDialog: false,
  proactiveAudio: true,
};

export async function loadActiveCompanion(
  electronAPI: any,
  variant: CompanionVariant
): Promise<ActiveCompanionResult> {
  try {
    if (!electronAPI?.invoke) {
      return { block: '', persona: null, settings: { ...DEFAULT_SETTINGS } };
    }

    const settingsRes = await electronAPI.invoke('companion-get-settings');
    const settings: CompanionSettingsState = settingsRes?.settings
      ? { ...DEFAULT_SETTINGS, ...settingsRes.settings }
      : { ...DEFAULT_SETTINGS };

    if (!settings.activePersonaId || !settings.adultConfirmed) {
      return { block: '', persona: null, settings };
    }

    const listRes = await electronAPI.invoke('companion-list');
    const match = (listRes?.personas || []).find((p: any) => p?.id === settings.activePersonaId);
    if (!match?.raw) {
      return { block: '', persona: null, settings };
    }

    const parsed = parsePersonaMarkdown(match.raw);
    if (!parsed) {
      return { block: '', persona: null, settings };
    }

    return {
      block: buildCompanionPrompt(parsed, variant),
      persona: parsed,
      settings,
    };
  } catch {
    return { block: '', persona: null, settings: { ...DEFAULT_SETTINGS } };
  }
}

export function isNormalModeCommand(text: string): boolean {
  const normalized = String(text || '').trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized === 'normal mode' ||
    normalized === 'stop roleplay' ||
    /\b(switch to normal mode|enter normal mode|normal mode|stop roleplay)\b/i.test(normalized)
  );
}
