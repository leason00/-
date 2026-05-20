import { pinyin } from 'pinyin-pro'

/**
 * 将字符串转为拼音首字母序列（仅对中文字符转换）
 * 例: '快手监控' → 'ksjk'
 */
function toPinyinInitials (str) {
  if (!str) return ''
  return pinyin(str, { pattern: 'first', toneType: 'none' }).replace(/\s+/g, '').toLowerCase()
}

/**
 * 将字符串转为全拼（仅对中文字符转换）
 * 例: '快手监控' → 'kuaishoujiankong'
 */
function toPinyinFull (str) {
  if (!str) return ''
  return pinyin(str, { pattern: 'pinyin', toneType: 'none', type: 'array' })
    .map(p => p.toLowerCase())
    .join('')
}

/**
 * 判断 keyword 是否模糊匹配 text（支持拼音首字母、全拼、原文匹配）
 * - 'ks' 匹配 '快手'（首字母 ks）
 * - 'kuaish' 匹配 '快手'（全拼前缀）
 * - '快' 匹配 '快手'（原文）
 */
export function pinyinMatch (text, keyword) {
  if (!keyword) return true
  if (!text) return false

  const lowerText = text.toLowerCase()
  const lowerKw = keyword.toLowerCase()

  if (lowerText.includes(lowerKw)) return true

  const initials = toPinyinInitials(text)
  if (initials.includes(lowerKw)) return true

  const fullPinyin = toPinyinFull(text)
  if (fullPinyin.includes(lowerKw)) return true

  return false
}

/**
 * 多关键词搜索：keyword 按空白拆分后，每个子关键词都需匹配
 */
export function pinyinSearch (text, keyword) {
  if (!keyword?.trim()) return true
  const keywords = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return keywords.every(kw => pinyinMatch(text, kw))
}