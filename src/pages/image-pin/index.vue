<script setup lang="ts">
import { LogicalSize } from '@tauri-apps/api/dpi'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { save as saveFileDialog } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'
import { message } from 'antdv-next'
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import type { ScreenshotAsset } from '@/utils/screenshot'

import {
  canvasToPngBlob,
  getScreenshotAsset,
  saveScreenshotAsset,
  writeBlobToClipboard,
} from '@/utils/screenshot'

type DrawingTool = 'pen' | 'rectangle' | 'arrow' | 'text'

const EDIT_TOOLBAR_HEIGHT = 50
const route = useRoute()
const { t } = useI18n()
const appWindow = getCurrentWebviewWindow()
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
const textInputRef = useTemplateRef<HTMLInputElement>('textInput')
const editing = ref(false)
const ready = ref(false)
const tool = ref<DrawingTool>('pen')
const color = ref('#ef3340')
const strokeWidth = ref(4)
const textValue = ref('')
const textPoint = ref<{ x: number, y: number }>()
const history: ImageData[] = []
let asset: ScreenshotAsset | undefined
let context: CanvasRenderingContext2D | null = null
let drawing = false
let startPoint = { x: 0, y: 0 }
let preview: ImageData | undefined
let baseWindowSize = { width: 0, height: 0 }

const tools: Array<{ icon: string, id: DrawingTool, label: string }> = [
  { id: 'pen', icon: 'i-lucide:pen-line', label: 'pen' },
  { id: 'rectangle', icon: 'i-lucide:square', label: 'rectangle' },
  { id: 'arrow', icon: 'i-lucide:move-up-right', label: 'arrow' },
  { id: 'text', icon: 'i-lucide:type', label: 'text' },
]

const textEntryStyle = computed(() => {
  const point = textPoint.value
  const canvas = canvasRef.value
  if (!point || !canvas) return {}
  const bounds = canvas.getBoundingClientRect()
  return {
    left: `${Math.min(bounds.width - 190, Math.max(8, point.x * bounds.width / canvas.width))}px`,
    top: `${Math.min(bounds.height - 44, Math.max(8, point.y * bounds.height / canvas.height))}px`,
  }
})

function configureContext() {
  if (!context) return
  context.strokeStyle = color.value
  context.fillStyle = color.value
  context.lineWidth = strokeWidth.value
  context.lineCap = 'round'
  context.lineJoin = 'round'
}

function canvasPoint(event: PointerEvent) {
  const canvas = canvasRef.value!
  const rect = canvas.getBoundingClientRect()
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  }
}

function pushHistory() {
  if (!context || !canvasRef.value) return
  history.push(context.getImageData(0, 0, canvasRef.value.width, canvasRef.value.height))
  if (history.length > 12) history.shift()
}

function drawRectangle(end: { x: number, y: number }) {
  if (!context) return
  context.strokeRect(startPoint.x, startPoint.y, end.x - startPoint.x, end.y - startPoint.y)
}

function drawArrow(end: { x: number, y: number }) {
  if (!context) return
  const angle = Math.atan2(end.y - startPoint.y, end.x - startPoint.x)
  const head = Math.max(12, strokeWidth.value * 4)
  context.beginPath()
  context.moveTo(startPoint.x, startPoint.y)
  context.lineTo(end.x, end.y)
  context.lineTo(end.x - head * Math.cos(angle - Math.PI / 6), end.y - head * Math.sin(angle - Math.PI / 6))
  context.moveTo(end.x, end.y)
  context.lineTo(end.x - head * Math.cos(angle + Math.PI / 6), end.y - head * Math.sin(angle + Math.PI / 6))
  context.stroke()
}

