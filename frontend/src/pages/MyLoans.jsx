import { useState } from 'react'
import { Badge, ItemList, Loading, Modal, QrBox, Tabs, formatDate, formatDateTime, useAction, useData } from '../ui'

export default function MyLoans() {
  const [data, reload] = useData('loans/mine', 10000)
  const [tab, setTab] = useState('active')
  const [qr, setQr] = useState(null)
  const [returning, setReturning] = useState(null)
  const [run] = useAction()
  if (!data) return <Loading />

  const active = data.loans.filter((l) => ['reserved', 'borrowed'].includes(l.status))
  const history = data.loans.filter((l) => !['reserved', 'borrowed'].includes(l.status))
  const list = tab === 'active' ? active : history

  const cancel = async (loan) => {
    if (!confirm(`ยกเลิกการจอง #${loan.id}?`)) return
    await run('loans/cancel', { id: loan.id }, 'ยกเลิกการจองแล้ว')
    reload()
  }

  return (
    <>
      <Tabs tabs={[['active', `กำลังดำเนินการ (${active.length})`], ['history', 'ประวัติการยืม-คืน']]} value={tab} onChange={setTab} />

      <div className="grid gap-4 md:grid-cols-2">
        {list.map((l) => (
          <article key={l.id} className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b>รายการ #{l.id}</b>
              <span className="flex gap-1">{l.alert && <Badge status={l.alert} />}<Badge status={l.status} /></span>
            </div>
            <ItemList items={l.items} />
            <p className="text-sm text-slate-500">
              จอง {formatDateTime(l.reserved_at)}
              {l.borrowed_at && <><br />ยืม {formatDateTime(l.borrowed_at)}</>}
              <br />กำหนดคืน {formatDate(l.due_date)}
              {l.returned_at && <><br />คืนครบ {formatDateTime(l.returned_at)}</>}
              {l.status === 'reserved' && <><br /><b className="text-amber-700">ต้องรับก่อน {formatDateTime(l.expires_at)}</b></>}
            </p>
            {l.status === 'reserved' && (
              <div className="flex gap-2">
                <button className="btn-primary" onClick={() => setQr(l.qr_code)}>แสดง QR รับของ</button>
                <button className="btn-danger" onClick={() => cancel(l)}>ยกเลิกการจอง</button>
              </div>
            )}
            {l.status === 'borrowed' && (
              <div className="flex gap-2">
                {l.pending_return && <button className="btn-primary" onClick={() => setQr(l.pending_return.qr_code)}>แสดง QR คืน</button>}
                <button className={l.pending_return ? 'btn-light' : 'btn-primary'} onClick={() => setReturning(l)}>
                  {l.pending_return ? 'เลือกรายการคืนใหม่' : 'คืนครุภัณฑ์'}
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {!list.length && <p className="py-10 text-center text-slate-500">ยังไม่มีรายการ</p>}

      {qr && <Modal title="QR Code" onClose={() => setQr(null)}><QrBox code={qr} /></Modal>}
      {returning && (
        <ReturnModal loan={returning} onClose={() => setReturning(null)}
          onDone={async () => {
            setReturning(null)
            const fresh = await run('loans/mine')
            setQr(fresh?.loans.find((l) => l.id === returning.id)?.pending_return?.qr_code)
            reload()
          }} />
      )}
    </>
  )
}

function ReturnModal({ loan, onClose, onDone }) {
  const open = loan.items.filter((i) => i.quantity > i.returned_qty)
  const [qty, setQty] = useState(Object.fromEntries(open.map((i) => [i.id, i.quantity - i.returned_qty])))
  const [run, busy] = useAction()
  const submit = async (e) => {
    e.preventDefault()
    const items = open.filter((i) => qty[i.id] > 0).map((i) => ({ loan_item_id: i.id, quantity: Number(qty[i.id]) }))
    if (await run('returns/create', { loan_id: loan.id, items })) onDone()
  }
  return (
    <Modal title={`คืนครุภัณฑ์ รายการ #${loan.id}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-500">ระบุจำนวนที่ต้องการคืน (ใส่ 0 ถ้ายังไม่คืน)</p>
        {open.map((i) => (
          <label key={i.id} className="flex items-center justify-between gap-3">
            <span>{i.name} <span className="text-sm text-slate-500">(ค้าง {i.quantity - i.returned_qty})</span></span>
            <input type="number" className="input !w-24" min={0} max={i.quantity - i.returned_qty} value={qty[i.id]}
              onChange={(e) => setQty({ ...qty, [i.id]: e.target.value })} required />
          </label>
        ))}
        <button className="btn-primary w-full" disabled={busy}>สร้าง QR สำหรับคืน</button>
      </form>
    </Modal>
  )
}
