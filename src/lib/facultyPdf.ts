import type { FacultyLink } from './types'

/** Builds a printable PDF of voting links (name, clickable link, QR) and downloads it. */
export async function downloadFacultyLinksPdf(links: FacultyLink[], urlFor: (token: string) => string) {
  const [{ jsPDF }, QR] = await Promise.all([import('jspdf'), import('qrcode')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 15
  const rowH = 44
  const navy: [number, number, number] = [0, 40, 125]
  const gold: [number, number, number] = [255, 199, 44]

  const header = (page: number) => {
    doc.setFillColor(...navy)
    doc.rect(0, 0, W, 26, 'F')
    doc.setFillColor(...gold)
    doc.rect(0, 26, W, 1.2, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('times', 'bold')
    doc.setFontSize(18)
    doc.text('Mr. & Ms. SCS 2026 — Faculty Choice Award', M, 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(255, 224, 129)
    doc.text('Official voting links · one link per faculty member · each link works once', M, 19)
    doc.setTextColor(120)
    doc.text(`Page ${page}`, W - M, 290, { align: 'right' })
    doc.text('Confidential — do not share this link with anyone else.', M, 290)
  }

  let page = 1
  header(page)
  let y = 36
  for (const l of links) {
    if (y + rowH > 282) {
      doc.addPage()
      page += 1
      header(page)
      y = 36
    }
    const url = urlFor(l.link_token)
    doc.setDrawColor(201, 214, 239)
    doc.setFillColor(250, 252, 255)
    doc.roundedRect(M, y, W - 2 * M, rowH - 4, 2, 2, 'FD')
    doc.setFillColor(...gold)
    doc.rect(M, y + 2, 1.4, rowH - 8, 'F')

    doc.setTextColor(...navy)
    doc.setFont('times', 'bold')
    doc.setFontSize(15)
    doc.text(l.faculty_name, M + 6, y + 9, { maxWidth: W - 2 * M - 48 })

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100)
    doc.text('Voting link', M + 6, y + 16)
    doc.setFontSize(8.5)
    doc.setTextColor(0, 51, 160)
    const lines = doc.splitTextToSize(url, W - 2 * M - 48) as string[]
    lines.forEach((ln, i) => doc.textWithLink(ln, M + 6, y + 21 + i * 4.2, { url }))
    doc.setTextColor(100)
    doc.setFontSize(8)
    doc.text('Choose 1 Mister and 1 Miss. One-time use.', M + 6, y + rowH - 8)

    const qr = await QR.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: 'M' })
    doc.addImage(qr, 'PNG', W - M - 33, y + 3, 30, 30)
    y += rowH
  }
  doc.save('faculty-choice-voting-links.pdf')
}
