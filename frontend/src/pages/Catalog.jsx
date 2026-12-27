import { useState } from 'react'
import { Field, Loading, Modal, useAction, useData } from '../ui'

export function stockStatus(e) {
  if (e.available_qty > 0) return ['พร้อมใช้งาน', 'bg-emerald-100 text-emerald-800']
  if (e.borrowed_qty + e.reserved_qty > 0) return ['กำลังยืม', 'bg-sky-100 text-sky-800']
  if (e.repair_qty > 0) return ['ส่งซ่อม', 'bg-orange-100 text-orange-800']
  return ['หมด', 'bg-slate-100 text-slate-600']
}

export const Thumb = ({ item, className }) =>
  item.image_path
    ? <img src={item.image_path} alt={item.name} className={`object-cover ${className}`} />
    : <div className={`flex items-center justify-center bg-teal-50 text-3xl font-bold text-teal-300 ${className}`}>{item.name.slice(0, 2)}</div>

const addDays = (date, n) => {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export default function Catalog({ session }) {
  const [data, reload] = useData('equipment', 30000)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [cart, setCart] = useState({})
  const [detail, setDetail] = useState(null)
  const [checkout, setCheckout] = useState(false)
  const [run, busy] = useAction()
  if (!data) return <Loading />

  const word = search.trim().toLowerCase()
  const items = data.items.filter((e) =>
    (!category || String(e.category_id) === category) && `${e.name} ${e.code}`.toLowerCase().includes(word))
  const chosen = data.items.filter((e) => cart[e.id])
  const count = chosen.reduce((sum, e) => sum + cart[e.id], 0)

  const setQty = (item, qty) => setCart((c) => {
    const next = { ...c, [item.id]: Math.min(Math.max(qty, 0), item.available_qty) }
    if (!next[item.id]) delete next[item.id]
    return next
  })

  const reserve = async (e) => {
    e.preventDefault()
    const due_date = new FormData(e.target).get('due_date')
    const body = { due_date, items: chosen.map((i) => ({ equipment_id: i.id, quantity: cart[i.id] })) }
    if (await run('loans/reserve', body, 'จองสำเร็จ กรุณามารับภายใน 24 ชั่วโมง')) {
      setCart({})
      setCheckout(false)
      location.hash = 'mine'
    }
    reload()
  }

  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input className="input" placeholder="ค้นหาชื่อหรือเลขครุภัณฑ์" aria-label="ค้นหา" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input sm:w-56" aria-label="หมวดหมู่" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">ทุกหมวดหมู่</option>
          {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const [label, color] = stockStatus(item)
          return (
            <article key={item.id} className="card flex flex-col gap-3">
              <button className="cursor-pointer text-left" onClick={() => setDetail(item)}>
                <Thumb item={item} className="h-36 w-full rounded-xl" />
                <span className={`mt-3 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${color}`}>{label}</span>
                <h3 className="mt-1 font-bold">{item.name}</h3>
                <p className="text-sm text-slate-500">{item.code} · {item.category}</p>
                <p className="text-sm">คงเหลือ <b>{item.available_qty}</b> จาก {item.total_qty}</p>
              </button>
              {cart[item.id] ? (
                <div className="mt-auto flex items-center justify-between gap-2">
                  <button className="btn-light" aria-label="ลดจำนวน" onClick={() => setQty(item, cart[item.id] - 1)}>−</button>
                  <b>เลือก {cart[item.id]}</b>
                  <button className="btn-light" aria-label="เพิ่มจำนวน" disabled={cart[item.id] >= item.available_qty} onClick={() => setQty(item, cart[item.id] + 1)}>+</button>
                </div>
              ) : (
                <button className="btn-primary mt-auto" disabled={item.available_qty < 1} onClick={() => setQty(item, 1)}>เลือกยืม</button>
              )}
            </article>
          )
        })}
      </div>
      {!items.length && <p className="py-10 text-center text-slate-500">ไม่พบครุภัณฑ์</p>}

      {count > 0 && (
        <div className="sticky bottom-4 flex justify-center">
          <button className="btn-primary !rounded-full !px-8 shadow-lg" onClick={() => setCheckout(true)}>จองครุภัณฑ์ ({count} ชิ้น)</button>
        </div>
      )}

      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)}>
          <Thumb item={detail} className="mb-3 h-52 w-full rounded-xl" />
          <p className="text-sm text-slate-500">{detail.code} · {detail.category}</p>
          <p className="my-2">{detail.description || 'ไม่มีรายละเอียดเพิ่มเติม'}</p>
          <p className="text-sm">พร้อมใช้งาน {detail.available_qty} · จองแล้ว {detail.reserved_qty} · กำลังยืม {detail.borrowed_qty} · ส่งซ่อม {detail.repair_qty}</p>
        </Modal>
      )}

      {checkout && (
        <Modal title="ยืนยันการจอง" onClose={() => setCheckout(false)}>
          <form onSubmit={reserve} className="space-y-3">
            <ul className="divide-y divide-slate-100">
              {chosen.map((i) => <li key={i.id} className="flex justify-between py-2"><span>{i.name}</span><b>× {cart[i.id]}</b></li>)}
            </ul>
            <Field label={`วันกำหนดคืน (ยืมได้ไม่เกิน ${session.max_loan_days} วัน)`}>
              <input type="date" name="due_date" className="input" required
                min={addDays(session.today, 1)} max={addDays(session.today, session.max_loan_days)} />
            </Field>
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">ต้องนำ QR มายืนยันที่จุดบริการภายใน 24 ชั่วโมง มิฉะนั้นระบบจะยกเลิกการจองอัตโนมัติ</p>
            <button className="btn-primary w-full" disabled={busy || !count}>ยืนยันการจอง</button>
          </form>
        </Modal>
      )}
    </>
  )
}
