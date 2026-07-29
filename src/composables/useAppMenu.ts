import { invoke } from '@tauri-apps/api/core'
import { emit } from '@tauri-apps/api/event'
import { CheckMenuItem, MenuItem, PredefinedMenuItem, Submenu } from '@tauri-apps/api/menu'
import { ask, message as showMessage } from '@tauri-apps/plugin-dialog'
import { exit, relaunch } from '@tauri-apps/plugin-process'
import { range } from 'es-toolkit'
import { useI18n } from 'vue-i18n'

import type { DockEdge } from '@/stores/cat'
import type { FocusCommandPayload } from '@/stores/focus'
import type { MaintenanceActivePayload, ProcessCloseResult, RunningSoftware } from '@/utils/maintenance'

import { INVOKE_KEY, LISTEN_KEY, WINDOW_LABEL } from '@/constants'
import { showWindow } from '@/plugins/window'
import { useCatStore } from '@/stores/cat'
import { useFocusStore } from '@/stores/focus'
import { useGeneralStore } from '@/stores/general'
import { useShortcutStore } from '@/stores/shortcut'
import { formatBytes } from '@/utils/maintenance'
import { isMac, isWindows } from '@/utils/platform'
import { captureScreenshot as captureRegionScreenshot, pinClipboardImage } from '@/utils/screenshot'

