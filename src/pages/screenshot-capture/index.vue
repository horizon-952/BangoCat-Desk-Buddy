<script setup lang="ts">
import { decode as decodeQoi } from '@jsquash/qoi'
import { init as initQoiDecode } from '@jsquash/qoi/decode'
import { invoke } from '@tauri-apps/api/core'
import { emit, listen } from '@tauri-apps/api/event'
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'

import type { ScreenCaptureLoadPayload } from '@/utils/screenshot'

import { INVOKE_KEY, LISTEN_KEY } from '@/constants'
import { canvasToPngBlob, closeScreenshotCaptureWindows, writeBlobToClipboard } from '@/utils/screenshot'

type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

interface SelectionRect {
  x: number
  y: number
  width: number
  height: number
}

interface Interaction {
  type: 'create' | 'move' | 'resize'
  pointerId: number
  startX: number
  startY: number
  origin: SelectionRect
  handle?: ResizeHandle
}

const MIN_SELECTION_SIZE = 8
const TOOLBAR_WIDTH = 176
const TOOLBAR_HEIGHT = 42
const TOOLBAR_GAP = 8
const VIEWPORT_GAP = 8
const handles: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

const stageRef = useTemplateRef<HTMLElement>('stage')
const screenCanvasRef = useTemplateRef<HTMLCanvasElement>('screenCanvas')
const selection = ref<SelectionRect>()
const imageReady = ref(false)
let interaction: Interaction | undefined
let loadingCaptureId = ''
let loadedCaptureId = ''
const eventUnlisteners: Array<() => void> = []

