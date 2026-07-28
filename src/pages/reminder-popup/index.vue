<script setup lang="ts">
import { PhysicalPosition } from '@tauri-apps/api/dpi'
import { emit } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow, WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { monitorFromPoint } from '@tauri-apps/api/window'
import { useEventListener } from '@vueuse/core'
import { computed, ref } from 'vue'

import type { ReminderAction, WorkReminder } from '@/stores/reminder'

import { useTauriListen } from '@/composables/useTauriListen'
import { LISTEN_KEY, WINDOW_LABEL } from '@/constants'

const appWindow = getCurrentWebviewWindow()
const reminder = ref<WorkReminder>()
const reminderTime = computed(() => {
  if (!reminder.value) return ''

  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(reminder.value.scheduledAt)
})

function fits(value: number, size: number, start: number, available: number) {
  return value >= start && value + size <= start + available
}

async function positionNextToPet() {
  const petWindow = await WebviewWindow.getByLabel(WINDOW_LABEL.MAIN)

  if (!petWindow) return

  const petPosition = await petWindow.outerPosition()
  const petSize = await petWindow.outerSize()
  const popupSize = await appWindow.outerSize()
  const monitor = await monitorFromPoint(
    petPosition.x + petSize.width / 2,
    petPosition.y + petSize.height / 2,
  )

  if (!monitor) return

  const { position, size } = monitor.workArea
  const gap = 12
  const centeredX = petPosition.x + (petSize.width - popupSize.width) / 2
  const centeredY = petPosition.y + (petSize.height - popupSize.height) / 2
  const candidates = [
    { x: centeredX, y: petPosition.y - popupSize.height - gap },
    { x: petPosition.x + petSize.width + gap, y: centeredY },
    { x: petPosition.x - popupSize.width - gap, y: centeredY },
    { x: centeredX, y: petPosition.y + petSize.height + gap },
  ]
  const matched = candidates.find(({ x, y }) => {
    return fits(x, popupSize.width, position.x, size.width)
      && fits(y, popupSize.height, position.y, size.height)
  }) ?? candidates[0]
  const x = Math.max(position.x, Math.min(matched.x, position.x + size.width - popupSize.width))
  const y = Math.max(position.y, Math.min(matched.y, position.y + size.height - popupSize.height))

  await appWindow.setPosition(new PhysicalPosition(Math.round(x), Math.round(y)))
}

async function showReminder(payload: WorkReminder) {
  reminder.value = payload
  await positionNextToPet()
  await appWindow.show()
  await appWindow.setFocus()
}

async function handleAction(type: ReminderAction['type']) {
  if (!reminder.value) return

  await emit<ReminderAction>(LISTEN_KEY.REMINDER_ACTION, {
    id: reminder.value.id,
    type,
    minutes: type === 'snooze' ? 10 : void 0,
  })
  await appWindow.hide()
}

useTauriListen<WorkReminder>(LISTEN_KEY.REMINDER_DUE, ({ payload }) => {
  void showReminder(payload)
})

useEventListener('keydown', (event) => {
  if (event.key === 'Escape') void appWindow.hide()
})
</script>

<template>
  <main
    v-if="reminder"
    class="reminder-popup"
    data-testid="reminder-popup"
  >
    <header
      class="reminder-popup__header"
      data-tauri-drag-region
    >
      <div class="reminder-popup__icon i-lucide:bell-ring" />

      <div
        class="reminder-popup__heading"
        data-tauri-drag-region
      >
        <strong data-tauri-drag-region>{{ $t('pages.reminderPopup.title') }}</strong>
        <span data-tauri-drag-region>{{ reminderTime }}</span>
      </div>

      <button
        :aria-label="$t('pages.reminderPopup.buttons.close')"
        class="icon-button"
        :title="$t('pages.reminderPopup.buttons.close')"
        type="button"
        @click="appWindow.hide()"
      >
        <i class="i-lucide:x" />
      </button>
    </header>

    <p class="reminder-popup__content">
      {{ reminder.title }}
    </p>

    <footer class="reminder-popup__actions">
      <button
        class="button button--secondary"
        type="button"
        @click="handleAction('snooze')"
      >
        <i class="i-lucide:clock-3" />
        {{ $t('pages.reminderPopup.buttons.snooze') }}
      </button>

      <button
        class="button button--primary"
        type="button"
        @click="handleAction('complete')"
      >
        <i class="i-lucide:check" />
        {{ $t('pages.reminderPopup.buttons.complete') }}
      </button>
    </footer>
  </main>
</template>

<style scoped>
.reminder-popup {
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  padding: 14px 16px 12px;
  color: #171717;
  background: rgb(255 255 255 / 97%);
  border: 1px solid rgb(0 0 0 / 24%);
  border-left: 4px solid #1677ff;
  border-radius: 8px;
  box-shadow: 0 12px 28px rgb(0 0 0 / 24%);
}

.reminder-popup__header {
  display: grid;
  grid-template-columns: 30px 1fr 28px;
  gap: 10px;
  align-items: center;
}

.reminder-popup__icon {
  width: 22px;
  height: 22px;
  color: #1677ff;
}

.reminder-popup__heading {
  display: flex;
  gap: 8px;
  align-items: baseline;
  min-width: 0;
}

.reminder-popup__heading strong {
  font-size: 14px;
}

.reminder-popup__heading span {
  color: #737373;
  font-size: 12px;
}

.reminder-popup__content {
  margin: 10px 0 12px;
  overflow: hidden;
  font-size: 14px;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reminder-popup__actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.button,
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  cursor: pointer;
}

.icon-button i {
  width: 17px;
  height: 17px;
}

.button {
  height: 32px;
  gap: 6px;
  padding: 0 12px;
  font-size: 13px;
  border-radius: 6px;
}

.button i {
  width: 15px;
  height: 15px;
}

.button--primary {
  color: #fff;
  background: #1677ff;
}

.button--secondary {
  color: #262626;
  background: #f0f0f0;
}

.icon-button {
  width: 28px;
  height: 28px;
  color: #737373;
  background: transparent;
}

:global(.dark) .reminder-popup {
  color: #f5f5f5;
  background: rgb(24 24 24 / 97%);
  border-color: rgb(255 255 255 / 22%);
  border-left-color: #4096ff;
}

:global(.dark) .reminder-popup__heading span,
:global(.dark) .icon-button {
  color: #a3a3a3;
}

:global(.dark) .button--secondary {
  color: #f5f5f5;
  background: #3f3f46;
}
</style>
