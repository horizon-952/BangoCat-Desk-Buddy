import type { Image as TauriImage } from '@tauri-apps/api/image'

import { invoke } from '@tauri-apps/api/core'
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { emitTo, listen } from '@tauri-apps/api/event'
import { Image } from '@tauri-apps/api/image'
import { getAllWebviewWindows, WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { availableMonitors } from '@tauri-apps/api/window'
import { readImage, writeImage } from '@tauri-apps/plugin-clipboard-manager'
import { nanoid } from 'nanoid'

import { DYNAMIC_WINDOW_PREFIX, INVOKE_KEY, LISTEN_KEY } from '@/constants'

const DATABASE_NAME = 'bongo-cat-screenshots'
const DATABASE_VERSION = 1
const ASSET_STORE = 'assets'

export interface ScreenCapture {
  id: string
  x: number
  y: number
  width: number
  height: number
  scaleFactor: number
  isPrimary: boolean
  captureDurationMs: number
  encodeDurationMs: number
}

export interface ScreenCaptureLoadPayload {
  capture: ScreenCapture
  acknowledgementEvent: string
}

export interface ScreenshotAsset {
  id: string
  blob: Blob
  width: number
  height: number
  createdAt: number
}

export class ScreenshotError extends Error {
  constructor(public readonly code: 'no-image' | 'capture-timeout' | 'asset-missing', message: string) {
    super(message)
  }
}

let databasePromise: Promise<IDBDatabase> | undefined
let capturePending = false

function openDatabase() {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(ASSET_STORE)) {
        request.result.createObjectStore(ASSET_STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

  return databasePromise
}

function waitForRequest<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function waitForTransaction(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export async function saveScreenshotAsset(asset: ScreenshotAsset) {
  const database = await openDatabase()
  const transaction = database.transaction(ASSET_STORE, 'readwrite')
  const completed = waitForTransaction(transaction)
  await waitForRequest(transaction.objectStore(ASSET_STORE).put(asset))
  await completed
  return asset
}

export async function getScreenshotAsset(id: string) {
  const database = await openDatabase()
  const transaction = database.transaction(ASSET_STORE, 'readonly')
  return await waitForRequest<ScreenshotAsset | undefined>(
    transaction.objectStore(ASSET_STORE).get(id),
  )
}

export function canvasToPngBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not encode screenshot as PNG'))
    }, 'image/png')
  })
}

async function clipboardImageToAsset() {
  let image: TauriImage

  try {
    image = await readImage()
  } catch {
    throw new ScreenshotError('no-image', 'Clipboard does not contain an image')
  }

  try {
    const [{ width, height }, rgba] = await Promise.all([image.size(), image.rgba()])
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')

    if (!context) throw new Error('Canvas is unavailable')

    context.putImageData(
      new ImageData(new Uint8ClampedArray(rgba), width, height),
      0,
      0,
    )

    return await saveScreenshotAsset({
      id: nanoid(),
      blob: await canvasToPngBlob(canvas),
      width,
      height,
      createdAt: Date.now(),
    })
  } finally {
    await image.close()
  }
}

async function waitForWindowCreated(window: WebviewWindow) {
  return await new Promise<WebviewWindow>((resolve, reject) => {
    void window.once('tauri://created', () => resolve(window))
    void window.once('tauri://error', event => reject(event.payload))
  })
}

export async function openPinnedImage(asset: ScreenshotAsset) {
  const window = new WebviewWindow(`${DYNAMIC_WINDOW_PREFIX.IMAGE_PIN}${asset.id}-${nanoid(5)}`, {
    url: `index.html/#/image-pin?id=${encodeURIComponent(asset.id)}`,
    title: 'Pinned Screenshot',
    width: asset.width,
    height: asset.height,
    center: true,
    decorations: false,
    transparent: true,
    preventOverflow: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    shadow: true,
  })

  return await waitForWindowCreated(window)
}

export async function writeBlobToClipboard(blob: Blob) {
  const image = await Image.fromBytes(await blob.arrayBuffer())

  try {
    await writeImage(image)
  } finally {
    await image.close()
  }
}

export async function getClipboardImageSize() {
  const image = await readImage()
  try {
    return await image.size()
  } finally {
    await image.close()
  }
}

