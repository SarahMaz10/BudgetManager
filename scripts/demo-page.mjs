// Assemble la version de test en une seule page HTML (JS et CSS intégrés), prête à partager.
// Usage : npm run demo  →  dist-demo/secret-demo.html
import { readFile, writeFile } from 'node:fs/promises'

const dir = new URL('../dist-demo/', import.meta.url)
const html = await readFile(new URL('index.html', dir), 'utf8')

const asset = (pattern, kind) => {
  const match = html.match(pattern)
  if (!match) throw new Error(`Fichier ${kind} introuvable dans dist-demo/index.html`)
  return new URL(match[1].replace(/^\.?\//, ''), dir)
}

const js = (await readFile(asset(/<script[^>]+src="([^"]+\.js)"/, 'JS'), 'utf8')).replace(/<\/script/gi, '<\\/script')
const css = await readFile(asset(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css)"/, 'CSS'), 'utf8')

const page = `<title>Secret démo</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="theme-color" content="#070B18">
<style>${css}</style>
<div id="root"></div>
<script type="module">${js}</script>
`

await writeFile(new URL('secret-demo.html', dir), page)
console.log(`✓ dist-demo/secret-demo.html (${Math.round(page.length / 1024)} Ko)`)
