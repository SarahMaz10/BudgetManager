// Génère les icônes de l'appli (iPhone, Android, favicon) à partir de assets/icon.svg
// Usage : npm run icons
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = new URL('../', import.meta.url)
const out = name => fileURLToPath(new URL(`public/${name}`, root))

const svg = await readFile(new URL('assets/icon.svg', root), 'utf8')

// Version "maskable" : le dessin rétréci pour rester dans la zone sûre des icônes rondes
const maskable = svg
  .replace('<g filter="url(#shadow)">', '<g transform="translate(512 512) scale(.78) translate(-512 -512)"><g filter="url(#shadow)">')
  .replace(/<\/svg>\s*$/, '</g></svg>')

const pngs = [
  ['apple-touch-icon.png', 180, svg],
  ['icon-192.png', 192, svg],
  ['icon-512.png', 512, svg],
  ['icon-maskable-512.png', 512, maskable],
]

for (const [name, size, source] of pngs) {
  await sharp(Buffer.from(source)).resize(size, size).png().toFile(out(name))
  console.log(`✓ ${name}`)
}

const favicon = svg.replace('<rect width="1024" height="1024" fill="url(#bg)"/>', '<rect width="1024" height="1024" rx="230" fill="url(#bg)"/>')
await writeFile(out('favicon.svg'), favicon)
console.log('✓ favicon.svg')