function handlePointerDown(event: PointerEvent) {
  if (!editing.value || !context || !canvasRef.value || event.button !== 0) return
  const point = canvasPoint(event)

  if (tool.value === 'text') {
    textPoint.value = point
    textValue.value = ''
    void nextTick(() => textInputRef.value?.focus())
    return
  }

  pushHistory()
  configureContext()
  drawing = true
  startPoint = point
  preview = context.getImageData(0, 0, canvasRef.value.width, canvasRef.value.height)
  canvasRef.value.setPointerCapture(event.pointerId)

  if (tool.value === 'pen') {
    context.beginPath()
    context.moveTo(point.x, point.y)
  }
}

function handlePointerMove(event: PointerEvent) {
  if (!drawing || !context) return
  const point = canvasPoint(event)

  if (tool.value === 'pen') {
    context.lineTo(point.x, point.y)
    context.stroke()
    return
  }

  if (preview) context.putImageData(preview, 0, 0)
  configureContext()
  if (tool.value === 'rectangle') drawRectangle(point)
  if (tool.value === 'arrow') drawArrow(point)
}

function handlePointerUp(event: PointerEvent) {
  if (!drawing) return
  drawing = false
  preview = void 0
  canvasRef.value?.releasePointerCapture(event.pointerId)
}

function undo() {
  const previous = history.pop()
  if (previous && context) context.putImageData(previous, 0, 0)
}

function cancelText() {
  textPoint.value = void 0
  textValue.value = ''
}

function commitText() {
  const value = textValue.value.trim()
  if (!value || !textPoint.value || !context) return cancelText()
  pushHistory()
  configureContext()
  context.font = `${Math.max(18, strokeWidth.value * 6)}px sans-serif`
  context.textBaseline = 'top'
  context.fillText(value, textPoint.value.x, textPoint.value.y)
  cancelText()
}

async function drawAssetToCanvas() {
  const canvas = canvasRef.value
  if (!asset || !canvas) return
  const url = URL.createObjectURL(asset.blob)
  const image = new window.Image()

  await new Promise<void>((resolve, reject) => {
    image.onload = () => {
      canvas.width = asset!.width
      canvas.height = asset!.height
      context = canvas.getContext('2d', { willReadFrequently: true })
      context?.drawImage(image, 0, 0)
      URL.revokeObjectURL(url)
      ready.value = true
      resolve()
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not load pinned image'))
    }
    image.src = url
  })
}

async function copyImage() {
  if (!asset) return
  await writeBlobToClipboard(asset.blob)
  message.success(t('pages.imagePin.messages.copied'))
}

async function saveImage() {
  if (!asset) return
  const path = await saveFileDialog({
    defaultPath: `pinned-${Date.now()}.png`,
    filters: [{ name: 'PNG', extensions: ['png'] }],
  })
  if (!path) return
  await writeFile(path, new Uint8Array(await asset.blob.arrayBuffer()))
  message.success(t('pages.imagePin.messages.saved'))
}

async function startEditing() {
  if (editing.value) return
  const [size, scaleFactor] = await Promise.all([appWindow.innerSize(), appWindow.scaleFactor()])
  baseWindowSize = {
    width: size.width / scaleFactor,
    height: size.height / scaleFactor,
  }
  history.length = 0
  editing.value = true
  await appWindow.setSize(new LogicalSize(baseWindowSize.width, baseWindowSize.height + EDIT_TOOLBAR_HEIGHT))
}

async function stopEditing(saveChanges: boolean) {
  if (!asset || !canvasRef.value) return

  if (saveChanges) {
    asset = await saveScreenshotAsset({
      ...asset,
      blob: await canvasToPngBlob(canvasRef.value),
    })
    await writeBlobToClipboard(asset.blob)
  } else {
    await drawAssetToCanvas()
  }

  cancelText()
  history.length = 0
  editing.value = false
  await appWindow.setSize(new LogicalSize(baseWindowSize.width, baseWindowSize.height))
}

