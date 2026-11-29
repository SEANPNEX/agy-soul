const WEEKDAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/**
 * Coerce a Date, ISO string, or epoch millisecond number into a valid Date (or null).
 *
 * @param {Date | string | number | null | undefined} input
 * @returns {Date | null}
 */
function toDate(input) {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'string' || typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Map a local hour (0-23) to one of the 7 Chinese time bands per PLAN.md §4.2:
 *   深夜 00-05 | 清晨 05-08 | 上午 08-12 | 中午 12-14 | 下午 14-18 | 傍晚 18-20 | 夜晚 20-24
 *
 * @param {number} hour
 * @returns {string}
 */
export function getTimePeriod(hour) {
  const n = Number(hour);
  const h = Number.isFinite(n) ? ((Math.floor(n) % 24) + 24) % 24 : 0;
  if (h < 5) return '深夜';
  if (h < 8) return '清晨';
  if (h < 12) return '上午';
  if (h < 14) return '中午';
  if (h < 18) return '下午';
  if (h < 20) return '傍晚';
  return '夜晚';
}

/**
 * Format a Date into compact local Chinese time: e.g. `周日 01:35（深夜）`.
 *
 * @param {Date | string | number} [now=new Date()]
 * @returns {string}
 */
export function formatLocalTime(now = new Date()) {
  const d = toDate(now) ?? new Date();
  const weekday = WEEKDAYS_ZH[d.getDay()];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const period = getTimePeriod(d.getHours());
  return `${weekday} ${hh}:${mm}（${period}）`;
}

/**
 * Format an elapsed duration in minutes as a natural Chinese phrase.
 *
 * @param {number} gapMinutes
 * @returns {string}
 */
export function formatGapLabel(gapMinutes) {
  if (!Number.isFinite(gapMinutes) || gapMinutes < 1) return '';
  const minsTotal = Math.floor(gapMinutes);
  if (minsTotal < 60) {
    return `约 ${minsTotal} 分钟`;
  }
  if (minsTotal < 24 * 60) {
    const hours = Math.floor(minsTotal / 60);
    const remMins = minsTotal % 60;
    if (remMins < 10) return `约 ${hours} 小时`;
    return `约 ${hours} 小时 ${remMins} 分钟`;
  }
  if (minsTotal < 7 * 24 * 60) {
    const days = Math.floor(minsTotal / (24 * 60));
    const remHours = Math.floor((minsTotal % (24 * 60)) / 60);
    if (remHours === 0) return `约 ${days} 天`;
    return `约 ${days} 天 ${remHours} 小时`;
  }
  const days = Math.round(minsTotal / (24 * 60));
  return `约 ${days} 天`;
}

/**
 * Evaluate whether enough silence has passed since lastInteractionAt to trigger a reunion whisper.
 * Rule: isReunion = gapMinutes >= reunionGapMinutes || (crossedDay && gapMinutes >= 120)
 *
 * @param {{ now?: Date | string | number, lastInteractionAt?: Date | string | number | null, reunionGapMinutes?: number }} [params]
 * @returns {{ isReunion: boolean, gapMinutes: number, crossedDay: boolean, gapLabel: string }}
 */
export function evaluateReunion({ now = new Date(), lastInteractionAt = null, reunionGapMinutes = 240 } = {}) {
  if (!lastInteractionAt) {
    return { isReunion: false, gapMinutes: 0, crossedDay: false, gapLabel: '' };
  }

  const nowDate = toDate(now);
  const lastDate = toDate(lastInteractionAt);
  if (!nowDate || !lastDate) {
    return { isReunion: false, gapMinutes: 0, crossedDay: false, gapLabel: '' };
  }

  const diffMs = nowDate.getTime() - lastDate.getTime();
  if (diffMs <= 0) {
    return { isReunion: false, gapMinutes: 0, crossedDay: false, gapLabel: '' };
  }

  const gapMinutes = Math.floor(diffMs / 60000);
  const crossedDay =
    nowDate.getFullYear() !== lastDate.getFullYear() ||
    nowDate.getMonth() !== lastDate.getMonth() ||
    nowDate.getDate() !== lastDate.getDate();

  const thresholdNum = Number(reunionGapMinutes);
  const threshold = Number.isFinite(thresholdNum) && thresholdNum > 0 ? thresholdNum : 240;
  const isReunion = gapMinutes >= threshold || (crossedDay && gapMinutes >= 120);

  return {
    isReunion,
    gapMinutes,
    crossedDay,
    gapLabel: formatGapLabel(gapMinutes),
  };
}

/**
 * Build the 1-line `<context_time>` block appended to full soul prompt compilations.
 *
 * @param {{ now?: Date | string | number, lastInteractionAt?: Date | string | number | null, reunionGapMinutes?: number }} [params]
 * @returns {string}
 */
export function buildContextTimeBlock({ now = new Date(), lastInteractionAt = null, reunionGapMinutes = 240 } = {}) {
  const timeStr = formatLocalTime(now);
  const reunion = evaluateReunion({ now, lastInteractionAt, reunionGapMinutes });

  let detail = `当前本地时间：${timeStr}`;
  if (reunion.isReunion && reunion.gapLabel) {
    detail += `；距上次交流已过${reunion.gapLabel}${reunion.crossedDay ? '（已跨日）' : ''}`;
  }
  return `<context_time>${detail}。仅在自然契合语境时轻描淡写体现时间感，切勿机械报时。</context_time>`;
}

/**
 * Build a lightweight 1-line reunion whisper for steady-state turns after a long absence.
 * Returns empty string if reunion conditions are not met.
 *
 * @param {{ now?: Date | string | number, lastInteractionAt?: Date | string | number | null, reunionGapMinutes?: number }} [params]
 * @returns {string}
 */
export function buildReunionWhisper({ now = new Date(), lastInteractionAt = null, reunionGapMinutes = 240 } = {}) {
  const reunion = evaluateReunion({ now, lastInteractionAt, reunionGapMinutes });
  if (!reunion.isReunion) return '';

  const timeStr = formatLocalTime(now);
  const crossNote = reunion.crossedDay ? '（已跨日）' : '';
  return `<context_time>当前本地时间：${timeStr}；距上次交流已过${reunion.gapLabel}${crossNote}。如语境自然，可用角色口吻轻描淡写寒暄一句，切勿生硬报时。</context_time>`;
}
