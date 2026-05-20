const DB_KEY = 'jump_url_mappings'
const MAX_RESULTS = 10

console.log('[jump] preload services.js loaded')

// 拼音匹配：preload 运行在 Node.js 环境，使用 require
let pinyinFn = null
try {
  const pinyinPro = require('pinyin-pro')
  pinyinFn = pinyinPro.pinyin
} catch (e) {
  console.warn('[jump] pinyin-pro not available in preload, fallback to text-only search')
}

function toPinyinInitials (str) {
  if (!str || !pinyinFn) return ''
  return pinyinFn(str, { pattern: 'first', toneType: 'none' }).replace(/\s+/g, '').toLowerCase()
}

function toPinyinFull (str) {
  if (!str || !pinyinFn) return ''
  return pinyinFn(str, { pattern: 'pinyin', toneType: 'none', type: 'array' })
    .map(p => p.toLowerCase())
    .join('')
}

function pinyinMatch (text, keyword) {
  if (!keyword) return true
  if (!text) return false
  const lowerText = text.toLowerCase()
  const lowerKw = keyword.toLowerCase()

  if (lowerText.includes(lowerKw)) return true

  const initials = toPinyinInitials(text)
  if (initials && initials.includes(lowerKw)) return true

  const fullPinyin = toPinyinFull(text)
  if (fullPinyin && fullPinyin.includes(lowerKw)) return true

  return false
}

function pinyinSearch (text, keyword) {
  if (!keyword?.trim()) return true
  const keywords = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return keywords.every(kw => pinyinMatch(text, kw))
}

function filterMappings (mappings, rawKeyword) {
  // 去除 / 或 、 前缀（regex 匹配 "/xxx" 或 "、xxx" 格式，payload 会包含完整输入）
  let kw = (rawKeyword || '').trim()
  if (/^[\/、]/.test(kw)) {
    kw = kw.substring(1).trim()
  }

  // 按创建时间倒序排列
  const sorted = [...mappings].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))

  if (!kw) return sorted.slice(0, MAX_RESULTS)

  return sorted.filter(m => {
    const text = `${m.name} ${m.url} ${m.tags?.join(' ') || ''}`
    return pinyinSearch(text, kw)
  }).slice(0, MAX_RESULTS)
}

function hasQueryPlaceholder (url) {
  return url && url.includes('{query}')
}

// 打开 URL：如果含 {query} 则存入全局变量并进入插件，否则直接打开
function openUrlOrPrompt (url, name) {
  if (!url) return
  if (hasQueryPlaceholder(url)) {
    console.log('[jump] URL contains {query}, redirecting to plugin for input, url=%s, name=%s', url, name)
    window._jumpPendingQuery = { url, name: name || '' }
    window.utools.redirect('链接跳转')
    return
  }
  console.log('[jump] opening url: %s', url)
  window.utools.shellOpenExternal(url)
  window.utools.hideMainWindow()
  window.utools.outPlugin()
}

// 通过 window 对象向渲染进程注入 nodejs 能力和数据服务
window.services = {
  loadMappings () {
    try {
      const data = window.utools.dbStorage.getItem(DB_KEY)
      console.log('[jump] loadMappings from dbStorage, key=%s, data=%s', DB_KEY, JSON.stringify(data))
      const result = Array.isArray(data) ? data : []
      console.log('[jump] loadMappings result count=%d', result.length)
      return result
    } catch (e) {
      console.error('[jump] loadMappings error:', e)
      return []
    }
  },
  saveMappings (data) {
    try {
      console.log('[jump] saveMappings to dbStorage, key=%s, count=%d', DB_KEY, data.length)
      window.utools.dbStorage.setItem(DB_KEY, data)
      console.log('[jump] saveMappings done')
    } catch (e) {
      console.error('[jump] saveMappings error:', e)
    }
  },
  writeFile (filePath, content) {
    try {
      const fs = require('fs')
      fs.writeFileSync(filePath, content, 'utf-8')
      console.log('[jump] writeFile done, path=%s', filePath)
      return true
    } catch (e) {
      console.error('[jump] writeFile error:', e)
      return false
    }
  }
}

