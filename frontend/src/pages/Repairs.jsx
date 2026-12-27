import { useState } from 'react'
import { Badge, Field, Loading, Modal, Table, formatDate, formatDateTime, useAction, useData } from '../ui'

export default function Repairs() {
  const [data, reload] = useData('admin/repairs')
  const [stock] = useData('equipment')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const [run, busy] = useAction()
  if (!data) return <Loading />

  const submit = (route, extra) => async (e) => {
    e.preventDefault()
    if (await run(route, { ...Object.fromEntries(new FormData(e.target)), ...extra }, 'บันทึกแล้ว')) {
      setAdding(false)
      setEditing(null)
      reload()
    }
  }

  return (
    <>
      <div className="flex justify-end"><button className="btn-primary" onClick={() => setAdding(true)}>+ บันทึกครุภัณฑ์ชำรุด</button></div>
      <Table head={['ครุภัณฑ์', 'จำนวน', 'อาการ', 'วันที่แจ้ง / ส่งซ่อม / เสร็จ', 'สถานะ', '']} empty="ยังไม่มีประวัติการซ่อม">
        {data.repairs.map((r) => (
          <tr key={r.id}>
            <td>{r.name}<div className="text-slate-500">{r.code}</div></td>
            <td>{r.quantity}</td>
            <td>{r.symptom}{r.note && <div className="text-slate-500">หมายเหตุ: {r.note}</div>}</td>
            <td className="whitespace-nowrap">
              แจ้ง {formatDateTime(r.reported_at)}<br />ส่ง {formatDate(r.sent_date)}<br />เสร็จ {formatDateTime(r.completed_at)}
            </td>
            <td><Badge status={r.status} /></td>
            <td>{r.status !== 'done' && <button className="btn-light" onClick={() => setEditing(r)}>อัปเดต</button>}</td>
          </tr>
        ))}
      </Table>

      {adding && (
        <Modal title="บันทึกครุภัณฑ์ชำรุด" onClose={() => setAdding(false)}>
          <form onSubmit={submit('repairs/create')} className="space-y-3">
            <Field label="ครุภัณฑ์">
              <select name="equipment_id" className="input" required>
                {stock?.items.filter((e) => e.available_qty > 0).map((e) => (
                  <option key={e.id} value={e.id}>{e.code} {e.name} (คงเหลือ {e.available_qty})</option>
                ))}
              </select>
            </Field>
            <Field label="จำนวน"><input name="quantity" type="number" min={1} defaultValue={1} className="input" required /></Field>
            <Field label="อาการชำรุด"><textarea name="symptom" className="input" required /></Field>
            <button className="btn-primary w-full" disabled={busy}>บันทึก</button>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title={`อัปเดตการซ่อม: ${editing.name}`} onClose={() => setEditing(null)}>
          <form onSubmit={submit('repairs/update', { id: editing.id })} className="space-y-3">
            <Field label="สถานะ">
              <select name="status" className="input" defaultValue={editing.status}>
                <option value="waiting">รอซ่อม</option>
                <option value="repairing">กำลังซ่อม</option>
                <option value="done">ซ่อมเสร็จ (กลับมาพร้อมใช้งาน)</option>
              </select>
            </Field>
            <Field label="วันที่ส่งซ่อม"><input type="date" name="sent_date" className="input" defaultValue={editing.sent_date || ''} /></Field>
            <Field label="หมายเหตุ"><textarea name="note" className="input" defaultValue={editing.note} /></Field>
            <button className="btn-primary w-full" disabled={busy}>บันทึก</button>
          </form>
        </Modal>
      )}
    </>
  )
}
