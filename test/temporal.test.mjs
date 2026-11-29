import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildContextTimeBlock,
  buildReunionWhisper,
  evaluateReunion,
  formatGapLabel,
  formatLocalTime,
  getTimePeriod,
} from '../core/temporal.mjs';

describe('core/temporal', () => {
  it('maps all 24 hours to the exact 7 Chinese time bands', () => {
    const expected = [
      '深夜', '深夜', '深夜', '深夜', '深夜', // 0..4
      '清晨', '清晨', '清晨',                 // 5..7
      '上午', '上午', '上午', '上午',         // 8..11
      '中午', '中午',                         // 12..13
      '下午', '下午', '下午', '下午',         // 14..17
      '傍晚', '傍晚',                         // 18..19
      '夜晚', '夜晚', '夜晚', '夜晚',         // 20..23
    ];
    for (let h = 0; h < 24; h += 1) {
      assert.equal(getTimePeriod(h), expected[h], `hour ${h}`);
    }
    assert.equal(getTimePeriod(24), '深夜');
    assert.equal(getTimePeriod(-1), '夜晚');
  });

  it('formats local time with Chinese weekday, padded HH:MM, and period', () => {
    // Construct local Date: Sunday 2026-11-29 01:35
    const d = new Date(2026, 10, 29, 1, 35, 0);
    assert.equal(formatLocalTime(d), '周日 01:35（深夜）');

    const d2 = new Date(2026, 10, 30, 18, 5, 0);
    assert.equal(formatLocalTime(d2), '周一 18:05（傍晚）');
  });

  it('evaluates reunion threshold for same-day and cross-day boundaries accurately', () => {
    // No lastInteractionAt -> not reunion
    assert.equal(evaluateReunion({ now: new Date(2026, 10, 29, 10, 0), lastInteractionAt: null }).isReunion, false);

    // Future lastInteractionAt (clock skew) -> not reunion
    assert.equal(
      evaluateReunion({ now: new Date(2026, 10, 29, 10, 0), lastInteractionAt: new Date(2026, 10, 29, 11, 0) }).isReunion,
      false,
    );

    // Same day, 239 minutes (< 240) -> false
    const rShort = evaluateReunion({
      now: new Date(2026, 10, 29, 14, 59),
      lastInteractionAt: new Date(2026, 10, 29, 11, 0),
      reunionGapMinutes: 240,
    });
    assert.equal(rShort.isReunion, false);
    assert.equal(rShort.crossedDay, false);
    assert.equal(rShort.gapMinutes, 239);

    // Same day, exactly 240 minutes (>= 240) -> true
    const rExact = evaluateReunion({
      now: new Date(2026, 10, 29, 15, 0),
      lastInteractionAt: new Date(2026, 10, 29, 11, 0),
      reunionGapMinutes: 240,
    });
    assert.equal(rExact.isReunion, true);
    assert.equal(rExact.gapMinutes, 240);
    assert.equal(rExact.gapLabel, '约 4 小时');

    // Crossed day, 119 minutes (23:01 -> 01:00 next day) -> false
    const rCrossShort = evaluateReunion({
      now: new Date(2026, 10, 30, 1, 0),
      lastInteractionAt: new Date(2026, 10, 29, 23, 1),
      reunionGapMinutes: 240,
    });
    assert.equal(rCrossShort.crossedDay, true);
    assert.equal(rCrossShort.isReunion, false);

    // Crossed day, 120 minutes (23:00 -> 01:00 next day) -> true despite < 240
    const rCrossExact = evaluateReunion({
      now: new Date(2026, 10, 30, 1, 0),
      lastInteractionAt: new Date(2026, 10, 29, 23, 0),
      reunionGapMinutes: 240,
    });
    assert.equal(rCrossExact.crossedDay, true);
    assert.equal(rCrossExact.isReunion, true);
    assert.equal(rCrossExact.gapMinutes, 120);
  });

  it('formats gap labels and generates context_time blocks and reunion whispers', () => {
    assert.equal(formatGapLabel(45), '约 45 分钟');
    assert.equal(formatGapLabel(150), '约 2 小时 30 分钟');
    assert.equal(formatGapLabel(48 * 60), '约 2 天');

    const now = new Date(2026, 10, 29, 21, 10);
    const recent = new Date(2026, 10, 29, 20, 30);
    const old = new Date(2026, 10, 28, 20, 0);

    const blockRecent = buildContextTimeBlock({ now, lastInteractionAt: recent });
    assert.ok(blockRecent.startsWith('<context_time>'));
    assert.ok(blockRecent.includes('周日 21:10（夜晚）'));
    assert.ok(blockRecent.includes('切勿机械报时'));
    assert.equal(blockRecent.includes('距上次交流'), false);

    const blockOld = buildContextTimeBlock({ now, lastInteractionAt: old });
    assert.ok(blockOld.includes('距上次交流已过'));
    assert.ok(blockOld.includes('已跨日'));

    assert.equal(buildReunionWhisper({ now, lastInteractionAt: recent }), '');
    const whisper = buildReunionWhisper({ now, lastInteractionAt: old });
    assert.ok(whisper.startsWith('<context_time>'));
    assert.ok(whisper.includes('距上次交流已过'));
    assert.equal(whisper.includes('\n'), false);
  });
});
