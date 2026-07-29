<script setup lang="ts">
import { invoke } from '@tauri-apps/api/core'
import { emit } from '@tauri-apps/api/event'
import {
  Button,
  Checkbox,
  Empty,
  message,
  Modal,
  Spin,
  Switch,
  Tag,
  Tooltip,
} from 'antdv-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type {
  CacheCategory,
  CacheCleanResult,
  CacheScanResult,
  MaintenanceActivePayload,
  MaintenanceOperation,
  ProcessCloseResult,
  RunningSoftware,
} from '@/utils/maintenance'

import ProList from '@/components/pro-list/index.vue'
import { useTauriListen } from '@/composables/useTauriListen'
import { INVOKE_KEY, LISTEN_KEY } from '@/constants'
import { useGeneralStore } from '@/stores/general'
import { formatBytes } from '@/utils/maintenance'

const generalStore = useGeneralStore()
const { t } = useI18n()
const categories = ref<CacheCategory[]>([])
const software = ref<RunningSoftware[]>([])
const scanningCache = ref(false)
const scanningSoftware = ref(false)
const cleaning = ref(false)
const accelerating = ref(false)
const closing = ref(false)
const cacheConfirmOpen = ref(false)
const accelerationConfirmOpen = ref(false)
const softwareToClose = ref<RunningSoftware>()

const selectedCategories = computed(() => {
  const selected = new Set(generalStore.maintenance.cacheCategoryIds)
  return categories.value.filter(category => selected.has(category.id))
})

const selectedBytes = computed(() => {
  return selectedCategories.value.reduce((total, category) => total + category.bytes, 0)
})

const protectedIds = computed(() => new Set(generalStore.maintenance.protectedSoftwareIds))

const accelerationCandidates = computed(() => {
  return software.value.filter(item => item.recommended && !protectedIds.value.has(item.id))
})

const accelerationBytes = computed(() => {
  return accelerationCandidates.value.reduce((total, item) => total + item.memoryBytes, 0)
})

function replaceArray(target: string[], values: string[]) {
  target.splice(0, target.length, ...values)
}

function setMaintenanceActive(active: boolean, operation: MaintenanceOperation) {
  return emit<MaintenanceActivePayload>(LISTEN_KEY.MAINTENANCE_ACTIVE, { active, operation })
}

async function scanCache() {
  scanningCache.value = true
  try {
    const result = await invoke<CacheScanResult>(INVOKE_KEY.SCAN_CACHE_CATEGORIES)
    categories.value = result.categories

    if (!generalStore.maintenance.cacheSelectionInitialized) {
      replaceArray(
        generalStore.maintenance.cacheCategoryIds,
        result.categories.filter(category => category.selectedByDefault).map(category => category.id),
      )
      generalStore.maintenance.cacheSelectionInitialized = true
    }
  } catch (error) {
    message.error(t('pages.preference.maintenance.hints.scanFailed', { error: String(error) }))
  } finally {
    scanningCache.value = false
  }
}

async function scanSoftware() {
  scanningSoftware.value = true
  try {
    software.value = await invoke<RunningSoftware[]>(INVOKE_KEY.LIST_USER_PROCESSES)
  } catch (error) {
    message.error(t('pages.preference.maintenance.hints.processScanFailed', { error: String(error) }))
  } finally {
    scanningSoftware.value = false
  }
}

function toggleCategory(id: string) {
  const selected = new Set(generalStore.maintenance.cacheCategoryIds)
  selected.has(id) ? selected.delete(id) : selected.add(id)
  replaceArray(generalStore.maintenance.cacheCategoryIds, [...selected])
}

function toggleProtection(id: string, protectedValue: boolean) {
  const ids = new Set(generalStore.maintenance.protectedSoftwareIds)
  protectedValue ? ids.add(id) : ids.delete(id)
  replaceArray(generalStore.maintenance.protectedSoftwareIds, [...ids])
}

async function cleanSelectedCache() {
  if (!selectedCategories.value.length) return

  cleaning.value = true
  await setMaintenanceActive(true, 'cache')
  try {
    const result = await invoke<CacheCleanResult>(INVOKE_KEY.CLEAN_CACHE_CATEGORIES, {
      categoryIds: selectedCategories.value.map(category => category.id),
    })
    cacheConfirmOpen.value = false
    message.success(t('pages.preference.maintenance.hints.cleanResult', {
      size: formatBytes(result.removedBytes),
      files: result.removedFiles,
      failed: result.failedItems,
    }))
    await scanCache()
  } catch (error) {
    message.error(t('pages.preference.maintenance.hints.cleanFailed', { error: String(error) }))
  } finally {
    await setMaintenanceActive(false, 'cache')
    cleaning.value = false
  }
}