async function resizeImage(event: WheelEvent) {
  if (editing.value) return
  event.preventDefault()
  const [size, scaleFactor] = await Promise.all([appWindow.innerSize(), appWindow.scaleFactor()])
  const factor = event.deltaY < 0 ? 1.1 : 0.9
  const currentWidth = size.width / scaleFactor
  const currentHeight = size.height / scaleFactor
  const width = Math.max(40, Math.min(4_000, currentWidth * factor))
  const height = currentHeight * (width / currentWidth)
  await appWindow.setSize(new LogicalSize(Math.round(width), Math.round(height)))
}

async function loadImage() {
  asset = await getScreenshotAsset(String(route.query.id ?? ''))
  if (!asset) {
    await appWindow.close()
    return
  }
  await drawAssetToCanvas()
}

onMounted(loadImage)
</script>

<template>
  <main
    class="pin-window"
    :class="{ editing }"
    data-testid="image-pin"
    @contextmenu.prevent
    @wheel="resizeImage"
  >
    <section class="image-stage">
      <canvas
        ref="canvas"
        :class="{ ready }"
        :data-tauri-drag-region="editing ? undefined : ''"
        data-testid="pin-canvas"
        @pointercancel="handlePointerUp"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
      />

      <nav
        class="pin-toolbar"
        @pointerdown.stop
      >
        <button
          :aria-label="$t('pages.imagePin.actions.copy')"
          data-testid="pin-copy"
          :title="$t('pages.imagePin.actions.copy')"
          type="button"
          @click="copyImage"
        >
          <i class="i-lucide:copy" />
        </button>
        <button
          :aria-label="$t('pages.imagePin.actions.save')"
          :title="$t('pages.imagePin.actions.save')"
          type="button"
          @click="saveImage"
        >
          <i class="i-lucide:download" />
        </button>
        <button
          :aria-label="$t('pages.imagePin.actions.edit')"
          :class="{ active: editing }"
          data-testid="pin-edit"
          :title="$t('pages.imagePin.actions.edit')"
          type="button"
          @click="startEditing"
        >
          <i class="i-lucide:pencil" />
        </button>
        <button
          :aria-label="$t('pages.imagePin.actions.close')"
          data-testid="pin-close"
          :title="$t('pages.imagePin.actions.close')"
          type="button"
          @click="appWindow.close()"
        >
          <i class="i-lucide:x" />
        </button>
      </nav>

      <div
        v-if="textPoint"
        class="text-entry"
        :style="textEntryStyle"
        @pointerdown.stop
      >
        <input
          ref="textInput"
          v-model="textValue"
          :aria-label="$t('pages.screenshotEditor.prompts.text')"
          type="text"
          @keydown.enter="commitText"
          @keydown.esc="cancelText"
        >
        <button
          :aria-label="$t('pages.screenshotEditor.actions.confirm')"
          :title="$t('pages.screenshotEditor.actions.confirm')"
          type="button"
          @click="commitText"
        >
          <i class="i-lucide:check" />
        </button>
        <button
          :aria-label="$t('pages.screenshotEditor.actions.cancel')"
          :title="$t('pages.screenshotEditor.actions.cancel')"
          type="button"
          @click="cancelText"
        >
          <i class="i-lucide:x" />
        </button>
      </div>
    </section>

    <nav
      v-if="editing"
      class="edit-toolbar"
      data-testid="pin-edit-toolbar"
      @pointerdown.stop
    >
      <div class="edit-toolbar__content">
        <button
          v-for="item in tools"
          :key="item.id"
          :aria-label="$t(`pages.screenshotEditor.tools.${item.label}`)"
          :class="{ active: tool === item.id }"
          :data-testid="`pin-tool-${item.id}`"
          :title="$t(`pages.screenshotEditor.tools.${item.label}`)"
          type="button"
          @click="tool = item.id"
        >
          <i :class="item.icon" />
        </button>
        <input
          v-model="color"
          :aria-label="$t('pages.screenshotEditor.controls.color')"
          type="color"
        >
        <input
          v-model.number="strokeWidth"
          :aria-label="$t('pages.screenshotEditor.controls.width')"
          max="16"
          min="1"
          type="range"
        >
        <button
          :aria-label="$t('pages.screenshotEditor.actions.undo')"
          :title="$t('pages.screenshotEditor.actions.undo')"
          type="button"
          @click="undo"
        >
          <i class="i-lucide:undo-2" />
        </button>
        <span class="edit-toolbar__spacer" />
        <button
          :aria-label="$t('pages.screenshotEditor.actions.cancel')"
          data-testid="pin-edit-cancel"
          :title="$t('pages.screenshotEditor.actions.cancel')"
          type="button"
          @click="stopEditing(false)"
        >
          <i class="i-lucide:x" />
        </button>
        <button
          :aria-label="$t('pages.screenshotEditor.actions.confirm')"
          class="primary"
          data-testid="pin-edit-confirm"
          :title="$t('pages.screenshotEditor.actions.confirm')"
          type="button"
          @click="stopEditing(true)"
        >
          <i class="i-lucide:check" />
        </button>
      </div>
    </nav>
  </main>
