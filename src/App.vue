<script setup lang="ts">
import { HappyProvider } from '@antdv-next/happy-work-theme'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { error } from '@tauri-apps/plugin-log'
import { openUrl } from '@tauri-apps/plugin-opener'
import { useEventListener } from '@vueuse/core'
import { ConfigProvider, theme } from 'antdv-next'
import { isString } from 'es-toolkit'
import isURL from 'is-url'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView } from 'vue-router'

import { useFocusTimer } from './composables/useFocusTimer'
import { useReminderScheduler } from './composables/useReminderScheduler'
import { useTauriListen } from './composables/useTauriListen'
import { useWindowState } from './composables/useWindowState'
import { DYNAMIC_WINDOW_PREFIX, LANGUAGE, LISTEN_KEY, WINDOW_LABEL } from './constants'
import { getAntdLocale } from './locales/index.ts'
import { hideWindow, showWindow } from './plugins/window'
import { useAppStore } from './stores/app'
import { useCatStore } from './stores/cat'
import { useFocusStore } from './stores/focus'
import { useGeneralStore } from './stores/general'
import { useModelStore } from './stores/model'
import { useReminderStore } from './stores/reminder'
import { useShortcutStore } from './stores/shortcut.ts'
import { isWindows } from './utils/platform'
import { prewarmScreenshotWindows } from './utils/screenshot'

const appStore = useAppStore()
const modelStore = useModelStore()
const catStore = useCatStore()
const generalStore = useGeneralStore()
const shortcutStore = useShortcutStore()
const reminderStore = useReminderStore()
const focusStore = useFocusStore()
const appWindow = getCurrentWebviewWindow()
const auxiliaryWindow = appWindow.label === WINDOW_LABEL.REMINDER
  || appWindow.label === WINDOW_LABEL.QUICK_NOTE
  || appWindow.label.startsWith(DYNAMIC_WINDOW_PREFIX.SCREENSHOT_CAPTURE)
  || appWindow.label.startsWith(DYNAMIC_WINDOW_PREFIX.IMAGE_PIN)
const auxiliaryReady = ref(false)
const reminderScheduler = useReminderScheduler()
const focusTimer = useFocusTimer()
const { isRestored, restoreState } = useWindowState()
const appReady = computed(() => auxiliaryWindow ? auxiliaryReady.value : isRestored.value)
const { darkAlgorithm, defaultAlgorithm } = theme
const { locale } = useI18n()

onMounted(async () => {
  if (auxiliaryWindow) {
    await generalStore.init()
    auxiliaryReady.value = true
    return
  }

  await appStore.$tauri.start()
  await appStore.init()
  await modelStore.$tauri.start()
  await modelStore.init()
  await catStore.$tauri.start()
  catStore.init()
  await generalStore.$tauri.start()
  await generalStore.init()
  await shortcutStore.$tauri.start()
  shortcutStore.init()
  await reminderStore.$tauri.start()
  await focusStore.$tauri.start()
  await restoreState()

  if (appWindow.label === WINDOW_LABEL.MAIN) {
    if (isWindows) {
      void prewarmScreenshotWindows().catch(reason => error(String(reason)))
    }
    await reminderScheduler.start()
    await focusTimer.start()
  }
})

onUnmounted(() => {
  reminderScheduler.stop()
  focusTimer.stop()
})

watch(() => generalStore.appearance.language, (value) => {
  locale.value = value ?? LANGUAGE.EN_US
})

useTauriListen(LISTEN_KEY.SHOW_WINDOW, ({ payload }) => {
  if (appWindow.label !== payload) return

  showWindow()
})

useTauriListen(LISTEN_KEY.HIDE_WINDOW, ({ payload }) => {
  if (appWindow.label !== payload) return

  hideWindow()
})

useEventListener('unhandledrejection', ({ reason }) => {
  const message = isString(reason) ? reason : JSON.stringify(reason)

  error(message)
})

useEventListener('click', (event) => {
  const link = (event.target as HTMLElement).closest('a')

  if (!link) return

  const { href, target } = link

  if (target === '_blank') return

  event.preventDefault()

  if (!isURL(href)) return

  openUrl(href)
})
</script>

<template>
  <HappyProvider
    v-slot="{ wave }"
    enabled
  >
    <ConfigProvider
      :locale="getAntdLocale(generalStore.appearance.language)"
      :theme="{
        algorithm: generalStore.appearance.isDark ? darkAlgorithm : defaultAlgorithm,
      }"
      :wave="wave"
    >
      <RouterView v-if="appReady" />
    </ConfigProvider>
  </HappyProvider>
</template>