// uTools 功能指令导出（list 模式：进入插件后搜索）
window.exports = {
  jump: {
    mode: 'list',
    args: {
      search (action, keyword, callbackSetList) {
        console.log('[jump] search called, action=%s, keyword="%s"', JSON.stringify(action), keyword)
        try {
          const mappings = window.services.loadMappings()
          if (!mappings.length) {
            console.log('[jump] no mappings found, showing empty hint')
            callbackSetList([
              {
                title: '暂无配置，请输入「配置跳转」添加映射',
                description: '点击打开管理页面',
                _action: 'manage'
              }
            ])
            return
          }

          const filtered = filterMappings(mappings, keyword)
          console.log('[jump] filtered result count=%d', filtered.length)

          if (!filtered.length) {
            callbackSetList([
              {
                title: '未找到匹配项',
                description: '尝试其他关键词'
              }
            ])
            return
          }

          const list = filtered.map(item => ({
            title: item.name,
            description: item.url,
            url: item.url,
            _name: item.name,
            _tags: item.tags
          }))
          console.log('[jump] callbackSetList with %d items', list.length)
          callbackSetList(list)
        } catch (e) {
          console.error('[jump] search error:', e)
          callbackSetList([
            {
              title: '搜索出错: ' + e.message,
              description: '请检查配置或重新进入插件'
            }
          ])
        }
      },
      select (action, itemData) {
        console.log('[jump] select called, itemData=%s', JSON.stringify(itemData))
        try {
          if (itemData._action === 'manage') {
            console.log('[jump] redirecting to manage page')
            window.utools.redirect('配置跳转')
            return
          }
          if (itemData.url) {
            openUrlOrPrompt(itemData.url, itemData._name || itemData.title)
          } else {
            console.log('[jump] select called but no url in itemData, skipping')
          }
        } catch (e) {
          console.error('[jump] select error:', e)
          window.utools.showNotification('操作失败: ' + e.message)
        }
      }
    }
  }
}

// 主搜索框推送：输入 "/xxx" 或 "、xxx" 时直接在搜索框显示卡片，点击直接打开网址
if (window.utools && window.utools.onMainPush) {
  window.utools.onMainPush(
    function callback (action) {
      console.log('[jump] onMainPush callback, action=%s', JSON.stringify(action))
      try {
        // regex 匹配时 payload 为用户输入的完整文本，如 "/grafana"
        const payload = typeof action.payload === 'string' ? action.payload : ''
        const mappings = window.services.loadMappings()
        if (!mappings.length) return []

        const filtered = filterMappings(mappings, payload)
        console.log('[jump] onMainPush filtered=%d', filtered.length)

        return filtered.map(item => {
          const tagStr = item.tags && item.tags.length ? ` [${item.tags.join('][')}]` : ''
          return {
            icon: 'logo.png',
            title: item.name + tagStr,
            text: item.name + tagStr + ' ' + item.url,
            url: item.url,
            _name: item.name
          }
        })
      } catch (e) {
        console.error('[jump] onMainPush callback error:', e)
        return []
      }
    },
    function onSelect (action) {
      console.log('[jump] onMainPush select, action=%s', JSON.stringify(action))
      try {
        const url = action.option && action.option.url
        const name = action.option && action.option._name || ''
        if (url) {
          openUrlOrPrompt(url, name)
          // 含 {query} 时 openUrlOrPrompt 会 redirect 进插件，不返回 true
          // 不含 {query} 时已直接打开，也不需要进入插件
          return
        }
        return true
      } catch (e) {
        console.error('[jump] onMainPush select error:', e)
        return true
      }
    }
  )
}