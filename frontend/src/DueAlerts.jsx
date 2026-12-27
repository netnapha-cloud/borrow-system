import { formatDate, useData } from './ui'

const TEXT = {
  overdue: (l) => `รายการ #${l.id} เกินกำหนดคืนแล้ว ${-l.days_left} วัน กรุณาคืนโดยเร็ว`,
  due_today: (l) => `รายการ #${l.id} ถึงกำหนดคืนวันนี้`,
  due_soon: (l) => `รายการ #${l.id} ใกล้ถึงกำหนดคืน (${formatDate(l.due_date)})`,
}

/** แจ้งเตือนกำหนดคืน แสดงทุกหน้าของผู้ใช้งาน */
export default function DueAlerts() {
  const [data] = useData('loans/mine', 60000)
  return data?.loans.filter((l) => l.alert).map((l) => (
    <a key={l.id} href="#mine" role="alert"
      className={`block rounded-xl border p-3 text-sm font-medium ${l.alert === 'overdue' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
      {TEXT[l.alert](l)}
    </a>
  )) || null
}
