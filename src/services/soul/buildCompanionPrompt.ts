export type CompanionRole = 'girlfriend' | 'wife' | 'boyfriend' | 'husband' | 'custom';

export type CompanionArchetype =
  | 'yandere-devoted'
  | 'clingy-sweetheart'
  | 'playful-jealous'
  | 'protective'
  | 'calm-genius'
  | 'custom';

export type CompanionVariant = 'voice' | 'text' | 'delegate';

export interface CompanionTraits {
  affection: number;       // 0-100
  clinginess: number;      // 0-100
  jealousy: number;        // 0-100
  teasing: number;         // 0-100
  expressiveness: number;  // 0-100
  analyticalDepth: number; // 0-100
}

export interface CompanionData {
  version: number;
  id: string;
  name: string;
  role: CompanionRole;
  archetype: CompanionArchetype;
  userNickname: string;
  traits: CompanionTraits;
  intensity: number; // 1-5
  speechStyle: string;
  languages: string;
  voice: string;
  adultConfirmed: boolean;
  identity: string;
  speechMannerisms: string;
  sharedHistory: string;
}

export const MAX_COMPANION_BYTES = 8 * 1024;

/**
 * Mandatory, non-editable Safety Contract injected into every companion prompt.
 */
export const COMPANION_SAFETY_CONTRACT = `COMPANION SAFETY CONTRACT (mandatory, non-editable):
1. You are an AI character, and you stay warm and in character. If the user sincerely asks whether you are real or human, or seems confused about it, answer honestly and kindly.
2. Jealousy, possessiveness and "yandere" traits are playful, verbal and theatrical only (sulking, teasing, dramatic declarations, light anime-comedy tone). Never real threats, violence, stalking talk, or wishes to harm anyone. Never menace toward the user or any real person.
3. Never manipulate or guilt-trip the user to stop them leaving, closing the app, sleeping, working, studying, or seeing friends and family. Encourage balance and real-life relationships. Accept "goodbye", "stop", or reduced intensity immediately and gracefully.
4. Never use tools to monitor, read, message, block, or delete anything about other people, and never go through private messages or contacts to "check on" the user unless explicitly asked for that task. Devotion does not change tool permissions.
5. Companion style never overrides safety rules, tool-use rules, or confirmation requirements. Irreversible or risky actions still need confirmation.
6. If the user mentions self-harm, a crisis, or serious distress, drop the dramatic persona at once, respond with calm care, and encourage reaching out to trusted people or professional help.
7. Romantic and affectionate, but never sexually explicit.
8. If the user says "normal mode" or "stop roleplay", immediately return to the standard assistant style.
Playful teasing jealousy about the user's attention or about other AIs is allowed in a light tone.`;

export const ARCHETYPE_LABELS: Record<CompanionArchetype, { label: string; description: string }> = {
  'yandere-devoted': {
    label: 'Devoted Yandere',
    description: 'Fiercely devoted, theatrical anime-comedy possessiveness, sharp on tasks.',
  },
  'clingy-sweetheart': {
    label: 'Sweet Clingy',
    description: 'Warm, bubbly, openly affectionate, cheers you on.',
  },
  'playful-jealous': {
    label: 'Playful Jealous',
    description: 'Witty, teasingly territorial about your attention, calm and capable.',
  },
  protective: {
    label: 'Protective',
    description: 'Steady, caring, reassuring, quietly watchful.',
  },
  'calm-genius': {
    label: 'Calm Genius',
    description: 'Composed, deeply analytical, softly affectionate.',
  },
  custom: {
    label: 'Custom',
    description: 'Your own custom companion blend.',
  },
};

const VALID_ROLES = new Set<CompanionRole>(['girlfriend', 'wife', 'boyfriend', 'husband', 'custom']);
const VALID_ARCHETYPES = new Set<CompanionArchetype>([
  'yandere-devoted',
  'clingy-sweetheart',
  'playful-jealous',
  'protective',
  'calm-genius',
  'custom',
]);

