import { getName } from '@tauri-apps/api/app'
import { emit, listen } from '@tauri-apps/api/event'
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification'

import type { ReminderAction, WorkReminder } from '@/stores/reminder'

import { LISTEN_KEY } from '@/constants'
import { useReminderStore } from '@/stores/reminder'
import { normalizeReminder, updateAfterTrigger } from '@/utils/reminder'

const CHECK_INTERVAL = 10_000

export async function ensureNotificationPermission(request = false) {
  if (await isPermissionGranted()) return true

  if (!request) return false

  return await requestPermission() === 'granted'
}

export function useReminderScheduler() {
  const reminderStore = useReminderStore()
  let interval: ReturnType<typeof setInterval> | undefined
  const unlisteners: Array<() => void> = []
  let checking = false
  let appName = 'BongoCat'

  const syncReminders = (items: WorkReminder[]) => {
    reminderStore.replaceReminders(items)
  }

  const broadcastChanges = () => {
    return emit(LISTEN_KEY.REMINDERS_CHANGED, reminderStore.reminders.map(item => ({ ...item })))
  }

  const tick = async () => {
    if (checking) return

    checking = true

    try {
      const now = Date.now()
      const permissionGranted = await ensureNotificationPermission()
      let changed = false

      for (const original of reminderStore.reminders) {
        const reminder = normalizeReminder(original, now)

        if (reminder !== original) {
          reminderStore.upsertReminder(reminder)
          changed = true
        }

        if (!reminder.enabled || reminder.scheduledAt > now) continue

        if (permissionGranted) {
          sendNotification({
            title: `${appName} · 工作提醒`,
            body: reminder.title,
          })
        }

        await emit(LISTEN_KEY.REMINDER_DUE, reminder)
        reminderStore.upsertReminder(updateAfterTrigger(reminder, now))
        changed = true
      }

      if (changed) await broadcastChanges()
    } finally {
      checking = false
    }
  }

  const start = async () => {
    if (interval) return

    appName = await getName()
    unlisteners.push(
      await listen<WorkReminder[]>(LISTEN_KEY.REMINDERS_CHANGED, ({ payload }) => {
        syncReminders(payload)
        void tick()
      }),
      await listen<WorkReminder>(LISTEN_KEY.CREATE_REMINDER, ({ payload }) => {
        reminderStore.upsertReminder(payload)
        void broadcastChanges()
        void tick()
      }),
      await listen<ReminderAction>(LISTEN_KEY.REMINDER_ACTION, ({ payload }) => {
        if (payload.type !== 'snooze') return

        const reminder = reminderStore.reminders.find(item => item.id === payload.id)

        if (!reminder) return

        reminderStore.upsertReminder({
          ...reminder,
          enabled: true,
          scheduledAt: Date.now() + Math.max(1, payload.minutes ?? 10) * 60_000,
        })
        void broadcastChanges()
      }),
    )
    await tick()
    interval = setInterval(tick, CHECK_INTERVAL)
  }

  const stop = () => {
    if (interval) clearInterval(interval)

    interval = void 0
    unlisteners.splice(0).forEach(unlisten => unlisten())
  }

  return {
    start,
    stop,
  }
}
