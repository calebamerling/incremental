// Plays the built file in a real browser. npm run build first. Screenshots go to the folder given as the first argument.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { build } from 'esbuild'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
let pw; try { pw = require('playwright') } catch { pw = require(execFileSync('npm', ['root', '-g']).toString().trim() + '/playwright') }
const shots = process.argv[2] ?? 'dist/shots'; mkdirSync(shots, { recursive: true })
await build({ entryPoints: ['tools/fixtures.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'node_modules/.cache/fixtures.mjs', logLevel: 'error' })
const codes = JSON.parse(execFileSync('node', ['node_modules/.cache/fixtures.mjs'], { maxBuffer: 1e7 }))
const url = 'file://' + resolve('dist/machine.html')
const browser = await pw.chromium.launch()
let failed = 0
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + more}`); if (!ok) failed++ }
async function open(opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.setDefaultTimeout(5000); await page.goto(url); await page.waitForTimeout(300)
  const at = async (x, y, w = 8, h = 6) => { const b = await page.locator('#grid').boundingBox(); const c = Math.floor(Math.min((b.width - 20) / w, (b.height - 20) / h, 92)); return [b.x + Math.round((b.width - c * w) / 2) + (x + .5) * c, b.y + Math.round((b.height - c * h) / 2) + (y + .5) * c] }
  const act = (a, arg) => page.locator(`[data-act="${a}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}`).first()
  const cell = async (x, y, w, h) => { const [a, b] = await at(x, y, w, h); opts.hasTouch ? await page.touchscreen.tap(a, b) : await page.mouse.click(a, b) }
  const text = s => page.locator(s).innerText()
  const import_ = async code => { await act('tab', 'menu').click(); await page.fill('#code', code); await act('load').click(); await page.waitForTimeout(300) }
  return { ctx, page, errors, at, act, cell, text, import_ }
}

async function computer() {
  const t = await open({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }), { page, act, cell, text } = t
  check('starts with a goal', /Place the spinner/.test(await text('#info')))
  await page.screenshot({ path: `${shots}/1-start.png` })
  await act('pick', 'spinner').click(); await cell(3, 3)
  for (let i = 0; i < 4; i++) await page.keyboard.press('Space')
  await page.waitForTimeout(6000)
  check('winding the crank earns money', /Get a spinner up|Wind the crank and earn/.test(await text('#info')), await text('#info'))
  const before = await text('#top .money')
  await act('pick', 'small').click(); const [hx, hy] = await t.at(6, 1); await page.mouse.move(hx, hy); await page.waitForTimeout(100); await page.mouse.click(hx, hy); await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z'); await page.waitForTimeout(400)
  check('undo gives the money back', Number(await text('#top .money')) >= Number(before), `${before} -> ${await text('#top .money')}`)
  await t.import_(codes.mid)
  check('a code loads', /Machine/.test(await text('#tabs')) && Number((await text('#top .money')).replace(/\D/g, '')) > 4000)
  await page.waitForTimeout(2500); await cell(5, 1); await page.waitForTimeout(400)
  check('a part shows its state', /Ideal speed[\s\S]*Deep stroke/.test(await text('#info')), await text('#info'))
  await page.screenshot({ path: `${shots}/2-running.png` })
  const [x1, y1] = await t.at(6, 1), [x2, y2] = await t.at(7, 1)
  await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 6 }); await page.mouse.up(); await cell(7, 1); await page.waitForTimeout(350)
  check('dragging moves a part', /^[\s\S]*Press/.test(await text('#info')))
  await cell(2, 1); await page.waitForTimeout(300); await act('askrepair').click(); await page.waitForTimeout(100)
  check('repair explains what is lost', /It loses Daydreams/.test(await text('#info')), await text('#info'))
  await act('norepair').click()
  await act('tab', 'melt').click(); await page.waitForTimeout(200); await act('askmelt').click(); await page.locator('.keeps button').first().click()
  await page.screenshot({ path: `${shots}/3-melt-dialog.png` })
  await act('domelt').click(); await page.waitForTimeout(400)
  check('Melt pays Slag and opens the tree', /Precision[\s\S]*Workshop/.test(await text('#page')) && /Slag/.test(await text('#top')))
  await act('node', 'o1').click(); await page.waitForTimeout(200)
  check('a second branch costs 4 times as much', /Would cost 4 times/.test(await text('#page')))
  await page.screenshot({ path: `${shots}/4-melt.png` })
  await page.reload(); await page.waitForTimeout(500)
  check('the game survives a reload', /Slag/.test(await text('#top')) && /keepsake/.test(await text('#shop')))
  await page.screenshot({ path: `${shots}/5-outline.png` })
  await t.import_(codes.late); await act('tab', 'foundry').click(); await page.waitForTimeout(200); await act('cast').click(); await page.waitForTimeout(600)
  await page.screenshot({ path: `${shots}/6-foundry.png` })
  check('the Foundry runs', /Heat/.test(await text('#page')))
  await act('tab', 'menu').click(); for (let i = 0; i < 7; i++) await act('version').click()
  check('the speed control works', /×\d+/.test(await text('#top')))
  await act('tab', 'foundry').click(); await page.waitForTimeout(8000)
  check('a cast part arrives', /cast so far/.test(await text('#page')), await text('#page'))
  await act('tab', 'menu').click(); await page.fill('#code', 'nonsense'); await act('load').click(); await page.waitForTimeout(100)
  check('a bad code is refused politely', /not a save/.test(await text('#toasts')))
  await act('tab', 'machine').click(); await page.locator('#grid').focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(100)
  const two = await t.ctx.newPage(); await two.goto(url); await page.waitForTimeout(300)
  check('a second window pauses the first', await page.locator('#dialog').evaluate(d => d.open))
  check('no errors on a computer', !t.errors.length, t.errors.join(' | '))
}
async function phone() {
  const t = await open({ ...pw.devices['iPhone 13'] }), { page, act, cell, text } = t
  await act('pick', 'spinner').tap(); await cell(3, 3); await page.waitForTimeout(300); await act('wind').tap(); await act('wind').tap(); await page.waitForTimeout(2500)
  check('phone: placing and winding earn money', !/^0 a second/.test((await text('#top')).split('\n')[1] ?? ''))
  await t.import_(codes.mid); await page.waitForTimeout(1500); await cell(5, 1); await page.waitForTimeout(400)
  await page.screenshot({ path: `${shots}/7-phone.png` })
  check('phone: nothing spills sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await act('tab', 'melt').tap(); await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/8-phone-melt.png` })
  check('no errors on a phone', !t.errors.length, t.errors.join(' | '))
}
for (const r of await Promise.allSettled([computer(), phone()])) if (r.status === 'rejected') { failed++; console.log('FAIL', r.reason.message) }
await browser.close()
process.exit(failed ? 1 : 0)
