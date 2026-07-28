import { emit } from '@tauri-apps/api/event'
import { CheckMenuItem, MenuItem, PredefinedMenuItem, Submenu } from '@tauri-apps/api/menu'
import { exit, relaunch } from '@tauri-apps/plugin-process'
import { range } from 'es-toolkit'
import { useI18n } from 'vue-i18n'

import type { DockEdge } from '@/stores/cat'
import type { FocusCommandPayload } from '@/stores/focus'

import { LISTEN_KEY, WINDOW_LABEL } from '@/constants'
import { showWindow } from '@/plugins/window'
import { useCatStore } from '@/stores/cat'
import { useFocusStore } from '@/stores/focus'
import { isMac } from '@/utils/platform'

export function useAppMenu() {
  const catStore = useCatStore()
  const focusStore = useFocusStore()
  const { t } = useI18n()

  const openPreferenceSection = (event: string) => {
    showWindow(WINDOW_LABEL.PREFERENCE)
    emit(event)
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

  const getBaseMenu = async () => {
    return await Promise.all([
      MenuItem.new({
        text: t('composables.useAppMenu.labels.preference'),
        accelerator: isMac ? 'Cmd+,' : '',
        action: () => showWindow(WINDOW_LABEL.PREFERENCE),
      }),
      MenuItem.new({
        text: t('composables.useAppMenu.labels.quickReminder'),
        accelerator: isMac ? '' : 'Ctrl+Alt+R',
        action: () => showWindow(WINDOW_LABEL.QUICK_NOTE),
      }),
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