async function accelerate() {
  if (!accelerationCandidates.value.length) return

  accelerating.value = true
  await setMaintenanceActive(true, 'accelerate')
  try {
    const result = await invoke<ProcessCloseResult>(INVOKE_KEY.ACCELERATE_USER_PROCESSES, {
      protectedSoftwareIds: generalStore.maintenance.protectedSoftwareIds,
    })
    accelerationConfirmOpen.value = false
    message.success(t('pages.preference.maintenance.hints.accelerationResult', {
      software: result.closedSoftware,
      size: formatBytes(result.releasedMemoryBytes),
      failed: result.failedProcesses,
    }))
    await scanSoftware()
  } catch (error) {
    message.error(t('pages.preference.maintenance.hints.accelerationFailed', { error: String(error) }))
  } finally {
    await setMaintenanceActive(false, 'accelerate')
    accelerating.value = false
  }
}

async function closeSoftware() {
  const target = softwareToClose.value
  if (!target) return

  closing.value = true
  await setMaintenanceActive(true, 'close')
  try {
    const result = await invoke<ProcessCloseResult>(INVOKE_KEY.CLOSE_USER_PROCESSES, {
      softwareIds: [target.id],
    })
    softwareToClose.value = void 0
    message.success(t('pages.preference.maintenance.hints.closeResult', {
      name: target.name,
      processes: result.closedProcesses,
    }))
    await scanSoftware()
  } catch (error) {
    message.error(t('pages.preference.maintenance.hints.closeFailed', { error: String(error) }))
  } finally {
    await setMaintenanceActive(false, 'close')
    closing.value = false
  }
}

function softwareStatus(item: RunningSoftware) {
  if (protectedIds.value.has(item.id)) return 'protected'
  if (item.hasVisibleWindow) return 'active'
  if (item.recommended) return 'recommended'
  return 'background'
}

useTauriListen(LISTEN_KEY.OPEN_MAINTENANCE, () => {
  scanCache()
  scanSoftware()
})
</script>

