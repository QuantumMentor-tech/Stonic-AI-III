import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSoulPrompt,
  DEFAULT_SOUL_DATA,
  MAX_SOUL_BYTES,
  parseSoulMarkdown,
  serializeSoulMarkdown,
  SOUL_PRESETS,
  SOUL_SAFETY_REMINDER,
  type SoulPresetId,
} from './buildSoulPrompt';

test('returns empty string for missing, corrupt, or disabled SOUL.md', () => {
  assert.equal(buildSoulPrompt(null, 'text'), '');
  assert.equal(buildSoulPrompt(undefined, 'voice'), '');
  assert.equal(buildSoulPrompt('not valid frontmatter', 'text'), '');

  const disabled = serializeSoulMarkdown({ ...DEFAULT_SOUL_DATA, enabled: false });
  assert.equal(buildSoulPrompt(disabled, 'text'), '');
  assert.equal(buildSoulPrompt(disabled, 'voice'), '');
  assert.equal(buildSoulPrompt(disabled, 'delegate'), '');
});

test('rejects SOUL.md exceeding 8 KB size cap', () => {
  const oversized = serializeSoulMarkdown({
    ...DEFAULT_SOUL_DATA,
    customInstructions: 'A'.repeat(MAX_SOUL_BYTES + 200),
  });
  assert.equal(parseSoulMarkdown(oversized), null);
  assert.equal(buildSoulPrompt(oversized, 'text'), '');
});

test('builds all presets and includes mandatory safety reminder', () => {
  for (const preset of Object.keys(SOUL_PRESETS) as SoulPresetId[]) {
    const raw = serializeSoulMarkdown({
      ...DEFAULT_SOUL_DATA,
      preset,
      traits: SOUL_PRESETS[preset].traits,
    });
    const textPrompt = buildSoulPrompt(raw, 'text');
    const voicePrompt = buildSoulPrompt(raw, 'voice');
    const delegatePrompt = buildSoulPrompt(raw, 'delegate');

    assert.ok(textPrompt.includes('<soul>') && textPrompt.includes('</soul>'));
    assert.ok(textPrompt.includes(SOUL_SAFETY_REMINDER));
    assert.ok(voicePrompt.includes(SOUL_SAFETY_REMINDER));
    assert.ok(delegatePrompt.includes(SOUL_SAFETY_REMINDER));
  }
});

test('enforces voice and delegate size bounds and supports companion slot', () => {
  const verboseSoul = serializeSoulMarkdown({
    ...DEFAULT_SOUL_DATA,
    customInstructions: 'Follow careful formatting. '.repeat(120),
  });
  const voice = buildSoulPrompt(verboseSoul, 'voice');
  const delegate = buildSoulPrompt(verboseSoul, 'delegate');

  // ~350 tokens ≈ <= 1400 chars, ~120 tokens ≈ <= 480 chars
  assert.ok(voice.length <= 1350, `voice too long: ${voice.length}`);
  assert.ok(delegate.length <= 480, `delegate too long: ${delegate.length}`);

  const withCompanion = buildSoulPrompt(
    serializeSoulMarkdown(DEFAULT_SOUL_DATA),
    'text',
    '<companion>\nRole: custom\n</companion>'
  );
  assert.ok(withCompanion.includes('</soul>\n<companion>'));
});

test('maps verbosity < 30 deterministically to 1-2 sentence rule', () => {
  const concise = serializeSoulMarkdown({
    ...DEFAULT_SOUL_DATA,
    traits: { ...DEFAULT_SOUL_DATA.traits, verbosity: 15 },
  });
  const out = buildSoulPrompt(concise, 'text');
  assert.ok(out.includes('Keep replies to one or two sentences.'));
});
