export const MESSAGES = {
  'zh-CN': {
    // General & Branding
    'app.title': 'Soul Studio',
    'app.brand': 'agy-soul',
    'app.vanilla': '原版',
    'app.defaultCharName': '助手',
    'app.defaultUserName': '你',

    // Modes
    'mode.companion': '伴生',
    'mode.companion.full': '伴生工作模式',
    'mode.immersive': '沉浸',
    'mode.immersive.full': '沉浸扮演模式',

    // Scopes & Sources
    'scope.conversation': '当前对话',
    'scope.workspace': '当前项目',
    'scope.global': '全局默认',
    'source.conversation': '本对话',
    'source.workspace': '继承项目',
    'source.global': '继承全局',
    'source.none': '原版',

    // Controls & Status
    'status.paused': '已暂停（{pair}）',
    'status.active': '已激活',
    'status.vanilla': '未激活（原版 AGY）',
    'action.pause': '暂停',
    'action.resume': '恢复',
    'action.reanchor': '巩固灵魂',
    'action.inherit': '继承上级',
    'action.none': '无卡原版',
    'action.save': '保存',
    'action.delete': '删除',
    'action.clone': '克隆',
    'action.create': '新建',
    'action.preview': '预览灵魂包',

    // Tabs
    'tab.stage': '装配',
    'tab.library': '卡片库',
    'tab.journal': '记忆手账',
    'tab.settings': '设置',

    // Chat badges (metadata.user_markdown)
    'badge.full.init': '✨ **agy-soul** · {pair}（{mode}）· 已激活{extra}',
    'badge.full.switch': '✨ **agy-soul** · {pair}（{mode}）· 已切换{extra}',
    'badge.full.compact': '✨ **agy-soul** · {pair}（{mode}）· 压缩后已重注{extra}',
    'badge.full.reanchor': '✨ **agy-soul** · {pair}（{mode}）· 已巩固灵魂{extra}',
    'badge.full.memorySuffix': ' · 含灵魂记忆',
    'badge.clear.default': '🫧 **agy-soul** · 已切换为原版助手',
    'badge.clear.paused': '🫧 **agy-soul** · 已暂停扮演（OOC），回归原版助手',
    'badge.anchor': '⚓ **agy-soul** · {pair} · 已补注轻锚点{extra}',
    'badge.anchor.reunionSuffix': ' · 久别重逢',
    'badge.reunion': '🕰️ **agy-soul** · {pair} · 久别重逢{gap}',
    'badge.flashback': '💭 **agy-soul** · {pair} · 闪回一段旧回忆{count}',

    // Budget levels
    'budget.green': '清爽',
    'budget.yellow': '适中',
    'budget.orange': '偏长',

    // Warnings & Errors
    'warn.missingCharacter': '找不到模型人格卡 "{id}"，已自动降级为无卡。',
    'warn.missingUser': '找不到用户人格卡 "{id}"，已自动降级为无卡。',
    'error.invalidId': '无效的卡片 ID：{id}',
    'error.cardNotFound': '找不到指定卡片：{id}',
    'error.favoritesLimit': '常用搭配最多收藏 {max} 组。',
    'error.avatarTooLarge': '头像文件超过 2MB 上限。',
    'error.avatarInvalid': '仅支持安全的 PNG、JPEG、WebP 或无脚本 SVG 图片。',
  },
};

/**
 * Return the dictionary object for a language (falling back to zh-CN).
 *
 * @param {string} [lang='zh-CN']
 * @returns {Record<string, string>}
 */
export function getDictionary(lang = 'zh-CN') {
  return MESSAGES[lang] ?? MESSAGES['zh-CN'];
}

/**
 * Translate a message key and substitute `{var}` placeholders.
 *
 * @param {string} key
 * @param {Record<string, string | number | null | undefined>} [vars={}]
 * @param {string} [lang='zh-CN']
 * @returns {string}
 */
export function t(key, vars = {}, lang = 'zh-CN') {
  const dict = MESSAGES[lang] ?? MESSAGES['zh-CN'];
  const template = dict[key] ?? MESSAGES['zh-CN'][key] ?? key;
  if (!vars || typeof vars !== 'object') return template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, name) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) return match;
    const val = vars[name];
    return val === null || val === undefined ? '' : String(val);
  });
}
