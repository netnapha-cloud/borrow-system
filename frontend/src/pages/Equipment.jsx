import { useState } from 'react'
import { Field, Loading, Modal, Table, useAction, useData } from '../ui'
import { Thumb } from './Catalog'

export default function Equipment() {
  const [data, reload] = useData('equipment')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)
  const [categories, setCategories] = useState(false)
  const [run, busy] = useAction()
  if (!data) return <Loading />

  const items = data.items.filter((e) => `${e.name} ${e.code} ${e.category}`.toLowerCase().includes(search.toLowerCase()))

  const save = async (e) => {
    e.preventDefault()
    const form = new FormData(e.target)
    if (editing.id) form.append('id', editing.id)
    if (await run('equipment/save', form, 'บันทึกแล้ว')) {
      setEditing(null)
      reload()
    }
  }
  const remove = async (item) => {
    if (!confirm(`ลบ "${item.name}" ?`)) return
    await run('equipment/delete', { id: item.id }, 'ลบแล้ว')
    reload()
  }

  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input className="input" placeholder="ค้นหาครุภัณฑ์" aria-label="ค้นหา" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn-light shrink-0" onClick={() => setCategories(true)}>จัดการหมวดหมู่</button>
        <button className="btn-primary shrink-0" onClick={() => setEditing({ total_qty: 1 })}>+ เพิ่มครุภัณฑ์</button>
      </div>
      <Table head={['รูป', 'เลขครุภัณฑ์', 'ชื่อ', 'หมวดหมู่', 'คงเหลือ/ทั้งหมด', 'จัดการ']}>
        {items.map((e) => (
          <tr key={e.id}>
            <td><Thumb item={e} className="h-12 w-12 rounded-lg !text-base" /></td>
            <td>{e.code}</td><td>{e.name}</td><td>{e.category}</td>
            <td>{e.available_qty}/{e.total_qty}</td>
            <td className="whitespace-nowrap">
              <button className="btn-light mr-2" onClick={() => setEditing(e)}>แก้ไข</button>
              <button className="btn-danger" onClick={() => remove(e)}>ลบ</button>
            </td>
          </tr>
        ))}
      </Table>

      {editing && (
        <Modal title={editing.id ? 'แก้ไขครุภัณฑ์' : 'เพิ่มครุภัณฑ์'} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="เลขครุภัณฑ์"><input name="code" className="input" defaultValue={editing.code} required maxLength={35} /></Field>
            <Field label="ชื่อ"><input name="name" className="input" defaultValue={editing.name} required /></Field>
            <Field label="หมวดหมู่">
              <select name="category_id" className="input" defaultValue={editing.category_id} required>
                {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="จำนวนทั้งหมด"><input name="total_qty" type="number" min={0} className="input" defaultValue={editing.total_qty} required /></Field>
            <Field label="รายละเอียด"><textarea name="description" className="input" rows={3} defaultValue={editing.description} /></Field>
            <Field label="รูปภาพ (JPG/PNG/WEBP ไม่เกิน 2 MB)"><input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="input" /></Field>
            <button className="btn-primary w-full" disabled={busy}>บันทึก</button>
          </form>
        </Modal>
      )}

      {categories && <CategoryModal list={data.categories} reload={reload} onClose={() => setCategories(false)} />}
    </>
  )
}

function CategoryModal({ list, reload, onClose }) {
  const [run] = useAction()
  const act = async (route, body) => {
    const ok = await run(route, body, 'บันทึกแล้ว')
    if (ok) reload()
    return ok
  }
  return (
    <Modal title="หมวดหมู่" onClose={onClose}>
      <ul className="divide-y divide-slate-100">
        {list.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 py-2">
            <span>{c.name}</span>
            <span className="flex gap-2">
              <button className="btn-light" onClick={() => {
                const name = prompt('ชื่อหมวดหมู่', c.name)
                if (name) act('categories/save', { id: c.id, name })
              }}>แก้ไข</button>
              <button className="btn-danger" onClick={() => confirm(`ลบหมวด "${c.name}" ?`) && act('categories/delete', { id: c.id })}>ลบ</button>
            </span>
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={async (e) => {
        e.preventDefault()
        const form = e.target
        if (await act('categories/save', { name: form.elements.name.value })) form.reset()
      }}>
        <input name="name" className="input" placeholder="หมวดหมู่ใหม่" required />
        <button className="btn-primary shrink-0">เพิ่ม</button>
      </form>
    </Modal>
  )
}