export async function closeScreenshotCaptureWindows() {
  const windows = await getAllWebviewWindows()
  const captureWindows = windows.filter(window => window.label.startsWith(DYNAMIC_WINDOW_PREFIX.SCREENSHOT_CAPTURE))
  await Promise.all(captureWindows.map(async (window) => {
    await emitTo(window.label, LISTEN_KEY.SCREENSHOT_CAPTURE_RESET)
    await window.hide()
  }))
  await invoke(INVOKE_KEY.RELEASE_SCREEN_CAPTURES)
}

export async function closePinnedImageWindows() {
  const windows = await getAllWebviewWindows()
  await Promise.all(windows
    .filter(window => window.label.startsWith(DYNAMIC_WINDOW_PREFIX.IMAGE_PIN))
    .map(window => window.close()))
}

function captureWindowLabel(x: number, y: number) {
  const coordinate = (value: number) => value < 0 ? `n${Math.abs(value)}` : `p${value}`
  return `${DYNAMIC_WINDOW_PREFIX.SCREENSHOT_CAPTURE}${coordinate(x)}-${coordinate(y)}`
}

async function createCaptureWindow(label: string, x: number, y: number, width: number, height: number) {
  const window = new WebviewWindow(label, {
    url: 'index.html/#/screenshot-capture',
    title: 'Screen Capture',
    width: 100,
    height: 100,
    visible: false,
    decorations: false,
    transparent: false,
    preventOverflow: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    shadow: false,
  })

  await waitForWindowCreated(window)
  await window.setPosition(new PhysicalPosition(x, y))
  await window.setSize(new PhysicalSize(width, height))
  return window
}

async function ensureCaptureWindow(x: number, y: number, width: number, height: number) {
  const label = captureWindowLabel(x, y)
  const existing = await WebviewWindow.getByLabel(label)
  if (existing) return existing

  try {
    return await createCaptureWindow(label, x, y, width, height)
  } catch (error) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const racedWindow = await WebviewWindow.getByLabel(label)
      if (racedWindow) return racedWindow
      await new Promise(resolve => setTimeout(resolve, 25))
    }
    throw error
  }
}

let prewarmPromise: Promise<void> | undefined

export function prewarmScreenshotWindows() {
  prewarmPromise ??= (async () => {
    const monitors = await availableMonitors()
    await Promise.all(monitors.map(async (monitor) => {
      await ensureCaptureWindow(
        monitor.position.x,
        monitor.position.y,
        monitor.size.width,
        monitor.size.height,
      )
    }))
  })().catch((error) => {
    prewarmPromise = void 0
    throw error
  })

  return prewarmPromise
}

async function deliverCapture(window: WebviewWindow, capture: ScreenCapture) {
  const acknowledgementEvent = `screenshot-capture-loaded-${nanoid()}`
  let acknowledged = false
  const unlisten = await listen(acknowledgementEvent, () => {
    acknowledged = true
  })

  try {
    for (let attempt = 0; attempt < 125; attempt++) {
      if (acknowledged) break
      await emitTo<ScreenCaptureLoadPayload>(window.label, LISTEN_KEY.SCREENSHOT_CAPTURE_LOAD, {
        capture,
        acknowledgementEvent,
      })
      await new Promise(resolve => setTimeout(resolve, 40))
    }

    if (!acknowledged) throw new Error(`Capture window ${window.label} did not become ready`)
  } finally {
    unlisten()
  }
}

async function openCaptureWindow(capture: ScreenCapture) {
  const window = await ensureCaptureWindow(
    capture.x,
    capture.y,
    capture.width,
    capture.height,
  )
  await window.setPosition(new PhysicalPosition(capture.x, capture.y))
  await window.setSize(new PhysicalSize(capture.width, capture.height))
  await deliverCapture(window, capture)
  await window.show()
  return window
}

export async function captureScreenshot() {
  if (capturePending) return []

  capturePending = true
  try {
    await prewarmPromise
    await closeScreenshotCaptureWindows()
    const captures = await invoke<ScreenCapture[]>(INVOKE_KEY.CAPTURE_SCREENS)
    const windows = await Promise.all(captures.map(openCaptureWindow))
    const primaryIndex = captures.findIndex(capture => capture.isPrimary)
    await windows[Math.max(0, primaryIndex)]?.setFocus()
    return captures
  } finally {
    capturePending = false
  }
}

export async function pinClipboardImage() {
  const asset = await clipboardImageToAsset()
  await openPinnedImage(asset)
  return asset
}
