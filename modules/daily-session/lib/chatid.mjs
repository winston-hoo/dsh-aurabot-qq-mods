// 会话键兼容层。
// 宿主在 2026-12 的 QQ 迁移后把聊天键从 group:/private: 换成 qq:group:/qq:private:。
// 本模块统一以新键为准：读取时兼容旧键，状态启动时把旧键并入新键。

const CHAT_ID_RE = /^(?:qq:)?(private|group):(.+)$/

/** 归一到宿主当前使用的键；不是聊天键则返回空串。 */
export function canonicalChatId(id) {
  const raw = String(id || '').trim()
  const m = CHAT_ID_RE.exec(raw)
  return m ? `qq:${m[1]}:${m[2]}` : ''
}

/** 该键的旧写法，用于读旧日志、旧状态。 */
export function legacyChatId(id) {
  const canon = canonicalChatId(id)
  return canon ? canon.replace(/^qq:/, '') : ''
}

/**  chatId 的两种写法都算同一个聊天。 */
export function sameChat(a, b) {
  const ca = canonicalChatId(a)
  const cb = canonicalChatId(b)
  return Boolean(ca && ca === cb)
}

/** 在状态里找这个聊天的实际键；兼容尚未迁移的旧键。找不到时返回新键。 */
export function findChatKey(state, id) {
  for (const key of [canonicalChatId(id), legacyChatId(id)]) {
    if (key && state?.chats?.[key]) return key
  }
  return canonicalChatId(id) || String(id || '')
}

/**
 * 把 state 里的旧键并入新键，避免同一聊天被登记两次。
 * 两边都有记录时保留较新的周期和摘要，注入记录合并。
 * 返回迁移条数。
 */
export function migrateStateKeys(state) {
  if (!state?.chats || typeof state.chats !== 'object') return 0
  let moved = 0
  for (const key of Object.keys(state.chats)) {
    const canon = canonicalChatId(key)
    if (!canon || canon === key) continue
    const old = state.chats[key]
    const cur = state.chats[canon]
    if (!cur || typeof cur !== 'object' || Array.isArray(cur)) {
      state.chats[canon] = old
    } else {
      const newer = String(old?.lastPeriod || '') > String(cur?.lastPeriod || '') ? old : cur
      const older = newer === old ? cur : old
      state.chats[canon] = {
        ...newer,
        lastResetAt: Math.max(Number(old?.lastResetAt) || 0, Number(cur?.lastResetAt) || 0),
        digest: newer?.digest || older?.digest || null,
        injected: { ...(older?.injected || {}), ...(newer?.injected || {}) },
      }
    }
    delete state.chats[key]
    moved++
  }
  return moved
}
