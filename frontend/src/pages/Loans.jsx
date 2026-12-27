import { useState } from 'react'
import { Badge, ItemList, Loading, Table, Tabs, formatDate, formatDateTime, useAction, useData } from '../ui'

export default function Loans() {
  const [tab, setTab] = useState('open')
  return (
    <>
      <Tabs tabs={[['open', 'จอง/กำลังยืม'], ['all', 'ประวัติทั้งหมด'], ['logs', 'บันทึกการใช้งาน']]} value={tab} onChange={setTab} />
      {tab === 'logs' ? <Logs /> : <LoanTable openOnly={tab === 'open'} />}
    </>
  )
}

function LoanTable({ openOnly }) {
  const [data, reload] = useData('admin/loans', 30000)
  const [search, setSearch] = useState('')
  const [run] = useAction()
  if (!data) return <Loading />
  const list = data.loans.filter((l) =>
    (!openOnly || ['reserved', 'borrowed'].includes(l.status)) &&
    `#${l.id} ${l.full_name} ${l.username} ${l.items.map((i) => `${i.name} ${i.code}`).join(' ')}`.toLowerCase().includes(search.toLowerCase()))
  return (
    <>
      <input className="input" placeholder="ค้นหาผู้ยืม ครุภัณฑ์ หรือเลขรายการ" aria-label="ค้นหา" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Table head={['#', 'ผู้ยืม', 'ครุภัณฑ์', 'วันที่', 'ผู้อนุมัติ', 'สถานะ']}>
        {list.map((l) => (
          <tr key={l.id}>
            <td>{l.id}</td>
            <td>{l.full_name}</td>
            <td className="min-w-56"><ItemList items={l.items} /></td>
            <td className="whitespace-nowrap">
              จอง {formatDateTime(l.reserved_at)}<br />ยืม {formatDateTime(l.borrowed_at)}<br />
              กำหนด {formatDate(l.due_date)}<br />คืน {formatDateTime(l.returned_at)}
            </td>
            <td>{l.approver || '-'}</td>
            <td className="space-y-1">
              <Badge status={l.status} />
              {l.alert && <div><Badge status={l.alert} /></div>}
              {l.status === 'reserved' && (
                <button className="btn-danger" onClick={async () => {
                  if (!confirm(`ยกเลิกการจอง #${l.id}?`)) return
                  await run('loans/cancel', { id: l.id }, 'ยกเลิกแล้ว')
                  reload()
                }}>ยกเลิก</button>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </>
  )
}

function Logs() {
  const [data] = useData('admin/logs')
  if (!data) return <Loading />
  return (
    <Table head={['เวลา', 'ผู้ใช้', 'การทำรายการ', 'รายละเอียด']}>
      {data.logs.map((l) => (
        <tr key={l.id}>
          <td className="whitespace-nowrap">{formatDateTime(l.created_at)}</td>
          <td>{l.full_name || '-'}</td><td>{l.action}</td><td>{l.detail}</td>
        </tr>
      ))}
    </Table>
  )
}
