import { useState, useEffect, useMemo } from 'react'
import { pinyinSearch } from '../utils/pinyinMatch'
import './index.css'

const DB_KEY = 'jump_url_mappings'

function loadMappings () {
  try {
    const data = window.utools?.dbStorage?.getItem(DB_KEY)
    return Array.isArray(data) ? data : []
  } catch (e) {
    console.error('[jump] loadMappings error:', e)
    return []
  }
}

function saveMappings (mappings) {
  try {
    window.utools?.dbStorage?.setItem(DB_KEY, mappings)
  } catch (e) {
    console.error('[jump] saveMappings error:', e)
  }
}

function showNotification (msg) {
  if (window.utools?.showNotification) {
    window.utools.showNotification(msg)
    return
  }
  const toast = document.createElement('div')
  toast.className = 'manage-toast'
  toast.textContent = msg
  document.body.appendChild(toast)
  setTimeout(() => toast.remove(), 2000)
}

function exportToFile (content, filename) {
  if (window.utools?.showSaveDialog) {
    const filePath = window.utools.showSaveDialog({
      title: '保存导出文件',
      defaultPath: filename,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (!filePath) return false
    if (window.services?.writeFile) {
      window.services.writeFile(filePath, content)
      return true
    }
  }
  // fallback: browser download
  const blob = new Blob([content], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  return true
}

export default function Manage ({ action }) {
  const [mappings, setMappings] = useState([])
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [tags, setTags] = useState('')
  const [editIdx, setEditIdx] = useState(-1)
  const [importText, setImportText] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [searchKeyword, setSearchKeyword] = useState('')

  useEffect(() => {
    try {
      console.log('[jump] Manage mount, loading mappings')
      const data = loadMappings().map(m => ({
        ...m,
        createdAt: m.createdAt || Date.now()
      }))
      console.log('[jump] Manage init, loaded %d mappings', data.length)
      setMappings(data)
    } catch (e) {
      console.error('[jump] Manage init error:', e)
    }
  }, [])

  // regex 匹配 URL 进入时，自动填充到地址输入框
  useEffect(() => {
    if (!action) return
    if (action.type === 'regex' && typeof action.payload === 'string' && action.payload.trim()) {
      const filledUrl = action.payload.trim()
      console.log('[jump] Manage regex enter, filling url=%s', filledUrl)
      setUrl(filledUrl)
      setName('')
      setTags('')
      setEditIdx(-1)
    }
  }, [action])

  useEffect(() => {
    try {
      console.log('[jump] mappings changed, saving %d items', mappings.length)
      saveMappings(mappings)
    } catch (e) {
      console.error('[jump] saveMappings error:', e)
    }
  }, [mappings])

  // 按创建时间倒序排列（新创建的排前面），并支持模糊搜索
  const filteredMappings = useMemo(() => {
    const sorted = [...mappings].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    if (!searchKeyword.trim()) return sorted
    return sorted.filter(m => {
      const text = `${m.name} ${m.url} ${m.tags?.join(' ') || ''}`
      return pinyinSearch(text, searchKeyword)
    })
  }, [mappings, searchKeyword])

  const handleAdd = () => {
    if (!name.trim() || !url.trim()) {
      console.log('[jump] handleAdd skipped, name or url empty')
      return
    }
    const tagList = tags.trim() ? tags.split(/[,，\s]+/).filter(Boolean) : []
    if (editIdx >= 0) {
      console.log('[jump] handleAdd edit idx=%d, name="%s", url="%s", tags=%o', editIdx, name.trim(), url.trim(), tagList)
      setMappings(prev => prev.map((m, i) => i === editIdx ? { ...m, name: name.trim(), url: url.trim(), tags: tagList } : m))
      setEditIdx(-1)
    } else {
      const trimmedUrl = url.trim()
      const existIdx = mappings.findIndex(m => m.url === trimmedUrl)
      if (existIdx >= 0) {
        console.log('[jump] handleAdd update existing url="%s", idx=%d', trimmedUrl, existIdx)
        setMappings(prev => prev.map((m, i) => i === existIdx ? { ...m, name: name.trim(), url: trimmedUrl, tags: tagList } : m))
      } else {
        console.log('[jump] handleAdd new, name="%s", url="%s", tags=%o', name.trim(), trimmedUrl, tagList)
        setMappings(prev => [...prev, { name: name.trim(), url: trimmedUrl, tags: tagList, createdAt: Date.now() }])
      }
    }
    setName('')
    setUrl('')
    setTags('')
  }

  const handleEdit = (item) => {
    const realIdx = mappings.findIndex(m => m === item)
    console.log('[jump] handleEdit realIdx=%d, item=%o', realIdx, item)
    setName(item.name)
    setUrl(item.url)
    setTags(item.tags?.join(', ') || '')
    setEditIdx(realIdx)
  }

  const handleDelete = (item) => {
    const confirmed = window.confirm(`确定要删除「${item.name}」吗？`)
    if (!confirmed) return
    const realIdx = mappings.findIndex(m => m === item)
    console.log('[jump] handleDelete realIdx=%d, name="%s"', realIdx, mappings[realIdx]?.name)
    setMappings(prev => prev.filter((_, i) => i !== realIdx))
  }

  const handleDeleteAll = () => {
    if (mappings.length === 0) return
    const confirmed = window.confirm(`确定要删除全部 ${mappings.length} 条配置吗？此操作不可撤销。`)
    if (!confirmed) return
    console.log('[jump] handleDeleteAll, clearing %d items', mappings.length)
    setMappings([])
    showNotification('已删除全部配置')
  }

  const handleImport = () => {
    console.log('[jump] handleImport, text length=%d', importText.length)
    try {
      const parsed = JSON.parse(importText)
      if (!Array.isArray(parsed)) {
        console.log('[jump] handleImport failed: not an array')
        showNotification('格式错误：需要 JSON 数组')
        return
      }
      const valid = parsed.filter(i => i.name && i.url).map(i => ({
        name: String(i.name).trim(),
        url: String(i.url).trim(),
        tags: Array.isArray(i.tags) ? i.tags.map(String) : [],
        createdAt: i.createdAt || Date.now()
      }))
      if (valid.length === 0) {
        showNotification('未找到有效数据')
        return
      }
      console.log('[jump] handleImport parsed=%d, valid=%d', parsed.length, valid.length)
      const existingUrls = new Set(mappings.map(m => m.url))
      let added = 0
      let updated = 0
      for (const item of valid) {
        if (existingUrls.has(item.url)) updated++
        else added++
      }
      setMappings(prev => {
        const urlMap = new Map()
        for (const item of prev) {
          urlMap.set(item.url, item)
        }
        for (const item of valid) {
          const existing = urlMap.get(item.url)
          urlMap.set(item.url, existing ? { ...item, createdAt: existing.createdAt } : item)
        }
        return [...urlMap.values()]
      })
      setImportText('')
      setShowImport(false)
      showNotification(`导入完成：新增 ${added} 条，更新 ${updated} 条`)
    } catch (e) {
      console.log('[jump] handleImport parse error: %s', e.message)
      showNotification('JSON 解析失败，请检查格式')
    }
  }

  const handleExport = () => {
    const text = JSON.stringify(mappings, null, 2)
    console.log('[jump] handleExport, %d items, text length=%d', mappings.length, text.length)
    const timestamp = new Date().toISOString().slice(0, 10)
    const filename = `jump_url_mappings_${timestamp}.json`
    const ok = exportToFile(text, filename)
    if (ok) showNotification('已保存到文件')
  }

  const handleCopySample = () => {
    const sample = [
      { name: 'Grafana', url: 'https://grafana.xxx.com', tags: ['监控', '大盘'] },
      { name: 'SkyWalking', url: 'https://skywalking.xxx.com', tags: ['链路', 'APM'] },
      { name: '日志平台', url: 'https://log.xxx.com', tags: ['日志', '查询'] }
    ]
    const text = JSON.stringify(sample, null, 2)
    if (window.utools?.copyText) {
      window.utools.copyText(text)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    showNotification('格式样例已复制')
  }

  return (
    <div className='manage'>
      <div className='manage-header'>
        <h2>管理名称-地址映射</h2>
        <div className='manage-actions'>
          <button onClick={() => setShowImport(!showImport)}>{showImport ? '收起' : '批量导入'}</button>
          <button onClick={handleExport} disabled={mappings.length === 0}>导出</button>
          <button className='btn-delete-all' onClick={handleDeleteAll} disabled={mappings.length === 0}>删除全部</button>
        </div>
      </div>

      <div className='manage-search'>
        <input
          value={searchKeyword}
          onChange={e => setSearchKeyword(e.target.value)}
          placeholder='搜索名称、地址或标签...'
        />
      </div>

      {showImport && (
        <div className='manage-import'>
          <div className='import-header'>
            <span>JSON 批量导入</span>
            <button className='btn-sample' onClick={handleCopySample}>复制格式样例</button>
          </div>
          <textarea
            value={importText}
            onChange={e => setImportText(e.target.value)}
            placeholder={'JSON 格式，例如：\n[\n  {"name": "监控大盘", "url": "https://...", "tags": ["监控"]}\n]'}
            rows={6}
          />
          <button onClick={handleImport}>导入</button>
        </div>
      )}

      <div className='manage-form'>
        <input value={name} onChange={e => setName(e.target.value)} placeholder='名称（必填）' />
        <input value={url} onChange={e => setUrl(e.target.value)} placeholder='URL 地址（必填，支持 {query} 占位符）' />
        <input value={tags} onChange={e => setTags(e.target.value)} placeholder='标签（可选，逗号分隔）' />
        <button onClick={handleAdd} disabled={!name.trim() || !url.trim()}>
          {editIdx >= 0 ? '保存修改' : '添加'}
        </button>
        {editIdx >= 0 && (
          <button className='manage-cancel' onClick={() => { setName(''); setUrl(''); setTags(''); setEditIdx(-1) }}>取消</button>
        )}
      </div>

      <div className='manage-list'>
        {mappings.length === 0 && <div className='manage-empty'>暂无配置，请添加或导入</div>}
        {filteredMappings.map((item) => (
          <div key={item.createdAt + item.url} className='manage-item'>
            <div className='manage-item-info'>
              <div className='manage-item-name'>
                {item.name}
                {item.url.includes('{query}') && <span className='manage-tag query-tag'>动态参数</span>}
              </div>
              <div className='manage-item-url'>{item.url}</div>
              {item.tags?.length > 0 && (
                <div className='manage-item-tags'>
                  {item.tags.map((t, i) => <span key={i} className='manage-tag'>{t}</span>)}
                </div>
              )}
            </div>
            <div className='manage-item-btns'>
              <button className='manage-item-edit' onClick={() => handleEdit(item)}>编辑</button>
              <button className='manage-item-del' onClick={() => handleDelete(item)}>删除</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}