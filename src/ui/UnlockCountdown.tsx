import { useEffect, useState } from 'react'

export function UnlockCountdown({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [until])

  const remaining = Math.max(0, Math.ceil((until - now) / 1000))
  const hours = Math.floor(remaining / 3600)
  const minutes = Math.floor(remaining / 60) % 60
  const seconds = remaining % 60
  const countdown = [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':')

  return <span role="timer" aria-live="off" className="tabular-nums text-[#F5A36B]">Libera em {countdown}</span>
}
