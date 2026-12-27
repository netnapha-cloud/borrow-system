import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, qrUrl } from './api'

export const ToastContext = createContext(() => {})
export const useToast = () => useContext(ToastContext)

/** โหลดข้อมูลจาก API และรีเฟรชอัตโนมัติ */
export function useData(route, every = 0) {
  const [data, setData] = useState(null)
  const toast = useToast()
  const reload = useCallback(
    () => api(route).then(setData).catch((e) => toast(e.message, true)),
    [route, toast],
  )
  useEffect(() => {
    reload()
    if (!every) return
    const timer = setInterval(reload, every)
    return () => clearInterval(timer)
  }, [reload, every])
  return [data, reload]
}

/** เรียก API แบบบันทึกข้อมูล พร้อมแจ้งผล */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (route, body, message) => {
    setBusy(true)
    try {
      const result = await api(route, body)
      if (message) toast(message)
      return result
    } catch (e) {
      toast(e.message, true)
      return null
    } finally {
      setBusy(false)
    }
  }
  return [run, busy]
}

export const formatDate = (v) =>
  v ? new Date(v.length === 10 ? `${v}T00:00:00` : v.replace(' ', 'T').replace(/(\.\d+)?([+-]\d\d)$/, '$2:00'))
    .toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '-'

export const formatDateTime = (v) =>
  v ? new Date(v.replace(' ', 'T').replace(/(\.\d+)?([+-]\d\d)$/, '$2:00'))
    .toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'

const BADGES = {
  reserved: ['จองแล้ว รอรับ', 'bg-amber-100 text-amber-800'],
  borrowed: ['กำลังยืม', 'bg-sky-100 text-sky-800'],
  returned: ['คืนแล้ว', 'bg-emerald-100 text-emerald-800'],
  cancelled: ['ยกเลิก', 'bg-slate-100 text-slate-600'],
  expired: ['หมดอายุ', 'bg-slate-100 text-slate-600'],
  waiting: ['รอซ่อม', 'bg-amber-100 text-amber-800'],
  repairing: ['กำลังซ่อม', 'bg-orange-100 text-orange-800'],
  done: ['ซ่อมเสร็จ', 'bg-emerald-100 text-emerald-800'],
  overdue: ['เกินกำหนดคืน', 'bg-rose-100 text-rose-700'],
  due_today: ['ถึงกำหนดคืนวันนี้', 'bg-orange-100 text-orange-800'],
  due_soon: ['ใกล้ถึงกำหนดคืน', 'bg-amber-100 text-amber-800'],
}

export function Badge({ status }) {
  const [label, color] = BADGES[status] || [status, 'bg-slate-100']
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${color}`}>{label}</span>
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="card my-auto w-full max-w-lg" role="dialog" aria-label={title}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn-light" onClick={onClose}>ปิด</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-600">{label}</span>
      {children}
    </label>
  )
}

export function Table({ head, children, empty }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : !!children
  return (
    <div className="card overflow-x-auto !p-0">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-100 text-slate-600">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2.5 font-medium whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top">{children}</tbody>
      </table>
      {!hasRows && <p className="p-6 text-center text-sm text-slate-500">{empty || 'ไม่มีข้อมูล'}</p>}
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map(([key, label]) => (
        <button key={key} className={value === key ? 'btn-primary' : 'btn-light'} onClick={() => onChange(key)}>{label}</button>
      ))}
    </div>
  )
}

export const Loading = () => <p className="py-10 text-center text-slate-500">กำลังโหลด...</p>

export const ItemList = ({ items }) => (
  <ul className="text-sm">
    {items.map((i) => (
      <li key={i.id}>
        {i.name} <span className="text-slate-500">({i.code}) × {i.quantity}{i.returned_qty > 0 && ` · คืนแล้ว ${i.returned_qty}`}</span>
      </li>
    ))}
  </ul>
)

export function QrBox({ code }) {
  return (
    <div className="text-center">
      <img src={qrUrl(code)} alt={`QR Code ${code}`} className="mx-auto w-60 max-w-full rounded-lg border border-slate-200" />
      <p className="mt-2 font-mono text-lg font-bold tracking-wider">{code}</p>
      <p className="text-sm text-slate-500">แสดง QR นี้ให้ผู้ดูแลสแกนที่จุดบริการ</p>
    </div>
  )
}
