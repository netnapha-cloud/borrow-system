export async function api(route, body) {
  const options = { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } }
  if (body !== undefined) {
    options.method = 'POST'
    if (body instanceof FormData) options.body = body
    else {
      options.body = JSON.stringify(body)
      options.headers['Content-Type'] = 'application/json'
    }
  }
  const res = await fetch(`api/index.php?r=${route}`, options).catch(() => {
    throw new Error('ติดต่อเซิร์ฟเวอร์ไม่ได้')
  })
  const data = await res.json().catch(() => {
    throw new Error('เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ ตรวจสอบว่า Apache และ PHP ทำงานอยู่')
  })
  if (!res.ok) {
    if (res.status === 401 && route !== 'me') window.dispatchEvent(new Event('session-lost'))
    throw new Error(data.error || 'เกิดข้อผิดพลาด')
  }
  return data
}

export const qrUrl = (code) => `api/index.php?r=qr&code=${encodeURIComponent(code)}`
