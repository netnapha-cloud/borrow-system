import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { api } from '../api'
import { ItemList, formatDate, formatDateTime, useAction, useToast } from '../ui'

export default function Scan() {
  const [result, setResult] = useState(null)
  const [camera, setCamera] = useState(false)
  const toast = useToast()

  const lookup = async (code) => {
    setCamera(false)
    try {
      setResult(await api(`scan&code=${encodeURIComponent(code.trim())}`))
    } catch (e) {
      setResult(null)
      toast(e.message, true)
    }
  }
  const scanFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setCamera(false)
    try {
      lookup(await new Html5Qrcode('file-reader').scanFile(file, false))
    } catch {
      toast('อ่าน QR จากรูปไม่ได้', true)
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {!result && (
        <div className="card space-y-4">
          <h1 className="text-lg font-bold">สแกน QR Code ยืม / คืน</h1>
          {camera
            ? <><Camera onCode={lookup} onError={(m) => { setCamera(false); toast(m, true) }} />
                <button className="btn-light w-full" onClick={() => setCamera(false)}>ปิดกล้อง</button></>
            : <button className="btn-primary w-full !py-4" onClick={() => setCamera(true)}>เปิดกล้องสแกน</button>}
          <div id="file-reader" className="hidden" />
          <label className="block text-sm text-slate-600">หรือเลือกรูป QR
            <input type="file" accept="image/*" className="input mt-1" onChange={scanFile} />
          </label>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); lookup(e.target.elements.code.value) }}>
            <input name="code" className="input font-mono uppercase" placeholder="หรือพิมพ์รหัส เช่น B-XXXXXXXXXX" aria-label="รหัส QR" required />
            <button className="btn-light shrink-0">ค้นหา</button>
          </form>
        </div>
      )}
      {result && <Review key={result.loan.id + result.type} {...result} onClose={() => setResult(null)} />}
    </div>
  )
}

function Camera({ onCode, onError }) {
  const callbacks = useRef({})
  callbacks.current = { onCode, onError }
  useEffect(() => {
    const scanner = new Html5Qrcode('reader')
    let found = false
    const starting = scanner
      .start({ facingMode: 'environment' }, { fps: 10, qrbox: 230 }, (text) => {
        if (found) return
        found = true
        callbacks.current.onCode(text)
      })
      .then(() => true)
      .catch(() => {
        callbacks.current.onError('เปิดกล้องไม่ได้ ต้องอนุญาตการใช้กล้อง และเข้าเว็บผ่าน localhost หรือ https')
        return false
      })
    return () => { starting.then((ok) => ok && scanner.stop().then(() => scanner.clear())) }
  }, [])
  return <div id="reader" className="overflow-hidden rounded-xl bg-slate-100" />
}

function Review({ type, loan, onClose }) {
  const [run, busy] = useAction()
  const request = loan.pending_return
  const [checks, setChecks] = useState(() =>
    Object.fromEntries((request?.items || []).map((i) => [i.id, { good_qty: i.quantity, damaged_qty: 0, note: '' }])))
  const change = (id, key, value) => setChecks((c) => ({ ...c, [id]: { ...c[id], [key]: value } }))

  const confirmBorrow = async () => {
    if (await run('scan/borrow', { loan_id: loan.id }, 'ยืนยันการยืมแล้ว')) onClose()
  }
  const confirmReturn = async (e) => {
    e.preventDefault()
    const items = request.items.map((i) => ({
      id: i.id, good_qty: Number(checks[i.id].good_qty), damaged_qty: Number(checks[i.id].damaged_qty), note: checks[i.id].note,
    }))
    if (await run('scan/return', { request_id: request.id, items }, 'ยืนยันการคืนแล้ว')) onClose()
  }

  return (
    <div className="card space-y-3">
      <h1 className="text-lg font-bold">{type === 'borrow' ? 'ตรวจสอบการยืม' : 'ตรวจสอบการคืน'} รายการ #{loan.id}</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-500">ผู้ยืม</dt><dd>{loan.full_name} ({loan.username})</dd>
        <dt className="text-slate-500">แผนก</dt><dd>{loan.department || '-'}</dd>
        <dt className="text-slate-500">{type === 'borrow' ? 'วันที่จอง' : 'วันที่ยืม'}</dt>
        <dd>{formatDateTime(type === 'borrow' ? loan.reserved_at : loan.borrowed_at)}</dd>
        <dt className="text-slate-500">กำหนดคืน</dt><dd>{formatDate(loan.due_date)}</dd>
      </dl>

      {type === 'borrow' ? (
        <>
          <div className="rounded-xl bg-slate-50 p-3"><ItemList items={loan.items} /></div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={busy} onClick={confirmBorrow}>ยืนยันการยืม</button>
            <button className="btn-light" onClick={onClose}>ยกเลิก</button>
          </div>
        </>
      ) : (
        <form onSubmit={confirmReturn} className="space-y-3">
          {request.items.map((i) => (
            <fieldset key={i.id} className="rounded-xl border border-slate-200 p-3">
              <legend className="px-1 font-medium">{i.name} (แจ้งคืน {i.quantity})</legend>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <label>สภาพสมบูรณ์
                  <input type="number" className="input" min={0} max={i.quantity - checks[i.id].damaged_qty} required
                    value={checks[i.id].good_qty} onChange={(e) => change(i.id, 'good_qty', e.target.value)} />
                </label>
                <label>ชำรุด/เสียหาย
                  <input type="number" className="input" min={0} max={i.quantity} required value={checks[i.id].damaged_qty}
                    onChange={(e) => {
                      const bad = e.target.value
                      setChecks((c) => ({ ...c, [i.id]: { ...c[i.id], damaged_qty: bad, good_qty: Math.max(i.quantity - Number(bad), 0) } }))
                    }} />
                </label>
              </div>
              {Number(checks[i.id].damaged_qty) > 0 && (
                <input className="input mt-2" placeholder="ระบุอาการชำรุด" aria-label="อาการชำรุด" required
                  value={checks[i.id].note} onChange={(e) => change(i.id, 'note', e.target.value)} />
              )}
            </fieldset>
          ))}
          <p className="text-sm text-slate-500">ของที่ชำรุดจะเปลี่ยนเป็น "รอซ่อม" อัตโนมัติ ส่วนที่ยังไม่ได้รับจะค้างเป็นรายการยืมต่อ</p>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={busy}>ยืนยันการคืน</button>
            <button type="button" className="btn-light" onClick={onClose}>ยกเลิก</button>
          </div>
        </form>
      )}
    </div>
  )
}
