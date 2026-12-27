import { useState } from 'react'
import { Field, Loading, Modal, Table, useAction, useData } from '../ui'

export default function Users({ session }) {
  const [data, reload] = useData('admin/users')
  const [editing, setEditing] = useState(null)
  const [resetting, setResetting] = useState(null)
  const [run, busy] = useAction()
  if (!data) return <Loading />

  const submit = (route, id) => async (e) => {
    e.preventDefault()
    if (await run(route, { ...Object.fromEntries(new FormData(e.target)), id }, 'บันทึกแล้ว')) {
      setEditing(null)
      setResetting(null)
      reload()
    }
  }

  return (
    <>
      <div className="flex justify-end"><button className="btn-primary" onClick={() => setEditing({ role: 'user' })}>+ เพิ่มผู้ใช้</button></div>
      <Table head={['ชื่อผู้ใช้', 'ชื่อ-สกุล', 'แผนก', 'สิทธิ์', 'สถานะ', 'จัดการ']}>
        {data.users.map((u) => (
          <tr key={u.id}>
            <td>{u.username}</td><td>{u.full_name}</td><td>{u.department}</td>
            <td>{u.role === 'admin' ? 'ผู้ดูแล' : 'ผู้ใช้'}</td>
            <td className={u.is_active ? 'text-emerald-700' : 'text-rose-600'}>{u.is_active ? 'ใช้งาน' : 'ระงับ'}</td>
            <td className="space-x-2 whitespace-nowrap">
              <button className="btn-light" onClick={() => setEditing(u)}>แก้ไข</button>
              <button className="btn-light" onClick={() => setResetting(u)}>รีเซ็ตรหัส</button>
              {u.id !== session.user.id && (
                <button className="btn-danger" onClick={async () => { await run('users/toggle', { id: u.id }, 'เปลี่ยนสถานะแล้ว'); reload() }}>
                  {u.is_active ? 'ระงับ' : 'เปิดใช้'}
                </button>
              )}
            </td>
          </tr>
        ))}
      </Table>

      {editing && (
        <Modal title={editing.id ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้'} onClose={() => setEditing(null)}>
          <form onSubmit={submit('users/save', editing.id)} className="space-y-3">
            <Field label="ชื่อผู้ใช้"><input name="username" className="input" defaultValue={editing.username} required /></Field>
            <Field label="ชื่อ-สกุล"><input name="full_name" className="input" defaultValue={editing.full_name} required /></Field>
            <Field label="แผนก"><input name="department" className="input" defaultValue={editing.department} /></Field>
            <Field label="สิทธิ์">
              <select name="role" className="input" defaultValue={editing.role}>
                <option value="user">ผู้ใช้งาน</option><option value="admin">ผู้ดูแลระบบ</option>
              </select>
            </Field>
            {!editing.id && <Field label="รหัสผ่านเริ่มต้น (8 ตัวขึ้นไป)"><input name="password" type="password" minLength={8} className="input" autoComplete="new-password" required /></Field>}
            <button className="btn-primary w-full" disabled={busy}>บันทึก</button>
          </form>
        </Modal>
      )}

      {resetting && (
        <Modal title={`รีเซ็ตรหัสผ่าน: ${resetting.username}`} onClose={() => setResetting(null)}>
          <form onSubmit={submit('users/reset', resetting.id)} className="space-y-3">
            <Field label="รหัสผ่านใหม่ (8 ตัวขึ้นไป)"><input name="password" type="password" minLength={8} className="input" autoComplete="new-password" required /></Field>
            <button className="btn-primary w-full" disabled={busy}>รีเซ็ต</button>
          </form>
        </Modal>
      )}
    </>
  )
}
