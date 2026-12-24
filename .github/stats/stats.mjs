// Draws assets/stats-dark.svg and assets/stats-light.svg from live GitHub data.
import { readFileSync, writeFileSync } from 'node:fs'

const login = process.env.LOGIN || 'zeeshan-ahmad-khan'
const glyphs = JSON.parse(readFileSync(new URL('./glyphs.json', import.meta.url)))

async function load() {
  if (process.env.SAMPLE) return JSON.parse(readFileSync(process.env.SAMPLE))
  const query = `query($login:String!){user(login:$login){createdAt
    contributionsCollection{contributionCalendar{totalContributions}}
    repositories(first:100,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){totalCount
      nodes{stargazerCount languages(first:20){edges{size node{name}}}}}}}`
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login } }),
  })
  const json = await res.json()
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json))
  return json.data.user
}

const user = await load()
const repos = user.repositories.nodes
const bytes = {}
for (const r of repos) for (const e of r.languages.edges) bytes[e.node.name] = (bytes[e.node.name] || 0) + e.size
const total = Object.values(bytes).reduce((a, b) => a + b, 0) || 1
const langs = Object.entries(bytes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, n]) => [name, (100 * n) / total]).filter((l) => l[1] >= 0.1)
const years = Math.floor((Date.now() - new Date(user.createdAt)) / 31557600000)
const stats = [
  ['Yearly contributions', user.contributionsCollection.contributionCalendar.totalContributions],
  ['Stars earned', repos.reduce((a, r) => a + r.stargazerCount, 0)],
  ['Public repos', user.repositories.totalCount],
  ['Years on GitHub', years],
]

const f = (n) => +n.toFixed(2)
const text = (s, x, y, size, fill) => {
  let out = ''
  for (const ch of s) {
    const g = glyphs.text[ch] || glyphs.text['-']
    if (g[0]) out += `<path transform="translate(${f(x)} ${y}) scale(${size / 100})" d="${g[0]}"/>`
    x += (g[1] * size) / 100
  }
  return `<g fill="${fill}">${out}</g>`
}
const themes = {
  dark: { bg: '#0B0C10', ink: '#F1F3F6', mut: '#9AA2B1', line: '#2A2E39', langs: ['#1D63F0', '#5E90F7', '#9BBBFB', '#D3E0FE', '#6B7385', '#3D4454'] },
  light: { bg: '#F1F3F6', ink: '#12141A', mut: '#474D5A', line: '#CBD0DA', langs: ['#1D63F0', '#12141A', '#6E9BF8', '#7A8496', '#A9C4FC', '#B4BBC8'] },
}

for (const [name, c] of Object.entries(themes)) {
  const S = 118, STEP = 140, D = 9
  let css = '', body = '', labels = '', n = 0
  const defs = Object.entries(glyphs.num).map(([d, g]) => `<path id="n${d}" transform="scale(${S / 100})" d="${g[0]}"/>`).join('')
  stats.forEach(([label, value], i) => {
    let x = 44 + i * 286
    labels += text(label, x, 70, 25, c.mut)
    x -= 4
    for (const ch of String(value)) {
      const d = +ch, w = (glyphs.num[ch][1] * S) / 100, id = `d${n}`, s = 4 + n * 1.2
      css += `@keyframes ${id}{0%,${f(s)}%{transform:none;animation-timing-function:cubic-bezier(.2,.8,.2,1)}${f(s + 16)}%,94%{transform:translateY(${-d * STEP}px);animation-timing-function:cubic-bezier(.6,0,.3,1)}100%{transform:none}}.${id}{transform:translateY(${-d * STEP}px);animation:${id} ${D}s infinite}`
      let col = ''
      for (let k = 0; k <= d; k++) col += `<use href="#n${k}" x="${f((w - (glyphs.num[k][1] * S) / 100) / 2)}" y="${k * STEP}"/>`
      body += `<g transform="translate(${f(x)} 184)"><g class="${id}">${col}</g></g>`
      x += w - 5
      n++
    }
  })
  body = `${labels}<g fill="${c.ink}"><g clip-path="url(#w)">${body}</g></g>`
  const shown = langs.reduce((a, l) => a + l[1], 0)
  let x = 44
  css += `@keyframes b{0%,8%{transform:scaleX(0);animation-timing-function:cubic-bezier(.2,.8,.2,1)}34%,94%{transform:scaleX(1)}100%{transform:scaleX(0)}}.b{transform-origin:44px 0;animation:b ${D}s infinite}`
  let bar = ''
  langs.forEach(([lang, pct], i) => {
    const w = (1112 * pct) / shown
    bar += `<rect x="${f(x)}" y="252" width="${f(Math.max(w - 4, 2))}" height="26" rx="${Math.min(6, w / 4).toFixed(1)}" fill="${c.langs[i]}"/>`
    x += w
    const lx = 44 + (i % 3) * 381, ly = 338 + Math.floor(i / 3) * 48
    body += `<circle cx="${lx + 9}" cy="${ly - 9}" r="9" fill="${c.langs[i]}"/>` + text(lang, lx + 32, ly, 27, c.ink) + text(pct.toFixed(1) + '%', lx + 200, ly, 27, c.mut)
  })
  const H = langs.length > 3 ? 424 : 376
  const label = `GitHub stats. ${stats.map(([l, v]) => `${l}: ${v}`).join('. ')}. Languages: ${langs.map(([l, p]) => `${l} ${p.toFixed(1)}%`).join(', ')}.`
  writeFileSync(`assets/stats-${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 ${H}" role="img" aria-label="${label}"><style>${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style><defs>${defs}<clipPath id="w"><rect y="90" width="1200" height="110"/></clipPath></defs><rect width="1200" height="${H}" rx="20" fill="${c.bg}"/>${body}<g class="b">${bar}</g></svg>\n`)
}
console.log(stats, langs)
