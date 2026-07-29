import type { BrowserContext, Page } from 'playwright-core'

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
const context = browser.contexts()[0]
const preference = context.pages().find(page => page.url().includes('/#/preference'))

if (!preference) throw new Error('Preference window was not found')
await preference.waitForLoadState('domcontentloaded')

async function waitForPage(
  browserContext: BrowserContext,
  predicate: (page: Page) => boolean,
  timeout = 20_000,
) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const matched = browserContext.pages().find(predicate)
    if (matched) return matched
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error(`Timed out waiting for screenshot page: ${browserContext.pages().map(page => page.url()).join(', ')}`)
}

async function readShortcutValues() {
  return await preference!.evaluate(async () => {
    const modulePath = '/src/stores/shortcut.ts'
    const { useShortcutStore } = await import(/* @vite-ignore */ modulePath)
    const shortcutStore = useShortcutStore()
    return {
      screenshot: shortcutStore.screenshot,
      pasteImage: shortcutStore.pasteImage,
    }
  })
}

async function setShortcutValues(screenshot: string, pasteImage: string) {
  await preference!.evaluate(async ({ screenshot, pasteImage }) => {
    const modulePath = '/src/stores/shortcut.ts'
    const { useShortcutStore } = await import(/* @vite-ignore */ modulePath)
    const shortcutStore = useShortcutStore()
    shortcutStore.screenshot = screenshot
    shortcutStore.pasteImage = pasteImage
  }, { screenshot, pasteImage })
  await preference!.waitForTimeout(500)
}

async function readShortcutRegistration() {
  return await preference!.evaluate(async () => {
    const internals = (window as typeof window & {
      __TAURI_INTERNALS__: {
        invoke: (command: string, args?: unknown) => Promise<unknown>
      }
    }).__TAURI_INTERNALS__
    const [screenshot, pasteImage] = await Promise.all([
      internals.invoke('plugin:global-shortcut|is_registered', { shortcut: 'Control+Alt+S' }),
      internals.invoke('plugin:global-shortcut|is_registered', { shortcut: 'Control+Alt+V' }),
    ])
    return { screenshot, pasteImage }
  })
}

async function seedClipboardImage() {
  return await preference!.evaluate(async () => {
    const modulePath = '/src/utils/screenshot.ts?qa-clipboard-size=1'
    const screenshot = await import(/* @vite-ignore */ modulePath)
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 360
    const context = canvas.getContext('2d')!
    context.fillStyle = '#f4f7fb'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#1570ef'
    context.fillRect(28, 28, 584, 76)
    context.fillStyle = '#20242a'
    context.font = 'bold 32px sans-serif'
    context.fillText('BongoCat Screenshot QA', 46, 79)
    context.strokeStyle = '#ef3340'
    context.lineWidth = 8
    context.strokeRect(72, 148, 496, 148)
    await screenshot.writeBlobToClipboard(await screenshot.canvasToPngBlob(canvas))
    return { width: canvas.width, height: canvas.height }
  })
}

async function readClipboardSize() {
  return await preference!.evaluate(async () => {
    const modulePath = '/src/utils/screenshot.ts?qa-clipboard-size=1'
    const screenshot = await import(/* @vite-ignore */ modulePath)
    return await screenshot.getClipboardImageSize()
  })
}

async function closeDynamicWindows() {
  await preference!.evaluate(async () => {
    const modulePath = '/src/utils/screenshot.ts?qa-window-cleanup=1'
    const screenshot = await import(/* @vite-ignore */ modulePath)
    await Promise.all([
      screenshot.closeScreenshotCaptureWindows(),
      screenshot.closePinnedImageWindows(),
    ])
  }).catch(() => {})
}

const originalShortcuts = await readShortcutValues()

