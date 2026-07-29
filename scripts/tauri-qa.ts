import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright-core'

const root = path.resolve(import.meta.dirname, '..')
const output = path.resolve(root, '..', '..', 'work', 'qa', 'bongo-cat-desk-buddy')

fs.mkdirSync(output, { recursive: true })

const browser = await chromium.connectOverCDP(
  process.env.BONGO_CDP_URL ?? 'http://127.0.0.1:9223',
)
const pages = browser.contexts().flatMap(context => context.pages())
const main = pages.find(page => page.url().endsWith('/#/'))
const preference = pages.find(page => page.url().includes('/#/preference'))
const reminderPopup = pages.find(page => page.url().includes('/#/reminder-popup'))
const quickNote = pages.find(page => page.url().includes('/#/quick-note'))

if (!main || !preference || !reminderPopup || !quickNote) {
  throw new Error(`Expected four Tauri pages, found: ${pages.map(page => page.url()).join(', ')}`)
}

const stylesReady = await main.evaluate(() => {
  const root = document.querySelector<HTMLElement>('#app > div')

  return root ? getComputedStyle(root).position === 'relative' : false
})

if (!stylesReady) {
  await Promise.all([main, preference, reminderPopup, quickNote].map(page => page.reload()))
}

const errors: string[] = []

for (const page of [main, preference, reminderPopup, quickNote]) {
  page.on('pageerror', error => errors.push(`${page.url()}: ${error.message}`))
}

async function emitEvent(event: string, payload: unknown) {
  await main.evaluate(async ({ event, payload }) => {
    const internals = (window as typeof window & {
      __TAURI_INTERNALS__: {
        invoke: (command: string, args: unknown) => Promise<unknown>
      }
    }).__TAURI_INTERNALS__

    await internals.invoke('plugin:event|emit', { event, payload })
  }, { event, payload })
}

async function deleteReminder(title: string) {
  await emitEvent('open-reminders', null)

  const reminderText = preference.getByText(title, { exact: true })

  if (!await reminderText.count()) return

  const reminderRow = reminderText.locator('xpath=ancestor::div[contains(@class,"rounded-lg")][1]')

  await reminderRow.locator('button').last().click()
  await preference.locator('.ant-popconfirm-buttons .ant-btn-primary').click()
  await reminderText.waitFor({ state: 'detached' })
}

await main.waitForSelector('#live2dCanvas')
await main.getByTestId('pet-loading').waitFor({ state: 'hidden', timeout: 30_000 })

const mainScreenshotPath = path.join(output, 'main-live2d.png')
let mainScreenshotSize = 0

for (let attempt = 0; attempt < 40; attempt += 1) {
  await main.screenshot({ path: mainScreenshotPath })
  mainScreenshotSize = fs.statSync(mainScreenshotPath).size

  if (mainScreenshotSize >= 90_000) break

  await main.waitForTimeout(250)
}

const mainState = await main.evaluate(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('#live2dCanvas')
  const canvasRect = canvas?.getBoundingClientRect()

  return {
    canvasWidth: canvas?.width ?? 0,
    canvasHeight: canvas?.height ?? 0,
    canvasRect: canvasRect
      ? {
          x: canvasRect.x,
          y: canvasRect.y,
          width: canvasRect.width,
          height: canvasRect.height,
        }
      : null,
    viewportWidth: innerWidth,
    viewportHeight: innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
  }
})

const keyOverlay = main.locator('img[src*="KeyA.png"]')

await emitEvent('device-changed', { kind: 'KeyboardPress', value: 'KeyA' })
await keyOverlay.waitFor({ state: 'visible', timeout: 5_000 })
await main.screenshot({ path: path.join(output, 'main-key-a.png') })
await emitEvent('device-changed', { kind: 'KeyboardRelease', value: 'KeyA' })
await keyOverlay.waitFor({ state: 'detached', timeout: 5_000 })

await emitEvent('device-changed', { kind: 'MousePress', value: 'Left' })
await main.waitForTimeout(300)
await main.screenshot({ path: path.join(output, 'main-mouse-left.png') })
await emitEvent('device-changed', { kind: 'MouseRelease', value: 'Left' })

const quickTitle = `QA 快速记录 ${Date.now()}`
const dueTitle = `QA 弹窗提醒 ${Date.now()}`
const qaProcessPath = path.join(os.tmpdir(), `bongo-qa-background-${process.pid}.exe`)
fs.copyFileSync(process.execPath, qaProcessPath)
const qaChild = spawn(qaProcessPath, ['-e', 'setInterval(() => {}, 1000)'], {
  stdio: 'ignore',
  windowsHide: true,
})
let adjustedWindow = false