</template>

<style scoped>
:global(html),
:global(body),
:global(#app) {
  width: 100%;
  height: 100%;
  margin: 0;
  overflow: hidden;
  background: transparent;
}

.pin-window {
  display: grid;
  width: 100vw;
  height: 100vh;
  grid-template-rows: minmax(0, 1fr);
  overflow: hidden;
  background: transparent;
}

.pin-window.editing {
  grid-template-rows: minmax(0, 1fr) 50px;
  background: #202020;
}

.image-stage {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
  border: 1px solid rgb(0 0 0 / 30%);
  box-sizing: border-box;
  background: rgb(255 255 255 / 2%);
  cursor: move;
  opacity: 0;
}

canvas.ready {
  opacity: 1;
}

.editing canvas {
  cursor: crosshair;
}

.pin-toolbar {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  gap: 3px;
  padding: 4px;
  border: 1px solid rgb(255 255 255 / 20%);
  border-radius: 5px;
  background: rgb(24 24 24 / 88%);
  opacity: 0;
  transition: opacity 120ms ease;
}

.pin-window:hover .pin-toolbar,
.pin-toolbar:focus-within {
  opacity: 1;
}

.editing .pin-toolbar {
  display: none;
}

.pin-toolbar button,
.edit-toolbar button,
.text-entry button {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: white;
  cursor: pointer;
}

.pin-toolbar button:hover,
.pin-toolbar button.active,
.edit-toolbar button:hover,
.edit-toolbar button.active,
.text-entry button:hover {
  background: rgb(255 255 255 / 16%);
}

.pin-toolbar i,
.edit-toolbar i,
.text-entry i {
  width: 16px;
  height: 16px;
}

.edit-toolbar {
  min-width: 0;
  border-top: 1px solid #454545;
  overflow-x: auto;
  overflow-y: hidden;
  background: #2d2d2d;
}

.edit-toolbar__content {
  display: flex;
  min-width: 500px;
  height: 50px;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
  box-sizing: border-box;
}

.edit-toolbar__spacer {
  flex: 1;
}

.edit-toolbar button.primary {
  background: #1677ff;
}

.edit-toolbar input[type='color'] {
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  padding: 2px;
  border: 1px solid #686868;
  border-radius: 4px;
  background: transparent;
}

.edit-toolbar input[type='range'] {
  width: 72px;
  flex: 0 0 72px;
}

.text-entry {
  position: absolute;
  display: flex;
  gap: 4px;
  padding: 5px;
  border: 1px solid #5d5d5d;
  border-radius: 5px;
  background: #303030;
  box-shadow: 0 5px 16px rgb(0 0 0 / 30%);
}

.text-entry input {
  width: 132px;
  height: 32px;
  padding: 0 8px;
  border: 1px solid #686868;
  border-radius: 4px;
  outline: 0;
  background: #202020;
  box-sizing: border-box;
  color: white;
}
</style>
