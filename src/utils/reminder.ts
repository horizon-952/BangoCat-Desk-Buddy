import type { ReminderRepeat, WorkReminder } from '@/stores/reminder'

const DAY_MS = 24 * 60 * 60 * 1000

function moveToNextDay(value: Date) {
  value.setDate(value.getDate() + 1)
}

function moveToNextWeekday(value: Date) {
  do {
    moveToNextDay(value)
  } while (value.getDay() === 0 || value.getDay() === 6)
}

export function getNextOccurrence(
  scheduledAt: number,
  repeat: ReminderRepeat,
  after: number,
) {
  if (repeat === 'once') return scheduledAt

  const next = new Date(scheduledAt)

  if (Number.isNaN(next.getTime())) return scheduledAt

  while (next.getTime() <= after) {
    if (repeat === 'weekdays') {
      moveToNextWeekday(next)
    } else {
      moveToNextDay(next)
    }
  }

  return next.getTime()
}

export function updateAfterTrigger(reminder: WorkReminder, triggeredAt: number): WorkReminder {
  if (reminder.repeat === 'once') {
    return {
      ...reminder,
      enabled: false,
      lastTriggeredAt: triggeredAt,
    }
  }

  return {
    ...reminder,
    scheduledAt: getNextOccurrence(reminder.scheduledAt, reminder.repeat, triggeredAt),
    lastTriggeredAt: triggeredAt,
  }
}

export function normalizeReminder(reminder: WorkReminder, now: number): WorkReminder {
  if (!reminder.enabled || reminder.repeat === 'once' || reminder.scheduledAt > now) {
    return reminder
  }

  if (now - reminder.scheduledAt < DAY_MS) return reminder

  return {
    ...reminder,
    scheduledAt: getNextOccurrence(reminder.scheduledAt, reminder.repeat, now),
  }
}
