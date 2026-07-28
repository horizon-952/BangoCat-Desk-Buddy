<script setup lang="ts">
import type { Dayjs } from 'dayjs'

import { emit } from '@tauri-apps/api/event'
import {
  Button,
  DatePicker,
  Empty,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Switch,
  Tag,
  Tooltip,
} from 'antdv-next'
import dayjs from 'dayjs'
import { nanoid } from 'nanoid'
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ReminderRepeat, WorkReminder } from '@/stores/reminder'

import ProList from '@/components/pro-list/index.vue'
import { ensureNotificationPermission } from '@/composables/useReminderScheduler'
import { useTauriListen } from '@/composables/useTauriListen'
import { LISTEN_KEY } from '@/constants'
import { useReminderStore } from '@/stores/reminder'

interface ReminderDraft {
  id?: string
  title: string
  scheduledAt: Dayjs
  repeat: ReminderRepeat
}

const reminderStore = useReminderStore()
const { t } = useI18n()
const modalOpen = ref(false)
const draft = reactive<ReminderDraft>({
  title: '',
  scheduledAt: dayjs().add(1, 'hour').second(0),
  repeat: 'once',
})

const repeatOptions = computed(() => [
  { label: t('pages.preference.reminder.repeats.once'), value: 'once' },
  { label: t('pages.preference.reminder.repeats.daily'), value: 'daily' },
  { label: t('pages.preference.reminder.repeats.weekdays'), value: 'weekdays' },
])

const sortedReminders = computed(() => {
  return [...reminderStore.reminders].sort((a, b) => a.scheduledAt - b.scheduledAt)
})

const modalTitle = computed(() => {
  const key = draft.id ? 'editReminder' : 'addReminder'

  return t(`pages.preference.reminder.buttons.${key}`)
})

useTauriListen<WorkReminder[]>(LISTEN_KEY.REMINDERS_CHANGED, ({ payload }) => {
  reminderStore.replaceReminders(payload)
})

function broadcastChanges() {
  return emit(LISTEN_KEY.REMINDERS_CHANGED, reminderStore.reminders.map(item => ({ ...item })))
}

function resetDraft() {
  draft.id = void 0
  draft.title = ''
  draft.scheduledAt = dayjs().add(1, 'hour').second(0)
  draft.repeat = 'once'
}

function openCreate() {
  resetDraft()
  modalOpen.value = true
}

function openEdit(reminder: WorkReminder) {
  draft.id = reminder.id
  draft.title = reminder.title
  draft.scheduledAt = dayjs(reminder.scheduledAt)
  draft.repeat = reminder.repeat
  modalOpen.value = true
}

async function saveReminder() {
  const title = draft.title.trim()
  const scheduledAt = draft.scheduledAt.valueOf()

  if (!title) {
    message.warning(t('pages.preference.reminder.hints.contentRequired'))
    return
  }

  if (scheduledAt <= Date.now()) {
    message.warning(t('pages.preference.reminder.hints.futureTimeRequired'))
    return
  }

  const previous = draft.id
    ? reminderStore.reminders.find(item => item.id === draft.id)
    : void 0

  reminderStore.upsertReminder({
    id: draft.id ?? nanoid(),
    title,
    scheduledAt,
    repeat: draft.repeat,
    enabled: previous?.enabled ?? true,
  })

  await broadcastChanges()

  if (!await ensureNotificationPermission(true)) {
    message.warning(t('pages.preference.reminder.hints.permissionDenied'))
  }

  modalOpen.value = false
  message.success(t('pages.preference.reminder.hints.saved'))
}

async function toggleReminder(reminder: WorkReminder, enabled: boolean) {
  reminderStore.upsertReminder({ ...reminder, enabled })
  await broadcastChanges()
}

async function removeReminder(id: string) {
  reminderStore.removeReminder(id)
  await broadcastChanges()
}

function formatTime(timestamp: number) {
  return dayjs(timestamp).format('YYYY-MM-DD HH:mm')
}
</script>

<template>
  <ProList :title="$t('pages.preference.reminder.labels.list')">
    <div class="flex justify-end">
      <Button
        type="primary"
        @click="openCreate"
      >
        <template #icon>
          <i class="i-lucide:plus" />
        </template>

        {{ $t('pages.preference.reminder.buttons.addReminder') }}
      </Button>
    </div>

    <Empty
      v-if="!sortedReminders.length"
      :description="$t('pages.preference.reminder.hints.empty')"
      :image="Empty.PRESENTED_IMAGE_SIMPLE"
    />

    <div
      v-for="reminder in sortedReminders"
      v-else
      :key="reminder.id"
      class="flex items-center justify-between gap-4 b-1 b-solid p-4 bg-elevated b-border-sec rounded-lg"
    >
      <div class="min-w-0 flex-1">
        <div class="break-words text-3.5 font-medium">
          {{ reminder.title }}
        </div>

        <div class="mt-2 flex flex-wrap items-center gap-2 text-3 color-text-tertiary">
          <span>{{ formatTime(reminder.scheduledAt) }}</span>
          <Tag>{{ $t(`pages.preference.reminder.repeats.${reminder.repeat}`) }}</Tag>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <Switch
          :checked="reminder.enabled"
          @change="value => toggleReminder(reminder, Boolean(value))"
        />

        <Tooltip :title="$t('pages.preference.reminder.buttons.editReminder')">
          <Button
            type="text"
            @click="openEdit(reminder)"
          >
            <template #icon>
              <i class="i-lucide:pencil" />
            </template>
          </Button>
        </Tooltip>

        <Popconfirm
          :description="$t('pages.preference.reminder.hints.deleteConfirm')"
          :title="$t('pages.preference.reminder.buttons.deleteReminder')"
          @confirm="removeReminder(reminder.id)"
        >
          <Tooltip :title="$t('pages.preference.reminder.buttons.deleteReminder')">
            <Button
              danger
              type="text"
            >
              <template #icon>
                <i class="i-lucide:trash-2" />
              </template>
            </Button>
          </Tooltip>
        </Popconfirm>
      </div>
    </div>
  </ProList>

  <Modal
    v-model:open="modalOpen"
    :cancel-text="$t('pages.preference.reminder.buttons.cancel')"
    centered
    :ok-text="$t('pages.preference.reminder.buttons.save')"
    :title="modalTitle"
    @ok="saveReminder"
  >
    <div class="flex flex-col gap-4 py-2">
      <label class="flex flex-col gap-2">
        <span class="text-3.5 font-medium">{{ $t('pages.preference.reminder.labels.content') }}</span>
        <Input
          v-model:value="draft.title"
          :maxlength="120"
          :placeholder="$t('pages.preference.reminder.hints.contentPlaceholder')"
          show-count
        />
      </label>

      <label class="flex flex-col gap-2">
        <span class="text-3.5 font-medium">{{ $t('pages.preference.reminder.labels.time') }}</span>
        <DatePicker
          v-model:value="draft.scheduledAt"
          class="w-full"
          format="YYYY-MM-DD HH:mm"
          :show-time="{ format: 'HH:mm' }"
        />
      </label>

      <label class="flex flex-col gap-2">
        <span class="text-3.5 font-medium">{{ $t('pages.preference.reminder.labels.repeat') }}</span>
        <Select
          v-model:value="draft.repeat"
          :options="repeatOptions"
        />
      </label>
    </div>
  </Modal>
</template>