const selectionStyle = computed(() => {
  const rect = selection.value
  if (!rect) return {}
  return {
    left: `${rect.x}px`,
    top: `${rect.y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  }
})

const toolbarStyle = computed(() => {
  const rect = selection.value
  const stage = stageRef.value
  if (!rect || !stage) return {}

  const below = rect.y + rect.height + TOOLBAR_GAP
  const top = below + TOOLBAR_HEIGHT <= stage.clientHeight - VIEWPORT_GAP
    ? below
    : Math.max(VIEWPORT_GAP, rect.y - TOOLBAR_HEIGHT - TOOLBAR_GAP)
  const preferredLeft = rect.x + rect.width - TOOLBAR_WIDTH
  const left = Math.max(
    VIEWPORT_GAP,
    Math.min(preferredLeft, stage.clientWidth - TOOLBAR_WIDTH - VIEWPORT_GAP),
  )

  return { left: `${left}px`, top: `${top}px` }
})

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(value, maximum))
}

function getStagePoint(event: PointerEvent) {
  const bounds = stageRef.value!.getBoundingClientRect()
  return {
    x: clamp(event.clientX - bounds.left, 0, bounds.width),
    y: clamp(event.clientY - bounds.top, 0, bounds.height),
  }
}

function normalizedRect(startX: number, startY: number, endX: number, endY: number) {
  return {
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY),
  }
}

function beginCreate(event: PointerEvent) {
  if (event.button !== 0 || !imageReady.value || !stageRef.value) return
  const point = getStagePoint(event)
  const origin = { x: point.x, y: point.y, width: 0, height: 0 }
  selection.value = origin
  interaction = {
    type: 'create',
    pointerId: event.pointerId,
    startX: point.x,
    startY: point.y,
    origin,
  }
  stageRef.value.setPointerCapture(event.pointerId)
}

function beginSelectionInteraction(event: PointerEvent) {
  if (event.button !== 0 || !selection.value || !stageRef.value) return
  event.stopPropagation()
  const point = getStagePoint(event)
  const handle = (event.target as HTMLElement).dataset.handle as ResizeHandle | undefined
  interaction = {
    type: handle ? 'resize' : 'move',
    pointerId: event.pointerId,
    startX: point.x,
    startY: point.y,
    origin: { ...selection.value },
    handle,
  }
  stageRef.value.setPointerCapture(event.pointerId)
}

function resizeSelection(origin: SelectionRect, handle: ResizeHandle, dx: number, dy: number) {
  const stage = stageRef.value!
  const right = origin.x + origin.width
  const bottom = origin.y + origin.height
  let { x, y, width, height } = origin

  if (handle.includes('w')) {
    x = clamp(origin.x + dx, 0, right - MIN_SELECTION_SIZE)
    width = right - x
  }
  if (handle.includes('e')) {
    width = clamp(origin.width + dx, MIN_SELECTION_SIZE, stage.clientWidth - origin.x)
  }
  if (handle.includes('n')) {
    y = clamp(origin.y + dy, 0, bottom - MIN_SELECTION_SIZE)
    height = bottom - y
  }
  if (handle.includes('s')) {
    height = clamp(origin.height + dy, MIN_SELECTION_SIZE, stage.clientHeight - origin.y)
  }

  return { x, y, width, height }
}

function handlePointerMove(event: PointerEvent) {
  if (!interaction || event.pointerId !== interaction.pointerId || !stageRef.value) return
  const point = getStagePoint(event)
  const dx = point.x - interaction.startX
  const dy = point.y - interaction.startY

  if (interaction.type === 'create') {
    selection.value = normalizedRect(interaction.startX, interaction.startY, point.x, point.y)
    return
  }

  if (interaction.type === 'move') {
    selection.value = {
      ...interaction.origin,
      x: clamp(interaction.origin.x + dx, 0, stageRef.value.clientWidth - interaction.origin.width),
      y: clamp(interaction.origin.y + dy, 0, stageRef.value.clientHeight - interaction.origin.height),
    }
    return
  }

  selection.value = resizeSelection(interaction.origin, interaction.handle!, dx, dy)
}

function finishInteraction(event: PointerEvent) {
  if (!interaction || event.pointerId !== interaction.pointerId) return
  stageRef.value?.releasePointerCapture(event.pointerId)
  interaction = void 0

  if (selection.value
    && (selection.value.width < MIN_SELECTION_SIZE || selection.value.height < MIN_SELECTION_SIZE)) {
    selection.value = void 0
  }
}

async function confirmCapture() {
  const rect = selection.value
  const screenCanvas = screenCanvasRef.value
  const stage = stageRef.value
  if (!rect || !screenCanvas || !stage) return

  const scaleX = screenCanvas.width / stage.clientWidth
  const scaleY = screenCanvas.height / stage.clientHeight
  const sourceX = Math.round(rect.x * scaleX)
  const sourceY = Math.round(rect.y * scaleY)
  const sourceWidth = Math.max(1, Math.round(rect.width * scaleX))
  const sourceHeight = Math.max(1, Math.round(rect.height * scaleY))
  const canvas = document.createElement('canvas')
  canvas.width = sourceWidth
  canvas.height = sourceHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is unavailable')

  context.drawImage(
    screenCanvas,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    sourceWidth,
    sourceHeight,
  )
  await writeBlobToClipboard(await canvasToPngBlob(canvas))
  await closeScreenshotCaptureWindows()
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') void closeScreenshotCaptureWindows()
  if (event.key === 'Enter' && selection.value) void confirmCapture()
}

function resetCapture() {
  selection.value = void 0
  interaction = void 0
  imageReady.value = false
  loadingCaptureId = ''
  loadedCaptureId = ''
  if (screenCanvasRef.value) {
    screenCanvasRef.value.width = 1
    screenCanvasRef.value.height = 1
  }
}

async function loadCaptureFrame(payload: ScreenCaptureLoadPayload) {
  const { acknowledgementEvent, capture } = payload
  if (loadedCaptureId === capture.id) {
    await emit(acknowledgementEvent)
    return
  }
  if (loadingCaptureId === capture.id) return

  loadingCaptureId = capture.id
  try {
    const response = await invoke<ArrayBuffer | number[]>(INVOKE_KEY.GET_SCREEN_CAPTURE, {
      id: capture.id,
    })
    const encoded = response instanceof ArrayBuffer ? response : Uint8Array.from(response).buffer
    const decoded = await decodeQoi(encoded)
    if (decoded.width !== capture.width || decoded.height !== capture.height) {
      throw new Error(`Screen capture is ${decoded.width}x${decoded.height}; expected ${capture.width}x${capture.height}`)
    }

    const canvas = screenCanvasRef.value
    if (!canvas) throw new Error('Capture canvas is unavailable')
    canvas.width = capture.width
    canvas.height = capture.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Capture canvas context is unavailable')
    context.putImageData(decoded, 0, 0)
    selection.value = void 0
    imageReady.value = true
    loadedCaptureId = capture.id
    await nextTick()
    await emit(acknowledgementEvent)
  } finally {
    loadingCaptureId = ''
  }
}

onMounted(async () => {
  document.addEventListener('keydown', handleKeyDown)
  eventUnlisteners.push(
    await listen<ScreenCaptureLoadPayload>(LISTEN_KEY.SCREENSHOT_CAPTURE_LOAD, ({ payload }) => {
      void loadCaptureFrame(payload)
    }),
    await listen(LISTEN_KEY.SCREENSHOT_CAPTURE_RESET, resetCapture),
  )
  void initQoiDecode()
})
onUnmounted(() => {
  document.removeEventListener('keydown', handleKeyDown)
  eventUnlisteners.forEach(unlisten => unlisten())
  resetCapture()
})
</script>

<template>
  <main
    ref="stage"
    class="capture-stage"
    data-testid="screenshot-capture"
    @contextmenu.prevent
    @pointercancel="finishInteraction"
    @pointerdown="beginCreate"
    @pointermove="handlePointerMove"
    @pointerup="finishInteraction"
  >
    <canvas
      ref="screenCanvas"
      :class="{ ready: imageReady }"
      data-testid="capture-frame-canvas"
    />

    <div
      v-if="!selection"
      class="capture-curtain"
    />

    <div
      v-else
      class="capture-selection"
      data-testid="capture-selection"
      :style="selectionStyle"
      @pointerdown="beginSelectionInteraction"
    >
      <span
        v-for="handle in handles"
        :key="handle"
        class="resize-handle"
        :class="`resize-handle--${handle}`"
        :data-handle="handle"
      />
    </div>

    <nav
      v-if="selection"
      class="capture-toolbar"
      data-testid="capture-toolbar"
      :style="toolbarStyle"
      @pointerdown.stop
    >
      <span>{{ Math.round(selection.width) }} × {{ Math.round(selection.height) }}</span>
      <button
        :aria-label="$t('pages.screenshotEditor.actions.cancel')"
        :title="$t('pages.screenshotEditor.actions.cancel')"
        type="button"
        @click="closeScreenshotCaptureWindows"
      >
        <i class="i-lucide:x" />
      </button>
      <button
        :aria-label="$t('pages.screenshotEditor.actions.confirm')"
        class="primary"
        data-testid="capture-confirm"
        :title="$t('pages.screenshotEditor.actions.confirm')"
        type="button"
        @click="confirmCapture"
      >
        <i class="i-lucide:check" />
      </button>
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
  background: #111;
}

.capture-stage {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  cursor: crosshair;
  user-select: none;
}

.capture-stage > canvas {
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;
  object-fit: fill;
  pointer-events: none;
}

.capture-stage > canvas.ready {
  opacity: 1;
}

.capture-curtain {
  position: absolute;
  inset: 0;
  background: rgb(0 0 0 / 48%);
  pointer-events: none;
}

.capture-selection {
  position: absolute;
  border: 1px solid #2f8cff;
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 48%);
  box-sizing: border-box;
  cursor: move;
}

.resize-handle {
  position: absolute;
  width: 9px;
  height: 9px;
  border: 1px solid #126bd4;
  background: white;
  box-sizing: border-box;
}

.resize-handle--nw {
  top: -5px;
  left: -5px;
  cursor: nwse-resize;
}
.resize-handle--n {
  top: -5px;
  left: calc(50% - 4px);
  cursor: ns-resize;
}
.resize-handle--ne {
  top: -5px;
  right: -5px;
  cursor: nesw-resize;
}
.resize-handle--e {
  top: calc(50% - 4px);
  right: -5px;
  cursor: ew-resize;
}
.resize-handle--se {
  right: -5px;
  bottom: -5px;
  cursor: nwse-resize;
}
.resize-handle--s {
  bottom: -5px;
  left: calc(50% - 4px);
  cursor: ns-resize;
}
.resize-handle--sw {
  bottom: -5px;
  left: -5px;
  cursor: nesw-resize;
}
.resize-handle--w {
  top: calc(50% - 4px);
  left: -5px;
  cursor: ew-resize;
}

.capture-toolbar {
  position: absolute;
  z-index: 2;
  display: grid;
  width: 176px;
  height: 42px;
  grid-template-columns: 1fr 34px 34px;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border: 1px solid rgb(255 255 255 / 16%);
  border-radius: 6px;
  background: rgb(28 28 28 / 96%);
  box-shadow: 0 4px 14px rgb(0 0 0 / 35%);
  box-sizing: border-box;
  cursor: default;
  color: #e8e8e8;
}

.capture-toolbar span {
  overflow: hidden;
  padding-left: 6px;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.capture-toolbar button {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: white;
  cursor: pointer;
}

.capture-toolbar button:hover {
  background: rgb(255 255 255 / 14%);
}

.capture-toolbar button.primary {
  background: #1677ff;
}

.capture-toolbar i {
  width: 17px;
  height: 17px;
}
</style>
