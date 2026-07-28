<script setup lang="ts">
import { PhysicalPosition } from '@tauri-apps/api/dpi'
import { emit } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow, WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { monitorFromPoint, primaryMonitor } from '@tauri-apps/api/window'
import { useEventListener } from '@vueuse/core'
import dayjs from 'dayjs'
import { nanoid } from 'nanoid'
import { nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { WorkReminder } from '@/stores/reminder'

import { useTauriListen } from '@/composables/useTauriListen'
import { LISTEN_KEY, WINDOW_LABEL } from '@/constants'

const appWindow = getCurrentWebviewWindow()
const { t } = useI18n()
const titleInput = useTemplateRef<HTMLInputElement>('titleInput')
const title = ref('')
const delayMinutes = ref<number | 'custom'>(15)
const customTime = ref('')
const errorText = ref('')
const quickOptions = [15, 30, 60] as const

function formatDateInput(value: dayjs.Dayjs) {
  return value.format('YYYY-MM-DDTHH:mm')
}

async function positionWindow() {
  const mainWindow = await WebviewWindow.getByLabel(WINDOW_LABEL.MAIN)
  const mainPosition = await mainWindow?.outerPosition()
  const mainSize = await mainWindow?.outerSize()
  const monitor = mainPosition && mainSize
    ? await monitorFromPoint(
        mainPosition.x + mainSize.width / 2,
        mainPosition.y + mainSize.height / 2,
      )
    : await primaryMonitor()

  if (!monitor) return

  const windowSize = await appWindow.outerSize()
  const { position, size } = monitor.workArea
  const x = position.x + (size.width - windowSize.width) / 2
  const y = position.y + (size.height - windowSize.height) / 2

  await appWindow.setPosition(new PhysicalPosition(Math.round(x), Math.round(y)))
}

async function openPanel() {
  title.value = ''
  delayMinutes.value = 15
  customTime.value = formatDateInput(dayjs().add(1, 'hour').second(0))
  errorText.value = ''
  await positionWindow()
  await appWindow.show()
  await appWindow.setFocus()
  await nextTick()
  titleInput.value?.focus()
}

async function save() {
  const content = title.value.trim()
  const scheduledAt = delayMinutes.value === 'custom'
    ? dayjs(customTime.value).valueOf()
    : Date.now() + delayMinutes.value * 60_000

  if (!content) {
    errorText.value = t('pages.quickNote.hints.contentRequired')
    titleInput.value?.focus()
    return
  }

  if (!Number.isFinite(scheduledAt) || scheduledAt <= Date.now()) {
    errorText.value = t('pages.quickNote.hints.futureTimeRequired')
    return
  }

  const reminder: WorkReminder = {
    id: nanoid(),
    title: content,
    scheduledAt,
    repeat: 'once',
    enabled: true,
  }

  await emit(LISTEN_KEY.CREATE_REMINDER, reminder)
  await appWindow.hide()
}

useTauriListen<string>(LISTEN_KEY.SHOW_WINDOW, ({ payload }) => {
  if (payload === WINDOW_LABEL.QUICK_NOTE) void openPanel()
})

useEventListener('keydown', (event) => {
  if (event.key === 'Escape') void appWindow.hide()
  if (event.key === 'Enter' && !event.shiftKey) void save()
})
</script>

<template>
  <main
    class="quick-note"
    data-testid="quick-note"
  >
    <header
      class="quick-note__header"
      data-tauri-drag-region
    >
      <div class="i-lucide:notebook-pen quick-note__icon" />
      <strong data-tauri-drag-region>{{ $t('pages.quickNote.title') }}</strong>
      <button
        :aria-label="$t('pages.quickNote.buttons.cancel')"
        class="icon-button"
        type="button"
        @click="appWindow.hide()"
      >
        <i class="i-lucide:x" />
      </button>
    </header>

    <input
      ref="titleInput"
      v-model="title"
      class="quick-note__input"
      :placeholder="$t('pages.quickNote.hints.placeholder')"
      type="text"
      @input="errorText = ''"
    >

    <div class="quick-note__timing">
      <button
        v-for="minutes in quickOptions"
        :key="minutes"
        class="segment-button"
        :class="{ 'segment-button--active': delayMinutes === minutes }"
        type="button"
        @click="delayMinutes = minutes"
      >
        {{ minutes < 60
          ? $t('pages.quickNote.delays.minutes', { count: minutes })
          : $t('pages.quickNote.delays.hour') }}
      </button>

      <button
        class="segment-button"
        :class="{ 'segment-button--active': delayMinutes === 'custom' }"
        type="button"
        @click="delayMinutes = 'custom'"
      >
        {{ $t('pages.quickNote.buttons.custom') }}
      </button>
    </div>

    <input
      v-if="delayMinutes === 'custom'"
      v-model="customTime"
      class="quick-note__datetime"
      type="datetime-local"
    >

    <div class="quick-note__footer">
      <span class="quick-note__error">{{ errorText }}</span>

      <button
        class="save-button"
        type="button"
        @click="save"
      >
        <i class="i-lucide:plus" />
        {{ $t('pages.quickNote.buttons.add') }}
      </button>
    </div>
  </main>
</template>

<style scoped>
.quick-note {
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  padding: 16px;
  color: #171717;
  background: rgb(255 255 255 / 98%);
  border: 1px solid rgb(0 0 0 / 26%);
  border-radius: 8px;
  box-shadow: 0 18px 44px rgb(0 0 0 / 26%);
}

.quick-note__header {
  display: grid;
  grid-template-columns: 24px 1fr 28px;
  gap: 8px;
  align-items: center;
  margin-bottom: 14px;
  font-size: 15px;
}

.quick-note__icon {
  width: 20px;
  height: 20px;
  color: #1677ff;
}

.icon-button {
  width: 28px;
  height: 28px;
  color: #737373;
  background: transparent;
  border: 0;
  cursor: pointer;
}

.icon-button i {
  width: 17px;
  height: 17px;
}

.quick-note__input,
.quick-note__datetime {
  box-sizing: border-box;
  width: 100%;
  color: inherit;
  background: #fff;
  border: 1px solid #d4d4d4;
  border-radius: 6px;
  outline: none;
}

.quick-note__input {
  height: 40px;
  padding: 0 12px;
  font-size: 14px;
}

.quick-note__input:focus,
.quick-note__datetime:focus {
  border-color: #1677ff;
  box-shadow: 0 0 0 2px rgb(22 119 255 / 14%);
}

.quick-note__timing {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  margin-top: 12px;
  padding: 3px;
  background: #f0f0f0;
  border-radius: 6px;
}

.segment-button {
  height: 30px;
  color: #525252;
  font-size: 12px;
  background: transparent;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}

.segment-button--active {
  color: #0958d9;
  font-weight: 600;
  background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 14%);
}

.quick-note__datetime {
  height: 34px;
  margin-top: 8px;
  padding: 0 10px;
  font-size: 12px;
}

.quick-note__footer {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
}

.quick-note__error {
  overflow: hidden;
  color: #d4380d;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.save-button {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 6px;
  align-items: center;
  justify-content: center;
  height: 34px;
  padding: 0 14px;
  color: #fff;
  font-size: 13px;
  background: #1677ff;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

.save-button i {
  width: 15px;
  height: 15px;
}

:global(.dark) .quick-note {
  color: #f5f5f5;
  background: rgb(24 24 24 / 98%);
  border-color: rgb(255 255 255 / 22%);
}

:global(.dark) .quick-note__input,
:global(.dark) .quick-note__datetime,
:global(.dark) .segment-button--active {
  color: #f5f5f5;
  background: #262626;
  border-color: #525252;
}

:global(.dark) .quick-note__timing {
  background: #171717;
}
</style>
