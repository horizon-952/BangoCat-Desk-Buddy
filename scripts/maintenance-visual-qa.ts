import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright-core'

const root = path.resolve(import.meta.dirname, '..')
const output = path.resolve(root, '..', '..', 'work', 'qa', 'bongo-cat-desk-buddy')
fs.mkdirSync(output, { recursive: true })

const browser = await chromium.connectOverCDP(
  process.env.BONGO_CDP_URL ?? 'http://127.0.0.1:9223',
)
const main = browser.contexts()
  .flatMap(context => context.pages())
  .find(page => page.url().endsWith('/#/'))

if (!main) throw new Error('Main pet window was not found')

await main.waitForSelector('#live2dCanvas')
await main.getByTestId('pet-loading').waitFor({ state: 'hidden', timeout: 30_000 })
await main.waitForTimeout(250)

async function emitMaintenance(active: boolean) {
  await main!.evaluate(async (active) => {
    const internals = (window as typeof window & {
      __TAURI_INTERNALS__: {
        invoke: (command: string, args: unknown) => Promise<unknown>
      }
    }).__TAURI_INTERNALS__

    await internals.invoke('plugin:event|emit', {
      event: 'maintenance-active',
      payload: { active, operation: 'cache' },
    })
  }, active)
}

async function getBrushState() {
  return await main!.getByTestId('maintenance-brush').evaluate((brush) => {
    const rect = brush.getBoundingClientRect()
    const style = getComputedStyle(brush)

    return {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      left: style.left,
      transform: style.transform,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    }
  })
}

await emitMaintenance(false)
await main.getByTestId('maintenance-brush').waitFor({ state: 'detached' })
await main.waitForTimeout(200)
await main.screenshot({ path: path.join(output, 'maintenance-before.png') })
await emitMaintenance(true)
await main.getByTestId('maintenance-brush').waitFor({ state: 'visible' })
await main.waitForTimeout(180)
const sweepLeftState = await getBrushState()
const dustState = await main.getByTestId('maintenance-dust').evaluate((dust) => {
  const rect = dust.getBoundingClientRect()
  const particles = [...dust.querySelectorAll('span')].map((particle) => {
    const particleRect = particle.getBoundingClientRect()
    const style = getComputedStyle(particle)

    return {
      x: Math.round(particleRect.x),
      y: Math.round(particleRect.y),
      width: Math.round(particleRect.width),
      height: Math.round(particleRect.height),
      opacity: style.opacity,
    }
  })

  return {
    rect: {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
    zIndex: getComputedStyle(dust).zIndex,
    particles,
  }
})
await main.screenshot({ path: path.join(output, 'maintenance-sweep-left.png') })
await main.waitForTimeout(540)
const sweepRightState = await getBrushState()
await main.screenshot({ path: path.join(output, 'maintenance-sweep-right.png') })
await emitMaintenance(false)
await main.getByTestId('maintenance-brush').waitFor({ state: 'detached' })
await main.waitForTimeout(250)
await main.screenshot({ path: path.join(output, 'maintenance-after.png') })

console.log(JSON.stringify({ ok: true, output, sweepLeftState, sweepRightState, dustState }, null, 2))
process.exit(0)