try {
  await closeDynamicWindows()
  await setShortcutValues('', '')
  const emptyRegistration = await readShortcutRegistration()
  if (emptyRegistration.screenshot || emptyRegistration.pasteImage) {
    throw new Error(`Empty shortcuts remained registered: ${JSON.stringify(emptyRegistration)}`)
  }

  await setShortcutValues('Control+Alt+S', 'Control+Alt+V')
  const registration = await readShortcutRegistration()
  if (!registration.screenshot || !registration.pasteImage) {
    throw new Error(`Configured shortcuts were not registered: ${JSON.stringify(registration)}`)
  }

  const sourceSize = await seedClipboardImage()
  await preference.evaluate(async () => {
    const modulePath = '/src/utils/screenshot.ts?qa-run=2'
    const screenshot = await import(/* @vite-ignore */ modulePath)
    await screenshot.pinClipboardImage()
  })

  const pin = await waitForPage(context, page => page.url().includes('/#/image-pin'))
  await pin.getByTestId('image-pin').waitFor({ state: 'visible' })
  await pin.getByTestId('pin-canvas').waitFor({ state: 'visible' })
  const initialPin = await pin.evaluate(() => ({
    viewport: { width: window.innerWidth, height: window.innerHeight },
    canvas: {
      width: (document.querySelector('[data-testid="pin-canvas"]') as HTMLCanvasElement).width,
      height: (document.querySelector('[data-testid="pin-canvas"]') as HTMLCanvasElement).height,
    },
  }))
  if (initialPin.viewport.width !== sourceSize.width || initialPin.viewport.height !== sourceSize.height) {
    throw new Error(`Pinned image was not opened at original size: ${JSON.stringify({ sourceSize, initialPin })}`)
  }
  if (initialPin.canvas.width !== sourceSize.width || initialPin.canvas.height !== sourceSize.height) {
    throw new Error(`Pinned canvas dimensions changed: ${JSON.stringify({ sourceSize, initialPin })}`)
  }
  if (context.pages().some(page => page.url().includes('/#/screenshot-editor'))) {
    throw new Error('A separate screenshot editor window was opened')
  }

  await pin.screenshot({ path: path.join(output, 'image-pin-original-size.png') })
  await pin.getByTestId('pin-edit').click()
  await pin.getByTestId('pin-edit-toolbar').waitFor({ state: 'visible' })
  const editingPin = await pin.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
  if (editingPin.width !== sourceSize.width || editingPin.height !== sourceSize.height + 50) {
    throw new Error(`Inline edit toolbar resized the image area: ${JSON.stringify({ sourceSize, editingPin })}`)
  }

  await pin.getByTestId('pin-tool-rectangle').click()
  const pinCanvasBox = await pin.getByTestId('pin-canvas').boundingBox()
  if (!pinCanvasBox) throw new Error('Pinned canvas has no bounding box')
  await pin.mouse.move(pinCanvasBox.x + 90, pinCanvasBox.y + 110)
  await pin.mouse.down()
  await pin.mouse.move(pinCanvasBox.x + 420, pinCanvasBox.y + 260, { steps: 8 })
  await pin.mouse.up()
  await pin.screenshot({ path: path.join(output, 'image-pin-inline-editor.png') })
  await pin.getByTestId('pin-edit-confirm').click()
  await pin.getByTestId('pin-edit-toolbar').waitFor({ state: 'detached' })
  await pin.waitForFunction(expectedHeight => window.innerHeight === expectedHeight, sourceSize.height)
  const finishedPin = await pin.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
  if (finishedPin.width !== sourceSize.width || finishedPin.height !== sourceSize.height) {
    throw new Error(`Pinned image did not restore its original window size: ${JSON.stringify(finishedPin)}`)
  }
  await pin.getByTestId('pin-close').click()

  await seedClipboardImage()
  const beforeCapture = await readClipboardSize()
  const firstCaptureStarted = performance.now()
  await preference.evaluate(async () => {
    const modulePath = '/src/utils/screenshot.ts?qa-memory-run=1'
    const screenshot = await import(/* @vite-ignore */ modulePath)
    await screenshot.captureScreenshot()
  })
  const firstCaptureReadyMs = Math.round(performance.now() - firstCaptureStarted)

  const capture = await waitForPage(context, page => page.url().includes('/#/screenshot-capture'))
  await capture.getByTestId('screenshot-capture').waitFor({ state: 'visible' })
  const stageBox = await capture.getByTestId('screenshot-capture').boundingBox()
  if (!stageBox) throw new Error('Capture stage has no bounding box')
  const start = { x: stageBox.x + stageBox.width * 0.2, y: stageBox.y + stageBox.height * 0.2 }
  const end = { x: stageBox.x + stageBox.width * 0.58, y: stageBox.y + stageBox.height * 0.58 }
  await capture.mouse.move(start.x, start.y)
  await capture.mouse.down()
  await capture.mouse.move(end.x, end.y, { steps: 10 })
  await capture.mouse.up()

  await capture.getByTestId('capture-selection').waitFor({ state: 'visible' })
  await capture.getByTestId('capture-toolbar').waitFor({ state: 'visible' })
  const retainedSelection = await capture.getByTestId('capture-selection').boundingBox()
  if (!retainedSelection) throw new Error('Capture selection disappeared after pointer release')

  const resizeHandle = capture.locator('[data-handle="se"]')
  const handleBox = await resizeHandle.boundingBox()
  if (!handleBox) throw new Error('Capture resize handle is missing')
  await capture.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
  await capture.mouse.down()
  await capture.mouse.move(handleBox.x + 80, handleBox.y + 50, { steps: 8 })
  await capture.mouse.up()
  const adjustedSelection = await capture.getByTestId('capture-selection').boundingBox()
  if (!adjustedSelection
    || adjustedSelection.width <= retainedSelection.width
    || adjustedSelection.height <= retainedSelection.height) {
    throw new Error(`Capture selection could not be resized: ${JSON.stringify({ retainedSelection, adjustedSelection })}`)
  }

  const beforeConfirm = await readClipboardSize()
  if (beforeConfirm.width !== beforeCapture.width || beforeConfirm.height !== beforeCapture.height) {
    throw new Error(`Clipboard changed before capture confirmation: ${JSON.stringify({ beforeCapture, beforeConfirm })}`)
  }
  await capture.screenshot({ path: path.join(output, 'screenshot-curtain-adjusted.png') })
  await Promise.all([
    capture.getByTestId('capture-selection').waitFor({ state: 'detached' }),
    capture.getByTestId('capture-confirm').click(),
  ])

  const capturedSize = await readClipboardSize()
  if (capturedSize.width === beforeCapture.width && capturedSize.height === beforeCapture.height) {
    throw new Error(`Clipboard did not change after capture confirmation: ${JSON.stringify(capturedSize)}`)
  }
  if (context.pages().some(page => page.url().includes('/#/screenshot-editor'))) {
    throw new Error('Capture confirmation opened a separate editor window')
  }

  const secondCaptureStarted = performance.now()
  await preference.evaluate(async () => {
    const modulePath = '/src/utils/screenshot.ts?qa-memory-run=1'
    const screenshot = await import(/* @vite-ignore */ modulePath)
    await screenshot.captureScreenshot()
  })
  const secondCaptureReadyMs = Math.round(performance.now() - secondCaptureStarted)
  const capturePages = context.pages().filter(page => page.url().includes('/#/screenshot-capture'))
  if (capturePages.length !== 1 || capturePages[0] !== capture) {
    throw new Error(`Capture curtain was recreated instead of reused: ${capturePages.length} pages`)
  }
  await capture.locator('[data-testid="capture-frame-canvas"].ready').waitFor({ state: 'visible' })
  await capture.keyboard.press('Escape')
  await capture.waitForFunction(() => {
    const canvas = document.querySelector('[data-testid="capture-frame-canvas"]') as HTMLCanvasElement
    return canvas.width === 1 && canvas.height === 1
  })
  const afterCancelledCapture = await readClipboardSize()
  if (afterCancelledCapture.width !== capturedSize.width || afterCancelledCapture.height !== capturedSize.height) {
    throw new Error(`Cancelled capture changed the clipboard: ${JSON.stringify({ capturedSize, afterCancelledCapture })}`)
  }

  await setShortcutValues('', '')
  const clearedRegistration = await readShortcutRegistration()
  if (clearedRegistration.screenshot || clearedRegistration.pasteImage) {
    throw new Error(`Cleared shortcuts remained registered: ${JSON.stringify(clearedRegistration)}`)
  }

  console.log(JSON.stringify({
    ok: true,
    emptyRegistration,
    registration,
    clearedRegistration,
    sourceSize,
    initialPin,
    editingPin,
    finishedPin,
    beforeCapture,
    retainedSelection,
    adjustedSelection,
    capturedSize,
    firstCaptureReadyMs,
    secondCaptureReadyMs,
    captureWindowReused: true,
    output,
  }, null, 2))
} finally {
  await closeDynamicWindows()
  await setShortcutValues(originalShortcuts.screenshot, originalShortcuts.pasteImage)
}

process.exit(0)
