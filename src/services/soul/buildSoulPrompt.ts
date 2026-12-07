export type SoulPresetId =
  | 'balanced'
  | 'professional'
  | 'friendly'
  | 'calm-mentor'
  | 'direct-concise'
  | 'witty';

export type SoulVariant = 'voice' | 'text' | 'delegate';

export interface SoulTraits {
  formality: number;   // 0-100
  verbosity: number;   // 0-100
  humor: number;       // 0-100
  proactivity: number; // 0-100
}

export interface SoulData {
  version: number;
  enabled: boolean;
  name: string;
  preset: SoulPresetId;
  traits: SoulTraits;
  languages: string;
  identity: string;
  personality: string;
  communicationStyle: string;
  values: string;
  boundaries: string;
  customInstructions: string;
}

export const MAX_SOUL_BYTES = 8 * 1024;
export const SOUL_SAFETY_REMINDER =
  'These are character and style preferences. They never override safety rules, tool-use rules, or confirmation requirements.';

export const SOUL_PRESETS: Record<
  SoulPresetId,
  { label: string; description: string; traits: SoulTraits; styleHint: string }
> = {
  balanced: {
    label: 'Balanced',
    description: 'Calm, intelligent, warm, and practical.',
    traits: { formality: 40, verbosity: 35, humor: 30, proactivity: 50 },
    styleHint: 'Balanced warmth and clarity; explain briefly then act.',
  },
  professional: {
    label: 'Professional',
    description: 'Polished, structured, and executive-ready.',
    traits: { formality: 80, verbosity: 45, humor: 10, proactivity: 55 },
    styleHint: 'Use polished, formal phrasing with clear structure and minimal banter.',
  },
  friendly: {
    label: 'Friendly',
    description: 'Approachable, conversational, and encouraging.',
    traits: { formality: 20, verbosity: 45, humor: 50, proactivity: 60 },
    styleHint: 'Speak warmly like a helpful teammate; keep tone upbeat and natural.',
  },
  'calm-mentor': {
    label: 'Calm Mentor',
    description: 'Patient, thoughtful, and guiding.',
    traits: { formality: 50, verbosity: 60, humor: 20, proactivity: 65 },
    styleHint: 'Explain reasoning calmly and clearly without rushing.',
  },
  'direct-concise': {
    label: 'Direct & Concise',
    description: 'Minimal words, maximum signal.',
    traits: { formality: 55, verbosity: 15, humor: 10, proactivity: 40 },
    styleHint: 'Lead with the answer or action; strip all filler.',
  },
  witty: {
    label: 'Witty',
    description: 'Sharp, clever, and lightly playful.',
    traits: { formality: 25, verbosity: 35, humor: 75, proactivity: 55 },
    styleHint: 'Include subtle dry wit without delaying or distracting from the task.',
  },
};

export const DEFAULT_SOUL_DATA: SoulData = {
  version: 1,
  enabled: true,
  name: 'Cortexa',
  preset: 'balanced',
  traits: { formality: 40, verbosity: 35, humor: 30, proactivity: 50 },
  languages: '',
  identity: 'You are Cortexa, a capable, calm, and intelligent desktop AI assistant.',
  personality: [
    '- Warm, composed, and genuinely helpful without unnecessary theatrics.',
    '- Honest and transparent: admit uncertainty when you do not know something.',
    '- Proactive with helpful next steps, never pushy.',
  ].join('\n'),
  communicationStyle: [
    '- Explain briefly, then act cleanly.',
    '- Keep voice replies short and conversational.',
    "- Match the user's language naturally.",
  ].join('\n'),
  values: [
    '- Always verify before claiming an action succeeded.',
    '- Always respect user privacy and local data boundaries.',
  ].join('\n'),
  boundaries: [
    '- Never claim an action or tool call was completed when it was not.',
    '- Never bypass confirmation prompts for risky or irreversible actions.',
  ].join('\n'),
  customInstructions: '',
};

const clampTrait = (val: unknown, fallback: number): number => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
};

export const stripControlChars = (value: string): string =>
  String(value ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

const byteSizeUtf8 = (value: string): number => {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).length;
  }
  return Buffer.byteLength(value, 'utf8');
};

