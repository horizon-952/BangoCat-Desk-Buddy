import assert from 'node:assert/strict'
import test from 'node:test'

import type { WorkReminder } from '../src/stores/reminder'

import { getNextOccurrence, updateAfterTrigger } from '../src/utils/reminder'

test('daily reminders preserve local time and move past the trigger', () => {
  const scheduled = new Date(2026, 6, 27, 9, 30).getTime()
  const triggered = new Date(2026, 6, 27, 9, 31).getTime()
  const next = new Date(getNextOccurrence(scheduled, 'daily', triggered))

  assert.equal(next.getDate(), 28)
  assert.equal(next.getHours(), 9)
  assert.equal(next.getMinutes(), 30)
})

test('weekday reminders skip Saturday and Sunday', () => {
  const friday = new Date(2026, 6, 31, 18, 0).getTime()
  const afterFriday = new Date(2026, 6, 31, 18, 1).getTime()
  const next = new Date(getNextOccurrence(friday, 'weekdays', afterFriday))

  assert.equal(next.getDay(), 1)
  assert.equal(next.getDate(), 3)
})

test('one-time reminders disable after firing', () => {
  const reminder: WorkReminder = {
    id: 'test',
    title: 'Submit report',
    scheduledAt: 100,
    repeat: 'once',
    enabled: true,
  }

  const updated = updateAfterTrigger(reminder, 101)

  assert.equal(updated.enabled, false)
  assert.equal(updated.lastTriggeredAt, 101)
})
