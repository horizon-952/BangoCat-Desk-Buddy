<script setup lang="ts">
import { message as showMessage } from '@tauri-apps/plugin-dialog'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'

import ProListItem from '@/components/pro-list-item/index.vue'
import ProList from '@/components/pro-list/index.vue'
import Shortcut from '@/components/shortcut/index.vue'
import { useKeyPress } from '@/composables/useKeyPress'
import { WINDOW_LABEL } from '@/constants'
import { showWindow, toggleWindowVisible } from '@/plugins/window'
import { useCatStore } from '@/stores/cat'
import { useShortcutStore } from '@/stores/shortcut.ts'
import { isWindows } from '@/utils/platform'
import { captureScreenshot, pinClipboardImage } from '@/utils/screenshot'

const shortcutStore = useShortcutStore()
const { visibleCat, visiblePreference, quickReminder, screenshot, pasteImage, mirrorMode, penetrable, alwaysOnTop } = storeToRefs(shortcutStore)
const catStore = useCatStore()
const { t } = useI18n()

useKeyPress(visibleCat, () => {
  catStore.window.visible = !catStore.window.visible
})

useKeyPress(visiblePreference, () => {
  toggleWindowVisible(WINDOW_LABEL.PREFERENCE)
})

useKeyPress(quickReminder, () => {
  showWindow(WINDOW_LABEL.QUICK_NOTE)
})

if (isWindows) {
  useKeyPress(screenshot, () => {
    void captureScreenshot().catch(error => showMessage(
      t('composables.useAppMenu.labels.screenshotFailed', { error: String(error) }),
      { title: t('composables.useAppMenu.labels.screenshot'), kind: 'error' },
    ))
  })

  useKeyPress(pasteImage, () => {
    void pinClipboardImage().catch(error => showMessage(
      t('composables.useAppMenu.labels.pinImageFailed', { error: String(error) }),
      { title: t('composables.useAppMenu.labels.pinImage'), kind: 'error' },
    ))
  })
}

useKeyPress(mirrorMode, () => {
  catStore.model.mirror = !catStore.model.mirror
})

useKeyPress(penetrable, () => {
  catStore.window.passThrough = !catStore.window.passThrough
})

useKeyPress(alwaysOnTop, () => {
  catStore.window.alwaysOnTop = !catStore.window.alwaysOnTop
})
</script>

<template>
  <ProList :title="$t('pages.preference.shortcut.title')">
    <ProListItem
      :description="$t('pages.preference.shortcut.hints.toggleCat')"
      :title="$t('pages.preference.shortcut.labels.toggleCat')"
    >
      <Shortcut v-model="shortcutStore.visibleCat" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.shortcut.hints.togglePreferences')"
      :title="$t('pages.preference.shortcut.labels.togglePreferences')"
    >
      <Shortcut v-model="shortcutStore.visiblePreference" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.shortcut.hints.quickReminder')"
      :title="$t('pages.preference.shortcut.labels.quickReminder')"
    >
      <Shortcut v-model="shortcutStore.quickReminder" />
    </ProListItem>

    <ProListItem
      v-if="isWindows"
      :description="$t('pages.preference.shortcut.hints.screenshot')"
      :title="$t('pages.preference.shortcut.labels.screenshot')"
    >
      <Shortcut v-model="shortcutStore.screenshot" />
    </ProListItem>

    <ProListItem
      v-if="isWindows"
      :description="$t('pages.preference.shortcut.hints.pasteImage')"
      :title="$t('pages.preference.shortcut.labels.pasteImage')"
    >
      <Shortcut v-model="shortcutStore.pasteImage" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.shortcut.hints.mirrorMode')"
      :title="$t('pages.preference.shortcut.labels.mirrorMode')"
    >
      <Shortcut v-model="shortcutStore.mirrorMode" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.shortcut.hints.passThrough')"
      :title="$t('pages.preference.shortcut.labels.passThrough')"
    >
      <Shortcut v-model="shortcutStore.penetrable" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.shortcut.hints.alwaysOnTop')"
      :title="$t('pages.preference.shortcut.labels.alwaysOnTop')"
    >
      <Shortcut v-model="shortcutStore.alwaysOnTop" />
    </ProListItem>
  </ProList>
</template>
