<script setup lang="ts">
import { emit } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { Flex, Spin } from 'antdv-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import UpdateApp from '@/components/update-app/index.vue'
import { useTauriListen } from '@/composables/useTauriListen'
import { useTray } from '@/composables/useTray'
import { LISTEN_KEY } from '@/constants'
import { useAppStore } from '@/stores/app'
import { useGeneralStore } from '@/stores/general'
import { useModelStore } from '@/stores/model'
import { isMac, isWindows } from '@/utils/platform'

import About from './components/about/index.vue'
import Cat from './components/cat/index.vue'
import Focus from './components/focus/index.vue'
import General from './components/general/index.vue'
import Maintenance from './components/maintenance/index.vue'
import Model from './components/model/index.vue'
import Reminder from './components/reminder/index.vue'
import Shortcut from './components/shortcut/index.vue'

useTray()
const appStore = useAppStore()
const current = ref(0)
const { t } = useI18n()
const generalStore = useGeneralStore()
const modelStore = useModelStore()
const appWindow = getCurrentWebviewWindow()

watch(() => generalStore.appearance.language, () => {
  appWindow.setTitle(t('pages.preference.title'))
}, { immediate: true })

const menus = computed(() => [
  {
    key: 'cat',
    label: t('pages.preference.cat.title'),
    icon: 'i-solar:cat-bold',
    component: Cat,
  },
  {
    key: 'general',
    label: t('pages.preference.general.title'),
    icon: 'i-solar:settings-minimalistic-bold',
    component: General,
  },
  {
    key: 'reminder',
    label: t('pages.preference.reminder.title'),
    icon: 'i-solar:alarm-bold',
    component: Reminder,
  },
  {
    key: 'focus',
    label: t('pages.preference.focus.title'),
    icon: 'i-lucide:timer',
    component: Focus,
  },
  ...(isWindows
    ? [{
        key: 'maintenance',
        label: t('pages.preference.maintenance.title'),
        icon: 'i-lucide:brush-cleaning',
        component: Maintenance,
      }]
    : []),
  {
    key: 'model',
    label: t('pages.preference.model.title'),
    icon: 'i-solar:magic-stick-3-bold',
    component: Model,
  },
  {
    key: 'shortcut',
    label: t('pages.preference.shortcut.title'),
    icon: 'i-solar:keyboard-bold',
    component: Shortcut,
  },
  {
    key: 'about',
    label: t('pages.preference.about.title'),
    icon: 'i-solar:info-circle-bold',
    component: About,
  },
])

function openMenu(key: string) {
  const index = menus.value.findIndex(item => item.key === key)

  if (index >= 0) current.value = index
}

function selectMenu(index: number) {
  current.value = index
  if (menus.value[index]?.key === 'maintenance') {
    emit(LISTEN_KEY.OPEN_MAINTENANCE)
  }
}

useTauriListen(LISTEN_KEY.OPEN_REMINDERS, () => openMenu('reminder'))
useTauriListen(LISTEN_KEY.OPEN_CAT_SETTINGS, () => openMenu('cat'))
useTauriListen(LISTEN_KEY.OPEN_FOCUS, () => openMenu('focus'))
useTauriListen(LISTEN_KEY.OPEN_MAINTENANCE, () => openMenu('maintenance'))
</script>

<template>
  <Spin
    v-if="!modelStore.modelReady"
    class="max-h-unset!"
    :description="t('pages.main.hints.switching')"
    fullscreen
    size="large"
    spinning
  />

  <Flex class="h-screen">
    <div
      class="h-full w-30 flex flex-col items-center gap-4 overflow-auto bg-gradient-from-blue-1 bg-gradient-to-black/1 bg-gradient-linear dark:bg-none"
      :class="[isMac ? 'pt-8' : 'pt-4']"
      data-tauri-drag-region
    >
      <div class="flex flex-col items-center gap-2">
        <div class="b-1 b-solid b-border-sec rounded-2xl">
          <img
            class="size-15"
            data-tauri-drag-region
            src="/logo.png"
          >
        </div>

        <span class="font-bold">{{ appStore.name }}</span>
      </div>

      <div class="flex flex-col gap-2">
        <div
          v-for="(item, index) in menus"
          :key="item.key"
          class="size-20 flex flex-col cursor-pointer items-center justify-center gap-2 transition color-text-tertiary rounded-lg hover:bg-[--ant-color-fill-tertiary] dark:color-text-secondary"
          :class="{ 'bg-container! color-blue-5! dark:color-blue-7! font-bold dark:bg-[--ant-color-fill-quaternary]!': current === index }"
          @click="selectMenu(index)"
        >
          <div
            class="size-8"
            :class="item.icon"
          />

          <span>{{ item.label }}</span>
        </div>
      </div>
    </div>

    <div
      v-for="(item, index) in menus"
      v-show="current === index"
      :key="item.key"
      class="flex-1 overflow-auto bg-[--ant-color-fill-quaternary] p-4 dark:bg-container"
      data-tauri-drag-region
    >
      <component :is="item.component" />
    </div>
  </Flex>

  <UpdateApp />
</template>