try {
  await emitEvent('show-window', 'quick-note')
  await quickNote.getByTestId('quick-note').waitFor({ state: 'visible' })
  await quickNote.getByRole('button', { name: '自定义', exact: true }).click()
  await quickNote.screenshot({ path: path.join(output, 'quick-note-custom.png') })
  await quickNote.getByRole('button', { name: '15 分钟', exact: true }).click()
  await quickNote.getByPlaceholder('现在记下要做的事情', { exact: true }).fill(quickTitle)
  await quickNote.getByRole('button', { name: '添加提醒', exact: true }).click()

  const shortcutRegistration = await preference.evaluate(async () => {
    const internals = (window as typeof window & {
      __TAURI_INTERNALS__: {
        invoke: (command: string, args: unknown) => Promise<boolean>
      }
    }).__TAURI_INTERNALS__

    const isRegistered = (shortcut: string) => {
      return internals.invoke('plugin:global-shortcut|is_registered', { shortcut })
    }

    const quickReminder = await isRegistered('Control+Alt+R')

    return { quickReminder }
  })

  if (!shortcutRegistration.quickReminder) errors.push('Quick reminder shortcut is not registered')

  await emitEvent('open-reminders', null)
  await preference.getByText(quickTitle, { exact: true }).waitFor({ state: 'visible' })
  await preference.screenshot({ path: path.join(output, 'preference-quick-reminder.png') })
  await deleteReminder(quickTitle)

  await emitEvent('create-reminder', {
    id: `qa-due-${Date.now()}`,
    title: dueTitle,
    scheduledAt: Date.now() + 1_000,
    repeat: 'once',
    enabled: true,
  })
  await reminderPopup.getByText(dueTitle, { exact: true }).waitFor({ state: 'visible', timeout: 15_000 })
  await reminderPopup.screenshot({ path: path.join(output, 'reminder-popup-due.png') })
  await reminderPopup.getByRole('button', { name: '10 分钟后', exact: true }).click()
  await preference.getByText(dueTitle, { exact: true }).waitFor({ state: 'visible' })
  await deleteReminder(dueTitle)

  await emitEvent('open-focus', null)
  await preference.getByTestId('focus-countdown').waitFor({ state: 'visible' })
  await preference.screenshot({ path: path.join(output, 'focus-settings.png') })
  await emitEvent('focus-command', { type: 'reset' })
  await emitEvent('focus-command', { type: 'skip' })
  await main.waitForTimeout(500)
  await main.screenshot({ path: path.join(output, 'focus-resting.png') })
  await main.waitForTimeout(1_900)
  await main.screenshot({ path: path.join(output, 'focus-stretch.png') })
  await emitEvent('focus-command', { type: 'reset' })

  await emitEvent('open-maintenance', null)
  await preference.getByText('智能一键加速', { exact: true }).waitFor({ state: 'visible' })
  await preference.getByText('用户临时文件', { exact: true }).waitFor({ state: 'visible', timeout: 60_000 })
  await preference.screenshot({ path: path.join(output, 'maintenance-settings.png') })
  await preference.getByText('C 盘缓存清理', { exact: true }).scrollIntoViewIfNeeded()
  await preference.screenshot({ path: path.join(output, 'maintenance-cache-settings.png') })

  const processAudit = await preference.evaluate(async (qaProcessPath) => {
    const internals = (window as typeof window & {
      __TAURI_INTERNALS__: {
        invoke: (command: string, args?: unknown) => Promise<unknown>
      }
    }).__TAURI_INTERNALS__
    const software = await internals.invoke('list_user_processes') as Array<{
      id: string
      name: string
      executablePath: string
      recommended: boolean
    }>
    const normalizedTestPath = qaProcessPath.toLowerCase()
    const testSoftware = software.find(item => item.executablePath.toLowerCase() === normalizedTestPath)

    return {
      testSoftware,
      systemPaths: software
        .filter(item => item.executablePath.toLowerCase().startsWith('c:\\windows\\'))
        .map(item => item.executablePath),
      containsPet: software.some(item => item.name.toLowerCase().includes('bongo-cat')),
    }
  }, qaProcessPath)

  if (!processAudit.testSoftware) errors.push('Dedicated QA background process was not listed')
  if (processAudit.systemPaths.length) errors.push(`System processes were listed: ${processAudit.systemPaths.join(', ')}`)
  if (processAudit.containsPet) errors.push('The pet process was listed as closable software')

  await emitEvent('maintenance-active', { active: true, operation: 'close' })
  await main.getByTestId('maintenance-brush').waitFor({ state: 'visible' })
  await main.screenshot({ path: path.join(output, 'maintenance-brush.png') })
  await main.waitForTimeout(500)
  await main.screenshot({ path: path.join(output, 'maintenance-brush-sweep.png') })

  if (processAudit.testSoftware) {
    const closeResult = await preference.evaluate(async (softwareId) => {
      const internals = (window as typeof window & {
        __TAURI_INTERNALS__: {
          invoke: (command: string, args: unknown) => Promise<unknown>
        }
      }).__TAURI_INTERNALS__

      return await internals.invoke('close_user_processes', { softwareIds: [softwareId] }) as {
        closedProcesses: number
        failedProcesses: number
      }
    }, processAudit.testSoftware.id)

    if (closeResult.closedProcesses !== 1 || closeResult.failedProcesses !== 0) {
      errors.push(`Dedicated process close failed: ${JSON.stringify(closeResult)}`)
    }
  }

  await emitEvent('maintenance-active', { active: false, operation: 'close' })
  await main.getByTestId('maintenance-brush').waitFor({ state: 'detached' })

  await emitEvent('open-cat-settings', null)
  const sizeRow = preference.getByText('窗口尺寸', { exact: true })
    .locator('xpath=ancestor::div[contains(@class,"bg-elevated")][1]')
  const opacityRow = preference.getByText('不透明度', { exact: true })
    .locator('xpath=ancestor::div[contains(@class,"bg-elevated")][1]')

  await sizeRow.locator('input').fill('87')
  await sizeRow.locator('input').press('Enter')
  await opacityRow.locator('input').fill('73')
  await opacityRow.locator('input').press('Enter')
  adjustedWindow = true
  await main.waitForTimeout(500)

  const adjustedState = await main.evaluate(() => ({
    width: outerWidth,
    height: outerHeight,
    opacity: getComputedStyle(document.querySelector<HTMLElement>('#app > div')!).opacity,
  }))

  if (adjustedState.width !== 532 || adjustedState.height !== 308 || adjustedState.opacity !== '0.73') {
    errors.push(`Continuous window controls failed: ${JSON.stringify(adjustedState)}`)
  }

  await preference.screenshot({ path: path.join(output, 'window-controls.png') })
  await sizeRow.locator('input').fill('100')
  await sizeRow.locator('input').press('Enter')
  await opacityRow.locator('input').fill('100')
  await opacityRow.locator('input').press('Enter')
  adjustedWindow = false
  await main.waitForTimeout(500)
  await preference.getByText('桌面边缘停靠', { exact: true }).scrollIntoViewIfNeeded()
  await preference.screenshot({ path: path.join(output, 'window-docking.png') })
  await emitEvent('dock-main-window', 'right')
  await main.waitForTimeout(700)

  const dockState = await main.evaluate(() => ({
    rightGap: screen.availLeft + screen.availWidth - screenX - outerWidth,
  }))

  if (Math.abs(dockState.rightGap) > 1) {
    errors.push(`Right edge docking failed: ${JSON.stringify(dockState)}`)
  }
} finally {
  await emitEvent('device-changed', { kind: 'KeyboardRelease', value: 'KeyA' })
  await emitEvent('device-changed', { kind: 'MouseRelease', value: 'Left' })
  await emitEvent('focus-command', { type: 'reset' })
  await emitEvent('maintenance-active', { active: false, operation: 'close' })

  if (qaChild.exitCode === null) {
    qaChild.kill()
    await new Promise(resolve => qaChild.once('exit', resolve))
  }
  fs.rmSync(qaProcessPath, { force: true })

  if (adjustedWindow) {
    await emitEvent('open-cat-settings', null)

    const sizeRow = preference.getByText('窗口尺寸', { exact: true })
      .locator('xpath=ancestor::div[contains(@class,"bg-elevated")][1]')
    const opacityRow = preference.getByText('不透明度', { exact: true })
      .locator('xpath=ancestor::div[contains(@class,"bg-elevated")][1]')

    await sizeRow.locator('input').fill('100')
    await sizeRow.locator('input').press('Enter')
    await opacityRow.locator('input').fill('100')
    await opacityRow.locator('input').press('Enter')
  }

  await deleteReminder(quickTitle)
  await deleteReminder(dueTitle)
}

if (mainState.canvasWidth === 0 || mainState.canvasHeight === 0) {
  errors.push(`Live2D canvas is empty: ${JSON.stringify(mainState)}`)
}

if (mainScreenshotSize < 90_000) {
  errors.push(`Live2D frame did not render: ${mainScreenshotSize} bytes`)
}

if (
  mainState.scrollWidth !== mainState.viewportWidth
  || mainState.scrollHeight !== mainState.viewportHeight
  || mainState.canvasRect?.x !== 0
  || mainState.canvasRect?.y !== 0
  || mainState.canvasRect?.width !== mainState.viewportWidth
  || mainState.canvasRect?.height !== mainState.viewportHeight
) {
  errors.push(`Main window does not fit its viewport: ${JSON.stringify(mainState)}`)
}

if (errors.length) throw new Error(errors.join('\n'))

console.log(JSON.stringify({ ok: true, output, mainState }, null, 2))
process.exit(0)
