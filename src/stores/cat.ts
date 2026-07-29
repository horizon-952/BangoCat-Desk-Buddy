import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'

export type DockEdge = 'auto' | 'left' | 'right' | 'top' | 'bottom'

export interface CatStore {
  model: {
    mirror: boolean
    mouseMirror: boolean
    motionSound: boolean
    behavior: boolean
    autoReleaseDelay: number
    maxFPS: number
    ignoreMouse: boolean
  }
  window: {
    visible: boolean
    passThrough: boolean
    alwaysOnTop: boolean
    scale: number
    opacity: number
    radius: number
    hideOnHover: boolean
    hideOnHoverDelay: number
    keepInScreen: boolean
    dockEnabled: boolean
    dockEdge: DockEdge
  }
}

export const useCatStore = defineStore('cat', () => {
  /* ------------ 废弃字段（后续删除） ------------ */

  /** @deprecated 请使用 `model.mirror` */
  const mirrorMode = ref(false)

  /** @deprecated 请使用 `model.mouseMirror` */
  const mouseMirror = ref(false)

  /** @deprecated 请使用 `window.passThrough` */
  const penetrable = ref(false)

  /** @deprecated 请使用 `window.alwaysOnTop` */
  const alwaysOnTop = ref(true)

  /** @deprecated 请使用 `window.scale` */
  const scale = ref(100)

  /** @deprecated 请使用 `window.opacity` */
  const opacity = ref(100)

  /** @deprecated 用于标识数据是否已迁移，后续版本将删除 */
  const migrated = ref(false)

  const visualSettingsVersion = ref(0)

  const model = reactive<CatStore['model']>({
    mirror: false,
    mouseMirror: false,
    motionSound: true,
    behavior: true,
    autoReleaseDelay: 3,
    maxFPS: 60,
    ignoreMouse: false,
  })

  const window = reactive<CatStore['window']>({
    visible: true,
    passThrough: false,
    alwaysOnTop: false,
    scale: 100,
    opacity: 100,
    radius: 0,
    hideOnHover: false,
    hideOnHoverDelay: 0,
    keepInScreen: true,
    dockEnabled: false,
    dockEdge: 'auto',
  })

  const init = () => {
    window.dockEnabled ??= false
    window.dockEdge ??= 'auto'

    if (!migrated.value) {
      model.mirror = mirrorMode.value
      model.mouseMirror = mouseMirror.value

      window.visible = true
      window.passThrough = penetrable.value
      window.alwaysOnTop = alwaysOnTop.value
      window.scale = scale.value
      window.opacity = opacity.value

      migrated.value = true
    }

    // Reset the unpublished build's stale visual state once. Later user changes persist.
    if (visualSettingsVersion.value < 1) {
      window.visible = true
      window.passThrough = false
      window.scale = 100
      window.opacity = 100
      visualSettingsVersion.value = 1
    }
  }

  return {
    migrated,
    visualSettingsVersion,
    model,
    window,
    init,
  }
})
