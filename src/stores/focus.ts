import { defineStore } from 'pinia'
import { ref } from 'vue'

export type FocusPhase = 'work' | 'break'
export type FocusStatus = 'idle' | 'running' | 'paused'
export type FocusCommand = 'configure' | 'start' | 'pause' | 'reset' | 'skip' | 'toggle'

export interface FocusCommandPayload {
  type: FocusCommand
  workMinutes?: number
  breakMinutes?: number
}

export interface FocusSnapshot {
  phase: FocusPhase
  status: FocusStatus
  remainingSeconds: number
  completedSessions: number
  workMinutes: number
  breakMinutes: number
}

export const useFocusStore = defineStore('focus', () => {
  const workMinutes = ref(25)
  const breakMinutes = ref(5)
  const phase = ref<FocusPhase>('work')
  const status = ref<FocusStatus>('idle')
  const endAt = ref<number>()
  const pausedRemainingSeconds = ref(25 * 60)
  const completedSessions = ref(0)

  return {
    workMinutes,
    breakMinutes,
    phase,
    status,
    endAt,
    pausedRemainingSeconds,
    completedSessions,
  }
})
