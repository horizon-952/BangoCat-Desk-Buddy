import { getName } from '@tauri-apps/api/app'
import { emit, listen } from '@tauri-apps/api/event'
import { sendNotification } from '@tauri-apps/plugin-notification'

import type { FocusCommandPayload, FocusSnapshot } from '@/stores/focus'

import { LISTEN_KEY } from '@/constants'
import { i18n } from '@/locales'
import { useFocusStore } from '@/stores/focus'
import { clampFocusMinutes, getFocusRemainingSeconds, getNextFocusState } from '@/utils/focus'

import { ensureNotificationPermission } from './useReminderScheduler'

const TICK_INTERVAL = 500

export function useFocusTimer() {
  const focusStore = useFocusStore()
  const unlisteners: Array<() => void> = []
  let interval: ReturnType<typeof setInterval> | undefined
  let appName = 'BongoCat'

  const phaseDurationSeconds = () => {
    const minutes = focusStore.phase === 'work'
      ? focusStore.workMinutes
      : focusStore.breakMinutes

    return minutes * 60
  }

  const remainingSeconds = (now = Date.now()) => {
    if (focusStore.status === 'running' && focusStore.endAt) {
      return getFocusRemainingSeconds(focusStore.endAt, now)
    }

    return Math.max(0, focusStore.pausedRemainingSeconds)
  }

  const snapshot = (now = Date.now()): FocusSnapshot => ({
    phase: focusStore.phase,
    status: focusStore.status,
    remainingSeconds: remainingSeconds(now),
    completedSessions: focusStore.completedSessions,
    workMinutes: focusStore.workMinutes,
    breakMinutes: focusStore.breakMinutes,
  })

  const broadcast = (now = Date.now()) => emit(LISTEN_KEY.FOCUS_CHANGED, snapshot(now))

  const notify = async (body: string) => {
    if (!await ensureNotificationPermission()) return

    sendNotification({
      title: `${appName} · ${i18n.global.t('pages.preference.focus.title')}`,
      body,
    })
  }

  const resetToWork = () => {
    focusStore.phase = 'work'
    focusStore.status = 'idle'
    focusStore.endAt = void 0
    focusStore.pausedRemainingSeconds = focusStore.workMinutes * 60
  }

  const transition = async (now: number) => {
    const previousPhase = focusStore.phase
    const next = getNextFocusState(
      focusStore.phase,
      focusStore.workMinutes,
      focusStore.breakMinutes,
    )

    if (previousPhase === 'work') {
      focusStore.completedSessions += 1
    }

    focusStore.phase = next.phase
    focusStore.status = next.status
    focusStore.pausedRemainingSeconds = next.remainingSeconds
    focusStore.endAt = next.status === 'running'
      ? now + next.remainingSeconds * 1000
      : void 0
    await notify(i18n.global.t(previousPhase === 'work'
      ? 'pages.preference.focus.notifications.breakStarted'
      : 'pages.preference.focus.notifications.breakFinished'))

    await broadcast(now)
  }

  const tick = async () => {
    const now = Date.now()

    if (focusStore.status === 'running' && remainingSeconds(now) === 0) {
      await transition(now)
      return
    }

    await broadcast(now)
  }

  const handleCommand = async (command: FocusCommandPayload) => {
    const now = Date.now()

    switch (command.type) {
      case 'configure': {
        focusStore.workMinutes = clampFocusMinutes(command.workMinutes, focusStore.workMinutes)
        focusStore.breakMinutes = clampFocusMinutes(command.breakMinutes, focusStore.breakMinutes)

        if (focusStore.status === 'idle') resetToWork()
        break
      }
      case 'start': {
        if (focusStore.status === 'running') break

        if (focusStore.status === 'idle') {
          focusStore.pausedRemainingSeconds = phaseDurationSeconds()
        }

        focusStore.status = 'running'
        focusStore.endAt = now + Math.max(1, focusStore.pausedRemainingSeconds) * 1000
        break
      }
      case 'pause': {
        if (focusStore.status !== 'running') break

        focusStore.pausedRemainingSeconds = remainingSeconds(now)
        focusStore.status = 'paused'
        focusStore.endAt = void 0
        break
      }
      case 'reset': {
        resetToWork()
        break
      }
      case 'skip': {
        await transition(now)
        return
      }
      case 'toggle': {
        await handleCommand({ type: focusStore.status === 'running' ? 'pause' : 'start' })
        return
      }
    }

    await broadcast(now)
  }

  const start = async () => {
    if (interval) return

    appName = await getName()
    unlisteners.push(
      await listen<FocusCommandPayload>(LISTEN_KEY.FOCUS_COMMAND, ({ payload }) => {
        void handleCommand(payload)
      }),
      await listen(LISTEN_KEY.FOCUS_REQUEST_STATE, () => {
        void broadcast()
      }),
    )

    await tick()
    interval = setInterval(tick, TICK_INTERVAL)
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
