import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { Field, Loading, Modal, ToastContext, useAction } from './ui'
import DueAlerts from './DueAlerts'
import Catalog from './pages/Catalog'
import MyLoans from './pages/MyLoans'
import Dashboard from './pages/Dashboard'
import Equipment from './pages/Equipment'
import Scan from './pages/Scan'
import Loans from './pages/Loans'
import Repairs from './pages/Repairs'
import Users from './pages/Users'

const MENUS = {
  user: [['catalog', 'ครุภัณฑ์', Catalog], ['mine', 'รายการของฉัน', MyLoans]],
  admin: [
    ['dashboard', 'สรุปผล', Dashboard], ['scan', 'สแกน QR', Scan], ['equipment', 'ครุภัณฑ์', Equipment],
    ['loans', 'จอง/ยืม/ประวัติ', Loans], ['repairs', 'ซ่อมแซม', Repairs], ['users', 'ผู้ใช้', Users],
  ],
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [toasts, setToasts] = useState([])
  const [page, setPage] = useState(location.hash.slice(1))
  const [changingPassword, setChangingPassword] = useState(false)

  const toast = useCallback((message, isError = false) => {
    const id = Math.random()
    setToasts((t) => [...t, { id, message, isError }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000)
  }, [])

  useEffect(() => {
    api('me').then(setSession).catch(() => setSession(null))
    const onHash = () => setPage(location.hash.slice(1))
    const onLost = () => setSession(null)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('session-lost', onLost)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('session-lost', onLost)
    }
  }, [])

  const logout = async () => {
    await api('logout', {}).catch(() => {})
    location.hash = ''
    setSession(null)
  }

  const menu = session ? MENUS[session.user.role] : []
  const current = menu.find((m) => m[0] === page) || menu[0]
  const Page = current?.[2]

  return (
    <ToastContext.Provider value={toast}>
      {session === undefined && <Loading />}
      {session === null && <Login onLogin={(s) => { location.hash = ''; setSession(s) }} />}
      {session && (
        <>
          <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="font-bold text-teal-700">ระบบยืม-คืนครุภัณฑ์</p>
                <p className="text-xs text-slate-500">{session.user.full_name} · {session.user.role === 'admin' ? 'ผู้ดูแลระบบ' : 'ผู้ใช้งาน'}</p>
              </div>
              <div className="flex gap-2">
                <button className="btn-light" onClick={() => setChangingPassword(true)}>เปลี่ยนรหัสผ่าน</button>
                <button className="btn-danger" onClick={logout}>ออกจากระบบ</button>
              </div>
            </div>
            <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4">
              {menu.map(([key, label]) => (
                <a key={key} href={`#${key}`}
                  className={`border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${current[0] === key ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                  {label}
                </a>
              ))}
            </nav>
          </header>
          <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
            {session.user.role === 'user' && <DueAlerts />}
            <Page session={session} />
          </main>
          {changingPassword && <PasswordModal onClose={() => setChangingPassword(false)} />}
        </>
      )}
      <div className="fixed inset-x-4 bottom-4 z-50 space-y-2 sm:left-auto sm:w-96" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`rounded-xl px-4 py-3 text-sm text-white shadow-lg ${t.isError ? 'bg-rose-600' : 'bg-emerald-600'}`}>{t.message}</div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

function Login({ onLogin }) {
  const [run, busy] = useAction()
  const submit = async (e) => {
    e.preventDefault()
    const result = await run('login', Object.fromEntries(new FormData(e.target)))
    if (result) onLogin(result)
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-white to-sky-50 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 !p-7">
        <div className="text-center">
          <h1 className="text-xl font-bold text-teal-700">ระบบยืม-คืนครุภัณฑ์</h1>
          <p className="text-sm text-slate-500">ผ่านเว็บไซต์ด้วย QR Code</p>
        </div>
        <Field label="ชื่อผู้ใช้"><input name="username" className="input" autoComplete="username" required autoFocus /></Field>
        <Field label="รหัสผ่าน"><input name="password" type="password" className="input" autoComplete="current-password" required /></Field>
        <button className="btn-primary w-full" disabled={busy}>เข้าสู่ระบบ</button>
      </form>
    </div>
  )
}

function PasswordModal({ onClose }) {
  const [run, busy] = useAction()
  const [mismatch, setMismatch] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.target))
    setMismatch(data.new_password !== data.confirm)
    if (data.new_password !== data.confirm) return
    if (await run('password', data, 'เปลี่ยนรหัสผ่านแล้ว')) onClose()
  }
  return (
    <Modal title="เปลี่ยนรหัสผ่าน" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="รหัสผ่านเดิม"><input name="old_password" type="password" className="input" required /></Field>
        <Field label="รหัสผ่านใหม่ (8 ตัวอักษรขึ้นไป)"><input name="new_password" type="password" className="input" minLength={8} required /></Field>
        <Field label="ยืนยันรหัสผ่านใหม่"><input name="confirm" type="password" className="input" minLength={8} required /></Field>
        {mismatch && <p className="text-sm text-rose-600">รหัสผ่านใหม่ไม่ตรงกัน</p>}
        <button className="btn-primary w-full" disabled={busy}>บันทึก</button>
      </form>
    </Modal>
  )
}
