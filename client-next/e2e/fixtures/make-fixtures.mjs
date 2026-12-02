// Regenerates the preview fixtures: `node e2e/fixtures/make-fixtures.mjs`.
// three-pages.pdf: a hand-written PDF 1.4, three A6 pages, Helvetica text "Fixture page N".
// pixel.png: a 4x3 RGB image.
// `pdf()` is also used by the e2e helpers to build larger documents in memory.
import { writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const here = new URL('./', import.meta.url);

/** `count` A6 pages reading "Fixture page N"; `shapes` filled rectangles per page make it bigger and slower to render. */
export function pdf(count = 3, shapes = 0) {
  const pages = Array.from({ length: count }, (_, i) => i + 1);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((n) => `${2 + n * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const n of pages) {
    let text = `BT /F1 18 Tf 30 300 Td (Fixture page ${n}) Tj ET`;
    for (let i = 0; i < shapes; i++) text += `\n${(i * 7 + n) % 255 / 255} 0.5 0.5 rg ${(i * 13) % 280} ${(i * 29) % 280} 6 6 re f`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 298 420] /Resources << /Font << /F1 3 0 R >> >> /Contents ${3 + n * 2} 0 R >>`);
    objects.push(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

function png(width, height) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])));
    return Buffer.concat([len, Buffer.from(type), data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const rows = [];
  for (let y = 0; y < height; y++) {
    rows.push(0); // filter: none
    for (let x = 0; x < width; x++) rows.push(x * 60, y * 100, 160);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('three-pages.pdf', here), pdf());
  writeFileSync(new URL('pixel.png', here), png(4, 3));
}
