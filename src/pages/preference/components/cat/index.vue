<script setup lang="ts">
import { emit } from '@tauri-apps/api/event'
import { Button, Divider, Flex, InputNumber, Select, Slider, SpaceAddon, SpaceCompact, Switch } from 'antdv-next'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import ProListItem from '@/components/pro-list-item/index.vue'
import ProList from '@/components/pro-list/index.vue'
import { LISTEN_KEY } from '@/constants'
import { useCatStore } from '@/stores/cat'
import { isWindows } from '@/utils/platform'

const catStore = useCatStore()
const { t } = useI18n()
const dockEdgeOptions = computed(() => {
  return ['auto', 'left', 'right', 'top', 'bottom'].map(value => ({
    value,
    label: t(`pages.preference.cat.dockEdges.${value}`),
  }))
})

function dockNow() {
  emit(LISTEN_KEY.DOCK_MAIN_WINDOW, catStore.window.dockEdge)
}
</script>

<template>
  <ProList :title="$t('pages.preference.cat.labels.modelSettings')">
    <ProListItem
      :description="$t('pages.preference.cat.hints.mirrorMode')"
      :title="$t('pages.preference.cat.labels.mirrorMode')"
    >
      <Switch v-model:checked="catStore.model.mirror" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.mouseMirror')"
      :title="$t('pages.preference.cat.labels.mouseMirror')"
    >
      <Switch v-model:checked="catStore.model.mouseMirror" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.ignoreMouse')"
      :title="$t('pages.preference.cat.labels.ignoreMouse')"
    >
      <Switch v-model:checked="catStore.model.ignoreMouse" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.motionSound')"
      :title="$t('pages.preference.cat.labels.motionSound')"
    >
      <Switch v-model:checked="catStore.model.motionSound" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.behavior')"
      :title="$t('pages.preference.cat.labels.behavior')"
    >
      <Switch v-model:checked="catStore.model.behavior" />
    </ProListItem>

    <ProListItem
      v-if="isWindows"
      :description="$t('pages.preference.cat.hints.autoReleaseDelay')"
      :title="$t('pages.preference.cat.labels.autoReleaseDelay')"
    >
      <SpaceCompact>
        <InputNumber
          v-model:value="catStore.model.autoReleaseDelay"
          class="w-20"
        />

        <SpaceAddon>s</SpaceAddon>
      </SpaceCompact>
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.maxFPS')"
      :title="$t('pages.preference.cat.labels.maxFPS')"
    >
      <InputNumber
        v-model:value="catStore.model.maxFPS"
        class="w-20"
        :min="0"
      />
    </ProListItem>
  </ProList>

  <ProList :title="$t('pages.preference.cat.labels.windowSettings')">
    <ProListItem
      :description="$t('pages.preference.cat.hints.passThrough')"
      :title="$t('pages.preference.cat.labels.passThrough')"
    >
      <Switch v-model:checked="catStore.window.passThrough" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.alwaysOnTop')"
      :title="$t('pages.preference.cat.labels.alwaysOnTop')"
    >
      <Switch v-model:checked="catStore.window.alwaysOnTop" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.hideOnHover')"
      :title="$t('pages.preference.cat.labels.hideOnHover')"
    >
      <Flex align="center">
        <Switch v-model:checked="catStore.window.hideOnHover" />

        <Flex
          align="center"
          class="overflow-hidden transition-all"
          :class="[catStore.window.hideOnHover ? 'w-28 opacity-100' : 'w-0 opacity-0']"
        >
          <Divider type="vertical" />

          <SpaceCompact>
            <InputNumber
              v-model:value="catStore.window.hideOnHoverDelay"
              class="w-16"
              :min="0"
            />

            <SpaceAddon>s</SpaceAddon>
          </SpaceCompact>
        </Flex>
      </Flex>
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.keepInScreen')"
      :title="$t('pages.preference.cat.labels.keepInScreen')"
    >
      <Switch v-model:checked="catStore.window.keepInScreen" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.windowSize')"
      :title="$t('pages.preference.cat.labels.windowSize')"
      vertical
    >
      <Flex
        align="center"
        gap="middle"
      >
        <Slider
          v-model:value="catStore.window.scale"
          class="flex-1 m-0!"
          :max="500"
          :min="10"
          :step="1"
          :tooltip="{ formatter: value => `${value}%` }"
        />

        <SpaceCompact>
          <InputNumber
            v-model:value="catStore.window.scale"
            class="w-20"
            :max="500"
            :min="10"
            :step="1"
          />

          <SpaceAddon>%</SpaceAddon>
        </SpaceCompact>
      </Flex>
    </ProListItem>

    <ProListItem :title="$t('pages.preference.cat.labels.windowRadius')">
      <SpaceCompact>
        <InputNumber
          v-model:value="catStore.window.radius"
          class="w-20"
          :min="0"
        />

        <SpaceAddon>%</SpaceAddon>
      </SpaceCompact>
    </ProListItem>

    <ProListItem
      :title="$t('pages.preference.cat.labels.opacity')"
      vertical
    >
      <Flex
        align="center"
        gap="middle"
      >
        <Slider
          v-model:value="catStore.window.opacity"
          class="flex-1 m-0!"
          :max="100"
          :min="10"
          :step="1"
          :tooltip="{ formatter: value => `${value}%` }"
        />

        <SpaceCompact>
          <InputNumber
            v-model:value="catStore.window.opacity"
            class="w-20"
            :max="100"
            :min="10"
            :step="1"
          />

          <SpaceAddon>%</SpaceAddon>
        </SpaceCompact>
      </Flex>
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.dockEnabled')"
      :title="$t('pages.preference.cat.labels.dockEnabled')"
    >
      <Switch v-model:checked="catStore.window.dockEnabled" />
    </ProListItem>

    <ProListItem
      :description="$t('pages.preference.cat.hints.dockEdge')"
      :title="$t('pages.preference.cat.labels.dockEdge')"
    >
      <Flex
        align="center"
        gap="small"
      >
        <Select
          v-model:value="catStore.window.dockEdge"
          class="w-28"
          :disabled="!catStore.window.dockEnabled"
          :options="dockEdgeOptions"
        />

        <Button
          :disabled="!catStore.window.dockEnabled"
          @click="dockNow"
        >
          <template #icon>
            <i class="i-lucide:panel-top-dashed" />
          </template>

          {{ $t('pages.preference.cat.buttons.dockNow') }}
        </Button>
      </Flex>
    </ProListItem>
  </ProList>
</template>
