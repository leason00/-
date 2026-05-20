import { useEffect, useState, useRef } from 'react'
import Manage from './Manage'
import Jump from './Jump'

export default function App () {
  const [route, setRoute] = useState('manage')
  const [action, setAction] = useState(null)
  const ready = useRef(false)

  useEffect(() => {
    console.log('[jump] App mounting')

    if (window.utools?.onPluginEnter) {
      window.utools.onPluginEnter((act) => {
        console.log('[jump] onPluginEnter, action=', JSON.stringify(act))
        setRoute(act.code || 'manage')
        setAction(act)
      })
      window.utools.onPluginOut(() => {
        console.log('[jump] onPluginOut')
        setRoute('')
      })
    }

    ready.current = true
  }, [])

  console.log('[jump] App render, route="%s"', route)

  if (!ready.current) {
    return <div className='app-loading'>加载中...</div>
  }

  if (route === 'jump') {
    return <Jump />
  }

  if (route === 'manage') {
    return <Manage action={action} />
  }

  return <Manage action={action} />
}