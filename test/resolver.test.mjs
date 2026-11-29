import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { computeConfigHash, resolveEffectiveConfig } from '../core/resolver.mjs';
import { ensureDataStore, saveCard, savePair, setBindingScope } from '../core/store.mjs';

describe('core/resolver', () => {
  let tmpDir;
  let opts;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-soul-resolver-'));
    opts = { dataDir: tmpDir };
    ensureDataStore(opts);

    saveCard(
      'character',
      {
        id: 'luna',
        meta: { name: '露娜', defaultMode: 'companion', anchor: '露娜锚点' },
        body: '我是{{char}}，陪{{user}}写代码。',
      },
      opts,
    );
    saveCard(
      'character',
      {
        id: 'sora',
        meta: { name: '苍', defaultMode: 'immersive', anchor: '苍锚点' },
        body: '我是茶馆掌柜{{char}}。',
      },
      opts,
    );
    saveCard(
      'user',
      {
        id: 'traveler',
        meta: { name: '旅人' },
        body: '偏爱简洁设计。',
      },
      opts,
    );
    savePair('luna', 'traveler', '彼此互称搭档。', opts);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns inactive vanilla state when nothing is bound', () => {
    const res = resolveEffectiveConfig({ conversationId: 'c1', workspacePath: '/ws/a', opts });
    assert.equal(res.active, false);
    assert.equal(res.paused, false);
    assert.equal(res.hash, '');
    assert.equal(res.character, null);
    assert.equal(res.user, null);
    assert.equal(res.pair, null);
    assert.equal(res.mode, 'companion');
    assert.equal(res.source, 'none');
  });

  it('applies 3-tier inheritance: conversation > workspace > global', () => {
    setBindingScope({ scope: 'global', patch: { characterId: 'luna', userId: 'traveler' } }, opts);
    setBindingScope({ scope: 'workspace', workspacePath: '/ws/a/', patch: { characterId: 'sora' } }, opts);

    // Workspace overrides character, inherits user from global; mode falls back to sora.defaultMode ('immersive')
    const wsRes = resolveEffectiveConfig({ conversationId: 'c1', workspacePath: '/ws/a', opts });
    assert.equal(wsRes.active, true);
    assert.equal(wsRes.characterId, 'sora');
    assert.equal(wsRes.userId, 'traveler');
    assert.equal(wsRes.mode, 'immersive');
    assert.equal(wsRes.sources.character, 'workspace');
    assert.equal(wsRes.sources.user, 'global');
    assert.equal(wsRes.sources.mode, 'card');
    assert.equal(wsRes.source, 'workspace');
    assert.equal(wsRes.pair, null); // no sora__traveler pair

    // Conversation overrides character back to luna & loads pair luna__traveler
    setBindingScope({ scope: 'conversation', conversationId: 'c1', patch: { characterId: 'luna', mode: 'immersive' } }, opts);
    const convRes = resolveEffectiveConfig({ conversationId: 'c1', workspacePath: '/ws/a', opts });
    assert.equal(convRes.characterId, 'luna');
    assert.equal(convRes.userId, 'traveler');
    assert.equal(convRes.mode, 'immersive');
    assert.equal(convRes.sources.character, 'conversation');
    assert.equal(convRes.sources.mode, 'conversation');
    assert.equal(convRes.source, 'conversation');
    assert.equal(convRes.pair?.body, '彼此互称搭档。');
  });

  it('supports tri-state explicit null forcing vanilla even when parent scope binds cards', () => {
    setBindingScope({ scope: 'global', patch: { characterId: 'luna', userId: 'traveler' } }, opts);
    setBindingScope({ scope: 'conversation', conversationId: 'c-vanilla', patch: { characterId: null, userId: null } }, opts);

    const res = resolveEffectiveConfig({ conversationId: 'c-vanilla', workspacePath: '/ws/any', opts });
    assert.equal(res.active, false);
    assert.equal(res.characterId, null);
    assert.equal(res.userId, null);
    assert.equal(res.hash, '');
    assert.equal(res.sources.character, 'conversation');
  });

  it('degrades missing cards gracefully with warnings instead of throwing', () => {
    const bindings = {
      version: 1,
      global: { characterId: 'deleted-char', userId: 'traveler', mode: 'immersive' },
      workspaces: {},
      conversations: {},
      favorites: [],
    };
    const res = resolveEffectiveConfig({ conversationId: 'c1', bindings, opts });
    assert.equal(res.active, true); // user card still valid
    assert.equal(res.character, null);
    assert.equal(res.characterId, null);
    assert.equal(res.userId, 'traveler');
    // User-only mode MUST be fixed 'companion' even though bindings requested 'immersive'
    assert.equal(res.mode, 'companion');
    assert.equal(res.warnings.length, 1);
    assert.equal(res.warnings[0].code, 'MISSING_CHARACTER_CARD');

    // Both missing -> inactive
    const bothMissing = resolveEffectiveConfig({
      conversationId: 'c2',
      bindings: { ...bindings, global: { characterId: 'ghost-c', userId: 'ghost-u', mode: null } },
      opts,
    });
    assert.equal(bothMissing.active, false);
    assert.equal(bothMissing.hash, '');
    assert.equal(bothMissing.warnings.length, 2);
  });

  it('short-circuits paused conversations to active=false while retaining inherited UI metadata', () => {
    setBindingScope({ scope: 'global', patch: { characterId: 'luna', userId: 'traveler' } }, opts);
    setBindingScope({ scope: 'conversation', conversationId: 'c-paused', patch: { paused: true } }, opts);

    const res = resolveEffectiveConfig({ conversationId: 'c-paused', opts });
    assert.equal(res.active, false);
    assert.equal(res.paused, true);
    assert.equal(res.hash, '');
    // Inherited cards retained for Soul Studio status display
    assert.equal(res.character?.name, '露娜');
    assert.equal(res.user?.name, '旅人');
    assert.equal(res.pair?.body, '彼此互称搭档。');
    assert.equal(res.sources.character, 'global');
  });

  it('computes deterministic SHA-256 hash that responds to content/mode/memorySnapshotHash but ignores timestamps', () => {
    setBindingScope({ scope: 'global', patch: { characterId: 'luna', userId: 'traveler' } }, opts);
    const r1 = resolveEffectiveConfig({ conversationId: 'c1', opts });
    const r2 = resolveEffectiveConfig({ conversationId: 'c1', opts });
    assert.equal(r1.hash.length, 64);
    assert.equal(r1.hash, r2.hash);

    // Changing only card updatedAt / tagline / anchor does NOT change hash
    saveCard(
      'character',
      { id: 'luna', meta: { name: '露娜', tagline: 'New tagline', anchor: 'New anchor' }, body: '我是{{char}}，陪{{user}}写代码。' },
      opts,
    );
    const r3 = resolveEffectiveConfig({ conversationId: 'c1', opts });
    assert.equal(r3.hash, r1.hash);

    // Changing body changes hash
    saveCard('character', { id: 'luna', meta: { name: '露娜' }, body: '全新正文内容。' }, opts);
    const r4 = resolveEffectiveConfig({ conversationId: 'c1', opts });
    assert.notEqual(r4.hash, r1.hash);

    // Changing memorySnapshotHash changes hash
    const r5 = resolveEffectiveConfig({ conversationId: 'c1', memorySnapshotHash: 'mem-v2', opts });
    assert.notEqual(r5.hash, r4.hash);

    // Direct computeConfigHash on inactive returns ''
    assert.equal(computeConfigHash({ active: false }), '');
  });
});