export function useAppMenu() {
  const catStore = useCatStore()
  const focusStore = useFocusStore()
  const generalStore = useGeneralStore()
  const shortcutStore = useShortcutStore()
  const { t } = useI18n()

  const shortcutLabel = (label: string, shortcut: string) => shortcut
    ? label
    : `${label} (${t('composables.useAppMenu.labels.shortcutNotSet')})`
  const shortcutAccelerator = (shortcut: string) => shortcut
    ? shortcut.replace('Control', 'Ctrl')
    : undefined

  const openPreferenceSection = (event: string) => {
    showWindow(WINDOW_LABEL.PREFERENCE)
    emit(event)
  }

  const captureScreenshot = async () => {
    try {
      await captureRegionScreenshot()
    } catch (error) {
      await showMessage(t('composables.useAppMenu.labels.screenshotFailed', { error: String(error) }), {
        title: t('composables.useAppMenu.labels.screenshot'),
        kind: 'error',
      })
    }
  }

  const pasteImage = async () => {
    try {
      await pinClipboardImage()
    } catch (error) {
      await showMessage(t('composables.useAppMenu.labels.pinImageFailed', { error: String(error) }), {
        title: t('composables.useAppMenu.labels.pinImage'),
        kind: 'error',
      })
    }
  }

  const getScaleMenuItems = async () => {
    const options = range(50, 151, 25)

    const items = options.map((item) => {
      return CheckMenuItem.new({
        text: `${item}%`,
        checked: catStore.window.scale === item,
        action: () => {
          catStore.window.scale = item
        },
      })
    })

    return Promise.all([
      MenuItem.new({
        text: `${t('composables.useAppMenu.labels.current')}: ${catStore.window.scale}%`,
        enabled: false,
      }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.decrease'),
        action: () => {
          catStore.window.scale = Math.max(10, catStore.window.scale - 5)
        },
      }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.increase'),
        action: () => {
          catStore.window.scale = Math.min(500, catStore.window.scale + 5)
        },
      }),
      PredefinedMenuItem.new({ item: 'Separator' }),
      ...items,
      PredefinedMenuItem.new({ item: 'Separator' }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.custom'),
        action: () => openPreferenceSection(LISTEN_KEY.OPEN_CAT_SETTINGS),
      }),
    ])
  }

  const getOpacityMenuItems = async () => {
    const options = range(25, 101, 25)

    const items = options.map((item) => {
      return CheckMenuItem.new({
        text: `${item}%`,
        checked: catStore.window.opacity === item,
        action: () => {
          catStore.window.opacity = item
        },
      })
    })

    return Promise.all([
      MenuItem.new({
        text: `${t('composables.useAppMenu.labels.current')}: ${catStore.window.opacity}%`,
        enabled: false,
      }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.decrease'),
        action: () => {
          catStore.window.opacity = Math.max(10, catStore.window.opacity - 5)
        },
      }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.increase'),
        action: () => {
          catStore.window.opacity = Math.min(100, catStore.window.opacity + 5)
        },
      }),
      PredefinedMenuItem.new({ item: 'Separator' }),
      ...items,
      PredefinedMenuItem.new({ item: 'Separator' }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.custom'),
        action: () => openPreferenceSection(LISTEN_KEY.OPEN_CAT_SETTINGS),
      }),
    ])
  }

  const getDockMenuItems = async () => {
    const edges: DockEdge[] = ['auto', 'left', 'right', 'top', 'bottom']

    return Promise.all([
      CheckMenuItem.new({
        text: t('composables.useAppMenu.labels.dockEnabled'),
        checked: catStore.window.dockEnabled,
        action: () => {
          catStore.window.dockEnabled = !catStore.window.dockEnabled
        },
      }),
      PredefinedMenuItem.new({ item: 'Separator' }),
      ...edges.map(edge => MenuItem.new({
        text: t(`pages.preference.cat.dockEdges.${edge}`),
        action: () => {
          catStore.window.dockEnabled = true
          catStore.window.dockEdge = edge
          emit(LISTEN_KEY.DOCK_MAIN_WINDOW, edge)
        },
      })),
    ])
  }

  const setMaintenanceActive = (active: boolean, operation: MaintenanceActivePayload['operation']) => {
    return emit<MaintenanceActivePayload>(LISTEN_KEY.MAINTENANCE_ACTIVE, { active, operation })
  }

  const closeSoftware = async (software: RunningSoftware) => {
    const confirmed = await ask(
      t('composables.useAppMenu.labels.closeConfirm', { name: software.name }),
      { title: t('composables.useAppMenu.labels.closeRunningSoftware'), kind: 'warning' },
    )
    if (!confirmed) return

    await setMaintenanceActive(true, 'close')
    try {
      await invoke<ProcessCloseResult>(INVOKE_KEY.CLOSE_USER_PROCESSES, {
        softwareIds: [software.id],
      })
      await showMessage(t('composables.useAppMenu.labels.closeResult', { name: software.name }), {
        title: t('composables.useAppMenu.labels.closeRunningSoftware'),
        kind: 'info',
      })
    } catch (error) {
      await showMessage(t('composables.useAppMenu.labels.operationFailed', { error: String(error) }), {
        title: t('composables.useAppMenu.labels.closeRunningSoftware'),
        kind: 'error',
      })
    } finally {
      await setMaintenanceActive(false, 'close')
    }
  }

  const accelerate = async (software: RunningSoftware[]) => {
    const protectedIds = new Set(generalStore.maintenance.protectedSoftwareIds)
    const candidates = software.filter(item => item.recommended && !protectedIds.has(item.id))
    const expectedBytes = candidates.reduce((total, item) => total + item.memoryBytes, 0)

    if (!candidates.length) {
      openPreferenceSection(LISTEN_KEY.OPEN_MAINTENANCE)
      return
    }

    const confirmed = await ask(t('composables.useAppMenu.labels.accelerationConfirm', {
      count: candidates.length,
      size: formatBytes(expectedBytes),
    }), {
      title: t('composables.useAppMenu.labels.oneClickAccelerate'),
      kind: 'warning',
    })
    if (!confirmed) return

    await setMaintenanceActive(true, 'accelerate')
    try {
      const result = await invoke<ProcessCloseResult>(INVOKE_KEY.ACCELERATE_USER_PROCESSES, {
        protectedSoftwareIds: generalStore.maintenance.protectedSoftwareIds,
      })
      await showMessage(t('composables.useAppMenu.labels.accelerationResult', {
        count: result.closedSoftware,
        size: formatBytes(result.releasedMemoryBytes),
      }), {
        title: t('composables.useAppMenu.labels.oneClickAccelerate'),
        kind: 'info',
      })
    } catch (error) {
      await showMessage(t('composables.useAppMenu.labels.operationFailed', { error: String(error) }), {
        title: t('composables.useAppMenu.labels.oneClickAccelerate'),
        kind: 'error',
      })
    } finally {
      await setMaintenanceActive(false, 'accelerate')
    }
  }

  const getMaintenanceMenuItems = async () => {
    let software: RunningSoftware[] = []
    try {
      software = await invoke<RunningSoftware[]>(INVOKE_KEY.LIST_USER_PROCESSES)
    } catch {
      // The settings entry remains available if process enumeration is temporarily unavailable.
    }

    const processItems = software.length
      ? await Promise.all(software.map(item => MenuItem.new({
          text: `${item.name} (${formatBytes(item.memoryBytes)})`,
          action: () => closeSoftware(item),
        })))
      : [await MenuItem.new({
          text: t('composables.useAppMenu.labels.noClosableSoftware'),
          enabled: false,
        })]

    const softwareItems = [
      ...processItems,
      await PredefinedMenuItem.new({ item: 'Separator' }),
      await MenuItem.new({
        text: t('composables.useAppMenu.labels.openMaintenance'),
        action: () => openPreferenceSection(LISTEN_KEY.OPEN_MAINTENANCE),
      }),
    ]

    return Promise.all([
      MenuItem.new({
        text: t('composables.useAppMenu.labels.oneClickAccelerate'),
        action: () => accelerate(software),
      }),
      Submenu.new({
        text: t('composables.useAppMenu.labels.closeRunningSoftware'),
        items: softwareItems,
      }),
    ])
  }

  const getBaseMenu = async () => {
    return await Promise.all([
      MenuItem.new({
        text: t('composables.useAppMenu.labels.preference'),
        accelerator: isMac ? 'Cmd+,' : '',
        action: () => showWindow(WINDOW_LABEL.PREFERENCE),
      }),
      MenuItem.new({
        text: shortcutLabel(t('composables.useAppMenu.labels.quickReminder'), shortcutStore.quickReminder),
        accelerator: shortcutAccelerator(shortcutStore.quickReminder),
        action: () => showWindow(WINDOW_LABEL.QUICK_NOTE),
      }),
      ...(isWindows
        ? [MenuItem.new({
            text: shortcutLabel(t('composables.useAppMenu.labels.screenshot'), shortcutStore.screenshot),
            accelerator: shortcutAccelerator(shortcutStore.screenshot),
            action: captureScreenshot,
          }), MenuItem.new({
            text: shortcutLabel(t('composables.useAppMenu.labels.pinImage'), shortcutStore.pasteImage),
            accelerator: shortcutAccelerator(shortcutStore.pasteImage),
            action: pasteImage,
          })]
        : []),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.reminder'),
        action: () => openPreferenceSection(LISTEN_KEY.OPEN_REMINDERS),
      }),
      Submenu.new({
        text: t('composables.useAppMenu.labels.focus'),
        items: await Promise.all([
          MenuItem.new({
            text: focusStore.status === 'running'
              ? t('composables.useAppMenu.labels.pauseFocus')
              : t('composables.useAppMenu.labels.startFocus'),
            action: () => emit<FocusCommandPayload>(LISTEN_KEY.FOCUS_COMMAND, { type: 'toggle' }),
          }),
          MenuItem.new({
            text: t('composables.useAppMenu.labels.focusSettings'),
            action: () => openPreferenceSection(LISTEN_KEY.OPEN_FOCUS),
          }),
        ]),
      }),
      ...(isWindows ? await getMaintenanceMenuItems() : []),
      MenuItem.new({
        text: catStore.window.visible ? t('composables.useAppMenu.labels.hideCat') : t('composables.useAppMenu.labels.showCat'),
        action: () => {
          catStore.window.visible = !catStore.window.visible
        },
      }),
      PredefinedMenuItem.new({ item: 'Separator' }),
      CheckMenuItem.new({
        text: t('composables.useAppMenu.labels.passThrough'),
        checked: catStore.window.passThrough,
        action: () => {
          catStore.window.passThrough = !catStore.window.passThrough
        },
      }),
      Submenu.new({
        text: t('composables.useAppMenu.labels.windowSize'),
        items: await getScaleMenuItems(),
      }),
      Submenu.new({
        text: t('composables.useAppMenu.labels.opacity'),
        items: await getOpacityMenuItems(),
      }),
      Submenu.new({
        text: t('composables.useAppMenu.labels.dock'),
        items: await getDockMenuItems(),
      }),
    ])
  }

  const getExitMenu = async () => {
    return await Promise.all([
      MenuItem.new({
        text: t('composables.useAppMenu.labels.restartApp'),
        action: relaunch,
      }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.quitApp'),
        accelerator: isMac ? 'Cmd+Q' : '',
        action: () => exit(0),
      }),
    ])
  }

  return {
    getBaseMenu,
    getExitMenu,
  }
}