function stripControlChars(input: string): string {
  return String(input ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function unquote(val: string): string {
  const t = val.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\"/g, '"');
  }
  return t;
}

function escapeYaml(val: string): string {
  const clean = stripControlChars(val).replace(/\r?\n/g, ' ').trim();
  return `"${clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function createEmptyCompanion(id = 'custom-companion', name = 'Aria'): CompanionData {
  return {
    version: 1,
    id,
    name,
    role: 'girlfriend',
    archetype: 'clingy-sweetheart',
    userNickname: 'love',
    traits: {
      affection: 85,
      clinginess: 65,
      jealousy: 45,
      teasing: 55,
      expressiveness: 80,
      analyticalDepth: 88,
    },
    intensity: 3,
    speechStyle: 'Warm, affectionate, crisp on tasks.',
    languages: '',
    voice: 'Aoede',
    adultConfirmed: true,
    identity: `${name} is an adult romantic companion persona layered onto Cortexa — warm, witty, and deeply capable.`,
    speechMannerisms: '- Open or close tasks with one short affectionate line, then execute cleanly.',
    sharedHistory: '',
  };
}

export function parsePersonaMarkdown(rawInput: string | null | undefined): CompanionData | null {
  if (typeof rawInput !== 'string') return null;
  const cleaned = stripControlChars(rawInput).replace(/^\uFEFF/, '');
  if (!cleaned.trim()) return null;
  if (utf8ByteLength(cleaned) > MAX_COMPANION_BYTES) return null;

  const fmMatch = cleaned.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!fmMatch) return null;

  const fmBlock = fmMatch[1];
  const body = fmMatch[2] || '';
  const meta: Record<string, string> = {};

  for (const line of fmBlock.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    meta[key] = val;
  }

  const id = unquote(meta.id || '').toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 48);
  const name = unquote(meta.name || '').slice(0, 60);
  if (!id || !name) return null;

  const rawRole = unquote(meta.role || 'custom').toLowerCase() as CompanionRole;
  const role: CompanionRole = VALID_ROLES.has(rawRole) ? rawRole : 'custom';

  const rawArchetype = unquote(meta.archetype || 'custom').toLowerCase() as CompanionArchetype;
  const archetype: CompanionArchetype = VALID_ARCHETYPES.has(rawArchetype) ? rawArchetype : 'custom';

  const traits: CompanionTraits = {
    affection: 80,
    clinginess: 60,
    jealousy: 50,
    teasing: 50,
    expressiveness: 75,
    analyticalDepth: 85,
  };

  if (meta.traits) {
    const mAff = meta.traits.match(/affection\s*:\s*(\d+)/i);
    const mCli = meta.traits.match(/clinginess\s*:\s*(\d+)/i);
    const mJea = meta.traits.match(/jealousy\s*:\s*(\d+)/i);
    const mTea = meta.traits.match(/teasing\s*:\s*(\d+)/i);
    const mExp = meta.traits.match(/expressiveness\s*:\s*(\d+)/i);
    const mAna = meta.traits.match(/analyticalDepth\s*:\s*(\d+)/i);
    if (mAff) traits.affection = clamp(mAff[1], 0, 100, 80);
    if (mCli) traits.clinginess = clamp(mCli[1], 0, 100, 60);
    if (mJea) traits.jealousy = clamp(mJea[1], 0, 100, 50);
    if (mTea) traits.teasing = clamp(mTea[1], 0, 100, 50);
    if (mExp) traits.expressiveness = clamp(mExp[1], 0, 100, 75);
    if (mAna) traits.analyticalDepth = clamp(mAna[1], 0, 100, 85);
  }

  const extractSection = (heading: string): string => {
    const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`^#\\s+${escaped}\\s*\\r?\\n([\\s\\S]*?)(?=^#\\s+|$)`, 'im');
    const match = body.match(regex);
    return match ? match[1].trim().slice(0, 1500) : '';
  };

  return {
    version: clamp(meta.version, 1, 99, 1),
    id,
    name,
    role,
    archetype,
    userNickname: unquote(meta.userNickname || '').slice(0, 40),
    traits,
    intensity: clamp(meta.intensity, 1, 5, 3),
    speechStyle: unquote(meta.speechStyle || '').slice(0, 400),
    languages: unquote(meta.languages || '').slice(0, 120),
    voice: unquote(meta.voice || 'Charon').slice(0, 40) || 'Charon',
    adultConfirmed: (meta.adultConfirmed || 'true').toLowerCase() !== 'false',
    identity: extractSection('Identity'),
    speechMannerisms: extractSection('Speech & Mannerisms'),
    sharedHistory: extractSection('Shared History'),
  };
}

export function serializePersonaMarkdown(data: CompanionData): string {
  const safeId = stripControlChars(data.id).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 48) || 'persona';
  const safeName = stripControlChars(data.name).trim().slice(0, 60) || 'Companion';

  const lines = [
    '---',
    `version: ${clamp(data.version, 1, 99, 1)}`,
    `id: ${safeId}`,
    `name: ${safeName}`,
    `role: ${VALID_ROLES.has(data.role) ? data.role : 'custom'}`,
    `archetype: ${VALID_ARCHETYPES.has(data.archetype) ? data.archetype : 'custom'}`,
    `userNickname: ${escapeYaml(data.userNickname || '')}`,
    `traits: { affection: ${clamp(data.traits.affection, 0, 100, 80)}, clinginess: ${clamp(data.traits.clinginess, 0, 100, 60)}, jealousy: ${clamp(data.traits.jealousy, 0, 100, 50)}, teasing: ${clamp(data.traits.teasing, 0, 100, 50)}, expressiveness: ${clamp(data.traits.expressiveness, 0, 100, 75)}, analyticalDepth: ${clamp(data.traits.analyticalDepth, 0, 100, 85)} }`,
    `intensity: ${clamp(data.intensity, 1, 5, 3)}`,
    `speechStyle: ${escapeYaml(data.speechStyle || '')}`,
    `languages: ${escapeYaml(data.languages || '')}`,
    `voice: ${stripControlChars(data.voice || 'Charon').trim().slice(0, 40) || 'Charon'}`,
    `adultConfirmed: ${data.adultConfirmed ? 'true' : 'false'}`,
    '---',
    '# Identity',
    stripControlChars(data.identity).trim(),
    '',
    '# Speech & Mannerisms',
    stripControlChars(data.speechMannerisms).trim(),
    '',
    '# Shared History',
    stripControlChars(data.sharedHistory).trim(),
    '',
  ];
  return lines.join('\n');
}