<template>
  <ProList :title="$t('pages.preference.maintenance.labels.smartAcceleration')">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="text-3 color-text-tertiary">
        {{ $t('pages.preference.maintenance.hints.accelerationPreview', {
          count: accelerationCandidates.length,
          size: formatBytes(accelerationBytes),
        }) }}
      </div>

      <div class="flex gap-2">
        <Tooltip :title="$t('pages.preference.maintenance.buttons.refreshSoftware')">
          <Button
            :loading="scanningSoftware"
            @click="scanSoftware"
          >
            <template #icon>
              <i class="i-lucide:refresh-cw" />
            </template>
          </Button>
        </Tooltip>

        <Button
          :disabled="!accelerationCandidates.length"
          type="primary"
          @click="accelerationConfirmOpen = true"
        >
          <template #icon>
            <i class="i-lucide:gauge" />
          </template>

          {{ $t('pages.preference.maintenance.buttons.accelerate') }}
        </Button>
      </div>
    </div>

    <Spin :spinning="scanningSoftware">
      <Empty
        v-if="!software.length && !scanningSoftware"
        :description="$t('pages.preference.maintenance.hints.noSoftware')"
        :image="Empty.PRESENTED_IMAGE_SIMPLE"
      />

      <div
        v-for="item in software"
        v-else
        :key="item.id"
        class="flex items-center justify-between gap-4 b-1 b-solid p-4 bg-elevated b-border-sec rounded-lg"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="truncate text-3.5 font-medium">{{ item.name }}</span>
            <Tag :color="item.recommended && !protectedIds.has(item.id) ? 'green' : void 0">
              {{ $t(`pages.preference.maintenance.status.${softwareStatus(item)}`) }}
            </Tag>
          </div>

          <Tooltip :title="item.executablePath">
            <div class="mt-2 max-w-120 truncate text-3 color-text-tertiary">
              {{ formatBytes(item.memoryBytes) }} ·
              {{ $t('pages.preference.maintenance.hints.processCount', { count: item.processCount }) }} ·
              {{ item.executablePath }}
            </div>
          </Tooltip>
        </div>

        <div class="flex shrink-0 items-center gap-3">
          <Tooltip :title="$t('pages.preference.maintenance.hints.protection')">
            <Switch
              :checked="protectedIds.has(item.id)"
              @change="value => toggleProtection(item.id, Boolean(value))"
            />
          </Tooltip>

          <Tooltip :title="$t('pages.preference.maintenance.buttons.closeSoftware')">
            <Button
              danger
              type="text"
              @click="softwareToClose = item"
            >
              <template #icon>
                <i class="i-lucide:power" />
              </template>
            </Button>
          </Tooltip>
        </div>
      </div>
    </Spin>
  </ProList>

  <ProList :title="$t('pages.preference.maintenance.labels.cacheCleaner')">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="text-3 color-text-tertiary">
        {{ $t('pages.preference.maintenance.hints.cachePreview', {
          count: selectedCategories.length,
          size: formatBytes(selectedBytes),
        }) }}
      </div>

      <div class="flex gap-2">
        <Button
          :loading="scanningCache"
          @click="scanCache"
        >
          <template #icon>
            <i class="i-lucide:scan-search" />
          </template>

          {{ $t('pages.preference.maintenance.buttons.scan') }}
        </Button>

        <Button
          danger
          :disabled="!selectedCategories.length || scanningCache"
          @click="cacheConfirmOpen = true"
        >
          <template #icon>
            <i class="i-lucide:brush-cleaning" />
          </template>

          {{ $t('pages.preference.maintenance.buttons.clean') }}
        </Button>
      </div>
    </div>

    <Spin :spinning="scanningCache">
      <div
        v-for="category in categories"
        :key="category.id"
        class="flex items-center justify-between gap-4 b-1 b-solid p-4 bg-elevated b-border-sec rounded-lg"
      >
        <Checkbox
          :checked="generalStore.maintenance.cacheCategoryIds.includes(category.id)"
          @change="toggleCategory(category.id)"
        >
          <div class="ml-1">
            <div class="text-3.5 font-medium">
              {{ $t(`pages.preference.maintenance.categories.${category.id}.title`) }}
            </div>
            <div class="mt-2 text-3 color-text-tertiary">
              {{ $t(`pages.preference.maintenance.categories.${category.id}.description`) }}
            </div>
            <Tooltip :title="category.paths.join('\n')">
              <div class="mt-1 max-w-120 truncate text-3 color-text-tertiary">
                {{ category.paths[0] || $t('pages.preference.maintenance.hints.pathUnavailable') }}
              </div>
            </Tooltip>
          </div>
        </Checkbox>

        <div class="shrink-0 text-right">
          <div class="text-3.5 font-medium">
            {{ formatBytes(category.bytes) }}
          </div>
          <div class="mt-1 text-3 color-text-tertiary">
            {{ $t('pages.preference.maintenance.hints.fileCount', { count: category.files }) }}
          </div>
        </div>
      </div>
    </Spin>
  </ProList>

  <Modal
    v-model:open="accelerationConfirmOpen"
    :cancel-text="$t('pages.preference.maintenance.buttons.cancel')"
    centered
    :confirm-loading="accelerating"
    :ok-text="$t('pages.preference.maintenance.buttons.confirmAccelerate')"
    :title="$t('pages.preference.maintenance.modals.accelerationTitle')"
    @ok="accelerate"
  >
    <p>
      {{ $t('pages.preference.maintenance.modals.accelerationDescription', {
        count: accelerationCandidates.length,
        size: formatBytes(accelerationBytes),
      }) }}
    </p>
    <div class="mt-3 max-h-48 overflow-auto b-1 b-solid b-border-sec rounded-lg">
      <div
        v-for="item in accelerationCandidates"
        :key="item.id"
        class="flex justify-between gap-4 p-3 not-last:b-b-1 not-last:b-b-solid not-last:b-border-sec"
      >
        <span class="truncate">{{ item.name }}</span>
        <span class="shrink-0 color-text-tertiary">{{ formatBytes(item.memoryBytes) }}</span>
      </div>
    </div>
  </Modal>

  <Modal
    v-model:open="cacheConfirmOpen"
    :cancel-text="$t('pages.preference.maintenance.buttons.cancel')"
    centered
    :confirm-loading="cleaning"
    :ok-button-props="{ danger: true }"
    :ok-text="$t('pages.preference.maintenance.buttons.confirmClean')"
    :title="$t('pages.preference.maintenance.modals.cleanTitle')"
    @ok="cleanSelectedCache"
  >
    <p>
      {{ $t('pages.preference.maintenance.modals.cleanDescription', {
        count: selectedCategories.length,
        size: formatBytes(selectedBytes),
      }) }}
    </p>
    <p class="mt-3 color-text-tertiary">
      {{ $t('pages.preference.maintenance.modals.cleanSafety') }}
    </p>
  </Modal>

  <Modal
    :cancel-text="$t('pages.preference.maintenance.buttons.cancel')"
    centered
    :confirm-loading="closing"
    :ok-button-props="{ danger: true }"
    :ok-text="$t('pages.preference.maintenance.buttons.confirmClose')"
    :open="Boolean(softwareToClose)"
    :title="$t('pages.preference.maintenance.modals.closeTitle')"
    @cancel="softwareToClose = void 0"
    @ok="closeSoftware"
  >
    <p>
      {{ $t('pages.preference.maintenance.modals.closeDescription', {
        name: softwareToClose?.name,
        count: softwareToClose?.processCount,
      }) }}
    </p>
  </Modal>
</template>
