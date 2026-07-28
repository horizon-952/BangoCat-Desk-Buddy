import assert from 'node:assert/strict'
import test from 'node:test'

import {
  clampFocusMinutes,
  getFocusRemainingSeconds,
  getNextFocusState,
} from '../src/utils/focus'

test('focus duration accepts custom minutes and clamps unsafe values', () => {
  assert.equal(clampFocusMinutes(37, 25), 37)
  assert.equal(clampFocusMinutes(0, 25), 1)
  assert.equal(clampFocusMinutes(999, 25), 180)
  assert.equal(clampFocusMinutes(Number.NaN, 25), 25)
})

test('focus completion starts the configured break', () => {
  assert.deepEqual(getNextFocusState('work', 37, 11), {
    phase: 'break',
    status: 'running',
    remainingSeconds: 11 * 60,
  })
})

test('break completion prepares a paused focus session', () => {
  assert.deepEqual(getNextFocusState('break', 37, 11), {
    phase: 'work',
    status: 'paused',
    remainingSeconds: 37 * 60,
  })
})

test('remaining focus time rounds up and never becomes negative', () => {
  assert.equal(getFocusRemainingSeconds(10_001, 10_000), 1)
  assert.equal(getFocusRemainingSeconds(9_000, 10_000), 0)
  assert.equal(getFocusRemainingSeconds(undefined, 10_000), 0)
})
