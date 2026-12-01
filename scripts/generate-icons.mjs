// Génère les icônes PWA (PNG) sans dépendance : node scripts/generate-icons.mjs
// Dessin = public/icon.svg (barre + montant + pastille violette sur fond #09090B), rastérisé avec suréchantillonnage 4x4.
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const BG = [9, 9, 11]
const VIOLET = [139, 92, 246]
const WHITE = [237, 237, 240]

// Coordonnées dans un repère 512x512
const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r)
  const cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
}
const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r

/** Retourne la couleur [r,g,b,a] d'un point du repère 512. `full` = fond plein sans coins arrondis (maskable / Apple). */
function shade(x, y, full) {
  if (!full && !inRoundRect(x, y, 0, 0, 512, 512, 96)) return [0, 0, 0, 0]
  if (inRoundRect(x, y, 96, 150, 416, 186, 18) || (x >= 236 && x <= 276 && y >= 186 && y <= 376)) return [...VIOLET, 255]
  if (inCircle(x, y, 256, 400, 26)) return [...WHITE, 255]
  return [...BG, 255]
}

function render(size, full) {
  const SS = 4
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0 // filtre PNG « none »
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = shade(((px + (sx + 0.5) / SS) / size) * 512, ((py + (sy + 0.5) / SS) / size) * 512, full)
          r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]
        }
      }
      const o = py * (size * 4 + 1) + 1 + px * 4
      if (a > 0) { raw[o] = Math.round(r / a); raw[o + 1] = Math.round(g / a); raw[o + 2] = Math.round(b / a) }
      raw[o + 3] = Math.round(a / (SS * SS))
    }
  }
  return raw
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, full) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6 // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(render(size, full), { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public/icons', { recursive: true })
const out = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true], // contenu dans la zone de sécurité (80 %)
  ['apple-touch-icon.png', 180, true], // iOS applique son propre masque : fond plein obligatoire
]
for (const [name, size, full] of out) {
  writeFileSync(`public/icons/${name}`, png(size, full))
  console.log('écrit public/icons/' + name)
}
