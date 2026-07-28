import type { FocusPhase, FocusStatus } from '@/stores/focus'

export interface FocusTransition {
  phase: FocusPhase
  status: FocusStatus
  remainingSeconds: number
}

export function clampFocusMinutes(value: number | undefined, fallback: number) {
  if (!Number.isFinite(value)) return fallback

  return Math.max(1, Math.min(180, Math.round(value!)))
}

export function getFocusRemainingSeconds(endAt: number | undefined, now: number) {
  if (!endAt) return 0

  return Math.max(0, Math.ceil((endAt - now) / 1000))
}

export function getNextFocusState(
  phase: FocusPhase,
  workMinutes: number,
  breakMinutes: number,
): FocusTransition {
  if (phase === 'work') {
    return {
      phase: 'break',
      status: 'running',
      remainingSeconds: breakMinutes * 60,
    }
  }

  return {
    phase: 'work',
    status: 'paused',
    remainingSeconds: workMinutes * 60,
  }
}