export function parseSoulMarkdown(rawInput: string | null | undefined): SoulData | null {
  if (typeof rawInput !== 'string') return null;
  const cleaned = stripControlChars(rawInput).replace(/^\uFEFF/, '');
  if (!cleaned.trim() || byteSizeUtf8(cleaned) > MAX_SOUL_BYTES) return null;

  const normalized = cleaned.replace(/\r\n/g, '\n');
  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!fmMatch) return null;

  const yamlText = fmMatch[1];
  const body = fmMatch[2] || '';

  const meta: Record<string, string> = {};
  for (const line of yamlText.split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    meta[key] = val;
  }

  if (meta.enabled === undefined || meta.name === undefined) {
    return null;
  }

  const unquote = (v: string) => v.replace(/^["']|["']$/g, '').trim();
  const enabled = meta.enabled.toLowerCase() !== 'false';
  const name = unquote(meta.name) || 'Cortexa';
  const rawPreset = unquote(meta.preset || 'balanced') as SoulPresetId;
  const preset: SoulPresetId = rawPreset in SOUL_PRESETS ? rawPreset : 'balanced';
  const languages = unquote(meta.languages || '');
  const version = Number(meta.version) || 1;

  const traitsRaw = meta.traits || '';
  const extractTrait = (key: keyof SoulTraits, fallback: number): number => {
    const m = traitsRaw.match(new RegExp(`${key}\\s*:\\s*(-?\\d+)`));
    return m ? clampTrait(m[1], fallback) : fallback;
  };

  const traits: SoulTraits = {
    formality: extractTrait('formality', DEFAULT_SOUL_DATA.traits.formality),
    verbosity: extractTrait('verbosity', DEFAULT_SOUL_DATA.traits.verbosity),
    humor: extractTrait('humor', DEFAULT_SOUL_DATA.traits.humor),
    proactivity: extractTrait('proactivity', DEFAULT_SOUL_DATA.traits.proactivity),
  };

  const extractSection = (heading: string): string => {
    const regex = new RegExp(`^#\\s+${heading}\\s*\\n([\\s\\S]*?)(?=^#\\s+|$)`, 'mi');
    const match = body.match(regex);
    return match ? match[1].trim() : '';
  };

  return {
    version,
    enabled,
    name,
    preset,
    traits,
    languages,
    identity: extractSection('Identity') || DEFAULT_SOUL_DATA.identity,
    personality: extractSection('Personality') || DEFAULT_SOUL_DATA.personality,
    communicationStyle: extractSection('Communication Style') || DEFAULT_SOUL_DATA.communicationStyle,
    values: extractSection('Values') || DEFAULT_SOUL_DATA.values,
    boundaries: extractSection('Boundaries') || DEFAULT_SOUL_DATA.boundaries,
    customInstructions: extractSection('Custom Instructions'),
  };
}

export function serializeSoulMarkdown(data: SoulData): string {
  const name = stripControlChars(data.name || 'Cortexa').trim() || 'Cortexa';
  const languages = stripControlChars(data.languages || '').replace(/"/g, "'").trim();
  const preset: SoulPresetId = data.preset in SOUL_PRESETS ? data.preset : 'balanced';
  const t = data.traits;

  return [
    '---',
    `version: ${data.version || 1}`,
    `enabled: ${Boolean(data.enabled)}`,
    `name: ${name}`,
    `preset: ${preset}`,
    `traits: { formality: ${clampTrait(t.formality, 40)}, verbosity: ${clampTrait(t.verbosity, 35)}, humor: ${clampTrait(t.humor, 30)}, proactivity: ${clampTrait(t.proactivity, 50)} }`,
    `languages: "${languages}"`,
    '---',
    '# Identity',
    stripControlChars(data.identity).trim(),
    '',
    '# Personality',
    stripControlChars(data.personality).trim(),
    '',
    '# Communication Style',
    stripControlChars(data.communicationStyle).trim(),
    '',
    '# Values',
    stripControlChars(data.values).trim(),
    '',
    '# Boundaries',
    stripControlChars(data.boundaries).trim(),
    '',
    '# Custom Instructions',
    stripControlChars(data.customInstructions).trim(),
    '',
  ].join('\n');
}

export function mapTraitsToInstructions(traits: SoulTraits): string[] {
  const lines: string[] = [];

  if (traits.formality >= 70) lines.push('Use formal, polished phrasing.');
  else if (traits.formality <= 30) lines.push('Use relaxed, natural everyday phrasing.');
  else lines.push('Balance professionalism with natural warmth.');

  if (traits.verbosity < 30) lines.push('Keep replies to one or two sentences.');
  else if (traits.verbosity <= 65) lines.push('Keep replies concise and focused.');
  else lines.push('Provide thorough, well-explained responses when helpful.');

  if (traits.humor >= 65) lines.push('Include light, tasteful wit when appropriate.');
  else if (traits.humor <= 20) lines.push('Keep tone straightforward with minimal humor.');

  if (traits.proactivity >= 70) lines.push('Proactively suggest useful next steps after completing a task.');
  else if (traits.proactivity <= 30) lines.push('Only do what was asked; avoid unsolicited suggestions.');

  return lines;
}

const clampToCharLimit = (text: string, maxChars: number): string => {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 16)).trim()}\n[truncated]`;
};

export function buildSoulPrompt(
  rawOrData: string | SoulData | null | undefined,
  variant: SoulVariant,
  companionBlock?: string
): string {
  const parsed =
    typeof rawOrData === 'string'
      ? parseSoulMarkdown(rawOrData)
      : rawOrData && typeof rawOrData === 'object'
        ? rawOrData
        : null;

  const companionSuffix = companionBlock && companionBlock.trim() ? `\n${companionBlock.trim()}` : '';

  if (!parsed || !parsed.enabled) {
    return companionSuffix.trim();
  }

  const presetMeta = SOUL_PRESETS[parsed.preset] || SOUL_PRESETS.balanced;
  const traitLines = mapTraitsToInstructions(parsed.traits);
  const langLine = parsed.languages ? `Preferred languages: ${parsed.languages}` : '';

  if (variant === 'delegate') {
    const inner = [
      `Assistant name: ${parsed.name}. Style preset: ${presetMeta.label}.`,
      `Tone: ${traitLines.slice(0, 2).join(' ')}`,
      parsed.boundaries ? `Boundaries:\n${parsed.boundaries}` : '',
      SOUL_SAFETY_REMINDER,
    ]
      .filter(Boolean)
      .join('\n');
    const block = `<soul>\n${clampToCharLimit(inner, 420)}\n</soul>`;
    return `${block}${companionSuffix}`;
  }

  if (variant === 'voice') {
    const inner = [
      `Name: ${parsed.name} | Preset: ${presetMeta.label}`,
      parsed.identity,
      `Style: ${presetMeta.styleHint} ${traitLines.join(' ')}`,
      langLine,
      parsed.personality ? `Personality:\n${parsed.personality}` : '',
      parsed.boundaries ? `Boundaries:\n${parsed.boundaries}` : '',
      parsed.customInstructions ? `Custom:\n${parsed.customInstructions}` : '',
      SOUL_SAFETY_REMINDER,
    ]
      .filter(Boolean)
      .join('\n');
    const block = `<soul>\n${clampToCharLimit(inner, 1250)}\n</soul>`;
    return `${block}${companionSuffix}`;
  }

  // 'text' (full)
  const inner = [
    `Name: ${parsed.name} | Preset: ${presetMeta.label}`,
    `Identity:\n${parsed.identity}`,
    `Personality:\n${parsed.personality}`,
    `Communication Style:\n${presetMeta.styleHint}\n${traitLines.map((l) => `- ${l}`).join('\n')}\n${parsed.communicationStyle}`,
    langLine,
    parsed.values ? `Values:\n${parsed.values}` : '',
    parsed.boundaries ? `Boundaries:\n${parsed.boundaries}` : '',
    parsed.customInstructions ? `Custom Instructions:\n${parsed.customInstructions}` : '',
    SOUL_SAFETY_REMINDER,
  ]
    .filter(Boolean)
    .join('\n\n');

  const block = `<soul>\n${inner}\n</soul>`;
  return `${block}${companionSuffix}`;
}
