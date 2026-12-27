import { Badge, Loading, Table, formatDate, useData } from '../ui'

export default function Dashboard() {
  const [data] = useData('admin/dashboard', 30000)
  if (!data) return <Loading />
  const s = data.stats
  const cards = [
    ['จำนวนรายการยืม', s.borrow_count, `กำลังยืมอยู่ ${s.active_count} · รอรับ ${s.reserved_count}`, 'text-sky-700'],
    ['จำนวนรายการคืน', s.return_count, 'นับการยืนยันรับคืน', 'text-emerald-700'],
    ['ครุภัณฑ์คงเหลือ', s.available_qty, 'ชิ้นที่พร้อมใช้งาน', 'text-teal-700'],
    ['อยู่ระหว่างซ่อม', s.repair_qty, 'รวมที่รอซ่อม (ชิ้น)', 'text-orange-700'],
  ]
  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map(([label, value, hint, color]) => (
          <div key={label} className="card">
            <p className="text-sm text-slate-500">{label}</p>
            <p className={`text-4xl font-bold ${color}`}>{value}</p>
            <p className="text-xs text-slate-400">{hint}</p>
          </div>
        ))}
      </div>
      <h2 className="font-bold">รายการใกล้ครบกำหนด / เกินกำหนด</h2>
      <Table head={['รายการ', 'ผู้ยืม', 'กำหนดคืน', 'สถานะ']} empty="ไม่มีรายการที่ต้องติดตาม">
        {data.alerts.map((l) => (
          <tr key={l.id}>
            <td>#{l.id}</td><td>{l.full_name}</td><td>{formatDate(l.due_date)}</td><td><Badge status={l.alert} /></td>
          </tr>
        ))}
      </Table>
      <h2 className="font-bold">จำนวนคงเหลือและสถานะครุภัณฑ์</h2>
      <Table head={['เลขครุภัณฑ์', 'ชื่อ', 'ทั้งหมด', 'คงเหลือ', 'จอง', 'ยืม', 'ซ่อม']}>
        {data.stock.map((e) => (
          <tr key={e.equipment_id}>
            <td>{e.code}</td><td>{e.name}</td><td>{e.total_qty}</td><td className="font-bold text-teal-700">{e.available_qty}</td>
            <td>{e.reserved_qty}</td><td>{e.borrowed_qty}</td><td>{e.repair_qty}</td>
          </tr>
        ))}
      </Table>
    </>
  )
}
