import { defineStore } from 'pinia'
import { ref } from 'vue'

export type ReminderRepeat = 'once' | 'daily' | 'weekdays'

export interface WorkReminder {
  id: string
  title: string
  scheduledAt: number
  repeat: ReminderRepeat
  enabled: boolean
  lastTriggeredAt?: number
}

export interface ReminderAction {
  id: string
  type: 'complete' | 'snooze'
  minutes?: number
}

export const useReminderStore = defineStore('reminder', () => {
  const reminders = ref<WorkReminder[]>([])

  const replaceReminders = (items: WorkReminder[]) => {
    reminders.value = items.map(item => ({ ...item }))
  }

  const upsertReminder = (item: WorkReminder) => {
    const index = reminders.value.findIndex(reminder => reminder.id === item.id)

    if (index === -1) {
      reminders.value.push({ ...item })
      return
    }

    reminders.value[index] = { ...item }
  }

  const removeReminder = (id: string) => {
    reminders.value = reminders.value.filter(reminder => reminder.id !== id)
  }

  return {
    reminders,
    replaceReminders,
    upsertReminder,
    removeReminder,
  }
})
