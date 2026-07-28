import type { Event } from '@tauri-apps/api/event'

import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { availableMonitors } from '@tauri-apps/api/window'
import { useDebounceFn } from '@vueuse/core'
import { isNumber } from 'es-toolkit/compat'
import { onMounted, ref, watch } from 'vue'

import type { DockEdge } from '@/stores/cat'

import { useTauriListen } from '@/composables/useTauriListen'
import { LISTEN_KEY, WINDOW_LABEL } from '@/constants'
import { useAppStore } from '@/stores/app'
import { useCatStore } from '@/stores/cat'

export type WindowState = Record<string, Partial<PhysicalPosition & PhysicalSize> | undefined>

const appWindow = getCurrentWebviewWindow()
const { label } = appWindow

export function useWindowState() {
  const appStore = useAppStore()
  const catStore = useCatStore()
  const isRestored = ref(false)
  let adjustingPosition = false

  onMounted(() => {
    appWindow.onMoved(onChange)

    appWindow.onResized(onChange)

    appWindow.onScaleChanged(clampToMonitor)
  })

  async function getWindowMonitor() {
    const monitors = await availableMonitors()
    const windowSize = await appWindow.outerSize()
    const windowPos = await appWindow.outerPosition()
    const centerX = windowPos.x + windowSize.width / 2
    const centerY = windowPos.y + windowSize.height / 2

    return monitors.find(({ position, size }) => {
      return centerX >= position.x
        && centerX <= position.x + size.width
        && centerY >= position.y
        && centerY <= position.y + size.height
    }) ?? monitors[0]
  }

  const clampToMonitor = useDebounceFn(async () => {
    if (label !== WINDOW_LABEL.MAIN || !catStore.window.keepInScreen) return

    const monitor = await getWindowMonitor()

    if (!monitor) return

    const { position: monitorPos, size: monitorSize } = monitor
    const windowSize = await appWindow.outerSize()
    const windowPos = await appWindow.outerPosition()

    const minX = monitorPos.x
    const maxX = monitorPos.x + monitorSize.width - windowSize.width
    const minY = monitorPos.y
    const maxY = monitorPos.y + monitorSize.height - windowSize.height

    const clampedX = Math.max(minX, Math.min(windowPos.x, maxX))
    const clampedY = Math.max(minY, Math.min(windowPos.y, maxY))

    if (clampedX === windowPos.x && clampedY === windowPos.y) return

    return appWindow.setPosition(new PhysicalPosition(clampedX, clampedY))
  }, 500)

  async function dockWindow(edge: DockEdge = catStore.window.dockEdge, force = true) {
    if (label !== WINDOW_LABEL.MAIN || adjustingPosition) return

    const monitor = await getWindowMonitor()

    if (!monitor) return

    const windowSize = await appWindow.outerSize()
    const windowPos = await appWindow.outerPosition()
    const { position, size } = monitor.workArea
    const right = position.x + size.width - windowSize.width
    const bottom = position.y + size.height - windowSize.height
    const candidates: Record<Exclude<DockEdge, 'auto'>, { distance: number, x: number, y: number }> = {
      left: {
        distance: Math.abs(windowPos.x - position.x),
        x: position.x,
        y: windowPos.y,
      },
      right: {
        distance: Math.abs(windowPos.x - right),
        x: right,
        y: windowPos.y,
      },
      top: {
        distance: Math.abs(windowPos.y - position.y),
        x: windowPos.x,
        y: position.y,
      },
      bottom: {
        distance: Math.abs(windowPos.y - bottom),
        x: windowPos.x,
        y: bottom,
      },
    }
    const matched = edge === 'auto'
      ? Object.values(candidates).sort((a, b) => a.distance - b.distance)[0]
      : candidates[edge]

    if (!force && matched.distance > 32) return

    const x = Math.max(position.x, Math.min(matched.x, right))
    const y = Math.max(position.y, Math.min(matched.y, bottom))

    if (x === windowPos.x && y === windowPos.y) return

    adjustingPosition = true
    await appWindow.setPosition(new PhysicalPosition(x, y))
    setTimeout(() => {
      adjustingPosition = false
    }, 250)
  }

  const dockAfterMove = useDebounceFn(() => {
    if (!catStore.window.dockEnabled) return

    void dockWindow(catStore.window.dockEdge, false)
  }, 180)

  watch(() => catStore.window.keepInScreen, clampToMonitor)

  const onChange = async (event: Event<PhysicalPosition | PhysicalSize>) => {
    const minimized = await appWindow.isMinimized()

    if (minimized) return

    appStore.windowState[label] ??= {}

    Object.assign(appStore.windowState[label], event.payload)

    clampToMonitor()

    if ('x' in event.payload) dockAfterMove()
  }

  const restoreState = async () => {
    const { x, y, width, height } = appStore.windowState[label] ?? {}

    if (isNumber(x) && isNumber(y)) {
      const monitors = await availableMonitors()

      const monitor = monitors.find((monitor) => {
        const { position, size } = monitor

        const inBoundsX = x >= position.x && x <= position.x + size.width
        const inBoundsY = y >= position.y && y <= position.y + size.height

        return inBoundsX && inBoundsY
      })

      if (monitor) {
        await appWindow.setPosition(new PhysicalPosition(x, y))
      }
    }

    if (width && height) {
      await appWindow.setSize(new PhysicalSize(width, height))
    }

    isRestored.value = true

    clampToMonitor()
  }

  useTauriListen<DockEdge>(LISTEN_KEY.DOCK_MAIN_WINDOW, ({ payload }) => {
    void dockWindow(payload)
  })

  return {
    isRestored,
    restoreState,
    dockWindow,
  }
}
