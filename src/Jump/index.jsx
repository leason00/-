import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { pinyinSearch } from '../utils/pinyinMatch'
import './index.css'

const DB_KEY = 'jump_url_mappings'
const MAX_RESULTS = 10

function loadMappings () {
  try {
    const data = window.utools?.dbStorage?.getItem(DB_KEY)
    return Array.isArray(data) ? data : []
  } catch (e) {
    console.error('[jump] loadMappings error:', e)
    return []
  }
}

export default function Jump () {
  const [keyword, setKeyword] = useState('')
  const [mappings] = useState(loadMappings)
  const [selectedIdx, setSelectedIdx] = useState(0)
  // {query} 替换模式：pendingUrl 为待替换的 URL 模板，queryValue 为用户输入的替换值
  const [pendingUrl, setPendingUrl] = useState(null)
  const [pendingName, setPendingName] = useState('')
  const [queryValue, setQueryValue] = useState('')
  const listRef = useRef(null)
  const subInputHandlerRef = useRef(null)

  const filtered = useMemo(() => {
    const sorted = [...mappings].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    if (!keyword.trim()) return sorted.slice(0, MAX_RESULTS)
    return sorted.filter(m => {
      const text = `${m.name} ${m.url} ${m.tags?.join(' ') || ''}`
      return pinyinSearch(text, keyword)
    }).slice(0, MAX_RESULTS)
  }, [mappings, keyword])

  // 实时替换后的完整 URL
  const resolvedUrl = useMemo(() => {
    if (!pendingUrl || !queryValue.trim()) return null
    return pendingUrl.replace(/\{query\}/g, encodeURIComponent(queryValue.trim()))
  }, [pendingUrl, queryValue])

  useEffect(() => {
    setSelectedIdx(0)
  }, [keyword, pendingUrl])

  const subInputCallback = useCallback(({ text }) => {
    if (subInputHandlerRef.current) {
      subInputHandlerRef.current(text)
    } else {
      setKeyword(text)
    }
  }, [])

  useEffect(() => {
    window.utools.setSubInput(subInputCallback, '输入关键词搜索...')
  }, [subInputCallback])

  const exitQueryMode = useCallback(() => {
    setPendingUrl(null)
    setPendingName('')
    setQueryValue('')
    subInputHandlerRef.current = null
    window.utools.setSubInput(subInputCallback, '输入关键词搜索...')
  }, [subInputCallback])

  const enterQueryMode = useCallback((url, name) => {
    setPendingUrl(url)
    setPendingName(name || '')
    setQueryValue('')
    subInputHandlerRef.current = (text) => {
      setQueryValue(text)
    }
    window.utools.setSubInput(subInputCallback, '请输入替换参数，回车打开链接')
    window.utools.setSubInputValue('')
  }, [subInputCallback])

  // 处理从主搜索框带 {query} 跳转进来的场景
  useEffect(() => {
    const pending = window._jumpPendingQuery
    if (pending) {
      window._jumpPendingQuery = null
      enterQueryMode(pending.url, pending.name)
    }
  }, [enterQueryMode])

  const openUrl = useCallback((url) => {
    if (!url) return
    if (url.includes('{query}')) {
      // 找到对应名称
      const item = mappings.find(m => m.url === url)
      enterQueryMode(url, item?.name || '')
      return
    }
    window.utools?.shellOpenExternal(url)
    window.utools?.outPlugin()
  }, [enterQueryMode])

  useEffect(() => {
    const handleKey = (e) => {
      if (pendingUrl) {
        if (e.key === 'Enter') {
          e.preventDefault()
          if (!resolvedUrl) return
          const url = resolvedUrl
          exitQueryMode()
          window.utools?.shellOpenExternal(url)
          window.utools?.outPlugin()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          exitQueryMode()
        }
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIdx(i => Math.min(i + 1, filtered.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIdx(i => Math.max(i - 1, 0))
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault()
        openUrl(filtered[selectedIdx].url)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [filtered, selectedIdx, openUrl, pendingUrl, resolvedUrl, exitQueryMode])

  useEffect(() => {
    const el = listRef.current?.children[selectedIdx]
    el?.scrollIntoView({ block: 'nearest' })
  }, [selectedIdx])

  if (mappings.length === 0) {
    return (
      <div className='jump-empty'>
        <div className='jump-empty-icon'>📋</div>
        <div>暂无配置，请输入「配置跳转」添加名称-地址映射</div>
      </div>
    )
  }

  // {query} 替换模式：实时展示替换结果
  if (pendingUrl) {
    return (
      <div className='jump-list'>
        <div
          className={`jump-item${resolvedUrl ? ' active' : ''}`}
          onClick={() => {
            if (!resolvedUrl) return
            const url = resolvedUrl
            exitQueryMode()
            window.utools?.shellOpenExternal(url)
            window.utools?.outPlugin()
          }}
        >
          <div className='jump-item-name'>
            {pendingName || '链接跳转'}
            <span className='jump-tag query-tag'>动态参数</span>
          </div>
          <div className='jump-item-url'>
            {resolvedUrl
              ? <span className='jump-url-resolved'>{resolvedUrl}</span>
              : <span className='jump-url-placeholder'>{pendingUrl}</span>
            }
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className='jump-list' ref={listRef}>
      {filtered.length === 0
        ? <div className='jump-empty'>未找到匹配项</div>
        : filtered.map((item, idx) => (
          <div
            key={item.createdAt + item.url}
            className={`jump-item${idx === selectedIdx ? ' active' : ''}`}
            onClick={() => openUrl(item.url)}
            onMouseEnter={() => setSelectedIdx(idx)}
          >
            <div className='jump-item-name'>
              {item.name}
              {item.url.includes('{query}') && <span className='jump-tag query-tag'>动态参数</span>}
            </div>
            <div className='jump-item-url'>{item.url}</div>
            {item.tags?.length > 0 && (
              <div className='jump-item-tags'>
                {item.tags.map((t, i) => <span key={i} className='jump-tag'>{t}</span>)}
              </div>
            )}
          </div>
        ))}
    </div>
  )
}