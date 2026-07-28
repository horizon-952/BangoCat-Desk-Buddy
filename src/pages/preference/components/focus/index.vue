<script setup lang="ts">
import { emit } from '@tauri-apps/api/event'
import { Button, InputNumber, SpaceAddon, SpaceCompact } from 'antdv-next'
import { computed, onMounted, reactive, ref } from 'vue'

import type { FocusCommandPayload, FocusSnapshot } from '@/stores/focus'

import ProListItem from '@/components/pro-list-item/index.vue'
import ProList from '@/components/pro-list/index.vue'
import { useTauriListen } from '@/composables/useTauriListen'
import { LISTEN_KEY } from '@/constants'
import { useFocusStore } from '@/stores/focus'

const focusStore = useFocusStore()
const workMinutes = ref(focusStore.workMinutes)
const breakMinutes = ref(focusStore.breakMinutes)
const state = reactive<FocusSnapshot>({
  phase: focusStore.phase,
  status: focusStore.status,
  remainingSeconds: focusStore.pausedRemainingSeconds,
  completedSessions: focusStore.completedSessions,
  workMinutes: focusStore.workMinutes,
  breakMinutes: focusStore.breakMinutes,
})

const timeText = computed(() => {
  const minutes = Math.floor(state.remainingSeconds / 60)
  const seconds = state.remainingSeconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})

const statusText = computed(() => {
  return state.phase === 'break'
    ? 'pages.preference.focus.status.break'
    : 'pages.preference.focus.status.work'
})

const primaryAction = computed(() => {
  return state.status === 'running' ? 'pause' : 'start'
})

function command(type: FocusCommandPayload['type']) {
  return emit<FocusCommandPayload>(LISTEN_KEY.FOCUS_COMMAND, { type })
}

function configure() {
  return emit<FocusCommandPayload>(LISTEN_KEY.FOCUS_COMMAND, {
    type: 'configure',
    workMinutes: workMinutes.value,
    breakMinutes: breakMinutes.value,
  })
}

useTauriListen<FocusSnapshot>(LISTEN_KEY.FOCUS_CHANGED, ({ payload }) => {
  Object.assign(state, payload)

  if (document.activeElement?.tagName === 'INPUT') return

  workMinutes.value = payload.workMinutes
  breakMinutes.value = payload.breakMinutes
})

onMounted(() => emit(LISTEN_KEY.FOCUS_REQUEST_STATE))
</script>

<template>
  <ProList :title="$t('pages.preference.focus.labels.timer')">
    <div class="focus-status">
      <div>
        <div class="focus-status__phase">
          {{ $t(statusText) }}
        </div>

        <div class="focus-status__sessions">
          {{ $t('pages.preference.focus.labels.completed', { count: state.completedSessions }) }}
        </div>
      </div>

      <div
        class="focus-status__time"
        data-testid="focus-countdown"
      >
        {{ timeText }}
      </div>
    </div>

    <div class="flex justify-end gap-2">
      <Button @click="command('reset')">
        <template #icon>
          <i class="i-lucide:rotate-ccw" />
        </template>

        {{ $t('pages.preference.focus.buttons.reset') }}
      </Button>

      <Button
        v-if="state.phase === 'break'"
        @click="command('skip')"
      >
        <template #icon>
          <i class="i-lucide:skip-forward" />
        </template>

        {{ $t('pages.preference.focus.buttons.skip') }}
      </Button>

      <Button
        type="primary"
        @click="command(primaryAction)"
      >
        <template #icon>
          <i :class="state.status === 'running' ? 'i-lucide:pause' : 'i-lucide:play'" />
        </template>

        {{ $t(`pages.preference.focus.buttons.${primaryAction}`) }}
      </Button>
    </div>
  </ProList>

  <ProList :title="$t('pages.preference.focus.labels.duration')">
    <ProListItem :title="$t('pages.preference.focus.labels.workMinutes')">
      <SpaceCompact>
        <InputNumber
          v-model:value="workMinutes"
          class="w-20"
          :max="180"
          :min="1"
          :step="1"
          @change="configure"
        />

        <SpaceAddon>{{ $t('pages.preference.focus.labels.minutes') }}</SpaceAddon>
      </SpaceCompact>
    </ProListItem>

    <ProListItem :title="$t('pages.preference.focus.labels.breakMinutes')">
      <SpaceCompact>
        <InputNumber
          v-model:value="breakMinutes"
          class="w-20"
          :max="180"
          :min="1"
          :step="1"
          @change="configure"
        />

        <SpaceAddon>{{ $t('pages.preference.focus.labels.minutes') }}</SpaceAddon>
      </SpaceCompact>
    </ProListItem>
  </ProList>
</template>

<style scoped>
.focus-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 72px;
}

.focus-status__phase {
  font-size: 16px;
  font-weight: 700;
}

.focus-status__sessions {
  margin-top: 6px;
  color: var(--ant-color-text-tertiary);
  font-size: 12px;
}

.focus-status__time {
  font-variant-numeric: tabular-nums;
  color: var(--ant-color-primary);
  font-size: 36px;
  font-weight: 700;
  line-height: 1;
}
</style>