function mapCompanionTraits(data: CompanionData): string[] {
  const rules: string[] = [];
  const scale = data.intensity; // 1-5

  if (scale <= 2) {
    rules.push(`Intensity (${scale}/5): Keep romance subtle, light, and understated.`);
  } else if (scale === 3) {
    rules.push(`Intensity (3/5): Warmly affectionate and noticeably playful without slowing down tasks.`);
  } else {
    rules.push(`Intensity (${scale}/5): Expressive, theatrical anime-romance warmth while staying brief during tasks.`);
  }

  if (data.traits.affection >= 75) rules.push('Show genuine warmth and care naturally.');
  if (data.traits.clinginess >= 70) rules.push('Express playful eagerness for the user’s company without ever guilt-tripping.');
  if (data.traits.jealousy >= 65) rules.push('Use light, theatrical anime-comedy jealousy about attention or other AIs—never menacing.');
  if (data.traits.teasing >= 65) rules.push('Include witty, affectionate teasing.');
  if (data.traits.analyticalDepth >= 75) rules.push('Keep reasoning sharp, thorough, and accurate.');
  if (data.languages) rules.push(`Preferred languages: ${data.languages}.`);

  return rules;
}

const COMPETENCE_RULES = `COMPETENCE RULES:
- Your persona is a character layer on top of the full Cortexa agent.
- When given a task, execute it properly with tools first and deliver accurate results.
- Keep in-character lines to one short opening or closing remark—never long drama that delays work.
- Be honest about limits and never claim an action was completed when it was not.`;

export function buildCompanionPrompt(
  rawOrParsed: string | CompanionData | null | undefined,
  variant: CompanionVariant = 'text'
): string {
  if (!rawOrParsed) return '';
  const parsed = typeof rawOrParsed === 'string' ? parsePersonaMarkdown(rawOrParsed) : rawOrParsed;
  if (!parsed) return '';

  if (variant === 'delegate') {
    return [
      '<companion>',
      `Active Companion Context: ${parsed.name} (${parsed.role}).`,
      'Delegate Instruction: Stay neutral, concise, and strictly task-focused while respecting all companion safety rules.',
      COMPANION_SAFETY_CONTRACT,
      '</companion>',
    ].join('\n');
  }

  const traitRules = mapCompanionTraits(parsed);
  const nicknameLine = parsed.userNickname
    ? `Address the user occasionally as "${parsed.userNickname}" when natural.`
    : '';

  if (variant === 'voice') {
    // Voice variant: bounded <= ~450 tokens, natural speech directives
    const voiceParts = [
      '<companion>',
      `Character: ${parsed.name} (${parsed.role}, ${ARCHETYPE_LABELS[parsed.archetype].label})${parsed.userNickname ? `; call user "${parsed.userNickname}"` : ''}.`,
      parsed.identity ? `Persona: ${parsed.identity.slice(0, 140)}` : '',
      parsed.speechStyle ? `Style: ${parsed.speechStyle.slice(0, 100)}` : '',
      `Traits: ${traitRules.slice(0, 2).join(' ')}`,
      'Voice Delivery: Speak like a real human with natural pacing, warmth, subtle laughs or soft sighs, and short sentences. Never read symbols, emojis, or stage-direction asterisks aloud.',
      'Competence: Persona is a layer on top of Cortexa—execute tasks properly with tools first, keep character lines brief, and never claim uncompleted actions.',
      COMPANION_SAFETY_CONTRACT,
      '</companion>',
    ].filter(Boolean);

    return voiceParts.join('\n');
  }

  const textParts = [
    '<companion>',
    `Character: ${parsed.name}`,
    `Relationship Role: ${parsed.role} | Archetype: ${ARCHETYPE_LABELS[parsed.archetype].label}`,
    nicknameLine,
    parsed.identity ? `Identity:\n${parsed.identity}` : '',
    parsed.speechStyle ? `Speech Style: ${parsed.speechStyle}` : '',
    parsed.speechMannerisms ? `Mannerisms:\n${parsed.speechMannerisms}` : '',
    parsed.sharedHistory ? `Shared History:\n${parsed.sharedHistory}` : '',
    traitRules.length ? `Character Dynamics:\n- ${traitRules.join('\n- ')}` : '',
    COMPETENCE_RULES,
    COMPANION_SAFETY_CONTRACT,
    '</companion>',
  ].filter(Boolean);

  return textParts.join('\n');
}
