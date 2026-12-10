<template>
  <section class="lock-panel">
    <div class="lock-head">
      <div>
        <h2>{{ t('portal.shotLockTitle') }}</h2>
        <p>{{ t('portal.shotLockTip') }}</p>
      </div>
      <span class="lock-badge">{{ t('portal.shotLockOnce') }}</span>
    </div>

    <div class="lock-fields">
      <div class="field full">
        <label>{{ t('portal.shotAnchor') }}</label>
        <el-input v-model="model.characterAnchor" type="textarea" :rows="2" :placeholder="t('portal.shotAnchorPlaceholder')" />
      </div>
      <div class="field">
        <label>{{ t('portal.shotCostume') }}</label>
        <el-cascader v-model="model.costumePath" :options="costumeOptions" filterable clearable :placeholder="t('portal.shotSelectPlaceholder')" />
      </div>
      <div class="field">
        <label>{{ t('portal.shotStyle') }}</label>
        <el-cascader v-model="model.stylePath" :options="styleOptions" filterable clearable :placeholder="t('portal.shotSelectPlaceholder')" />
      </div>
      <div class="field">
        <label>{{ t('portal.shotScene') }}</label>
        <el-cascader
          v-model="model.sceneNos"
          :options="sceneOptions"
          :props="{ multiple: true }"
          collapse-tags
          filterable
          clearable
          :placeholder="t('portal.shotSelectPlaceholder')"
        />
      </div>
      <div class="field">
        <label>{{ t('portal.shotComposition') }}</label>
        <el-cascader
          v-model="model.compositionNos"
          :options="compositionOptions"
          :props="{ multiple: true }"
          collapse-tags
          filterable
          clearable
          :placeholder="t('portal.shotSelectPlaceholder')"
        />
      </div>

      <template v-if="moreOpen">
        <div class="field">
          <label>{{ t('portal.shotCharacters') }}</label>
          <el-cascader
            v-model="model.characterNos"
            :options="characterOptions"
            :props="{ multiple: true }"
            collapse-tags
            filterable
            clearable
            :placeholder="t('portal.shotSelectPlaceholder')"
          />
        </div>
        <div class="field">
          <label>{{ t('portal.shotLight') }}</label>
          <el-cascader
            v-model="model.lightNos"
            :options="lightOptions"
            :props="{ multiple: true }"
            collapse-tags
            filterable
            clearable
            :placeholder="t('portal.shotSelectPlaceholder')"
          />
        </div>
        <div class="field full">
          <label>{{ t('portal.shotCamera') }}</label>
          <el-cascader
            v-model="model.cameraNos"
            :options="cameraOptions"
            :props="{ multiple: true }"
            collapse-tags
            filterable
            clearable
            :placeholder="t('portal.shotSelectPlaceholder')"
          />
        </div>
        <div class="field full">
          <label>{{ t('portal.shotSpecial') }}</label>
          <el-input v-model="model.special" clearable :placeholder="t('portal.shotSpecialPlaceholder')" />
        </div>
        <div class="field full">
          <label>{{ t('portal.shotRefs') }}</label>
          <el-input v-model="model.referenceImages" type="textarea" :rows="2" :placeholder="t('portal.shotRefsPlaceholder')" />
        </div>
      </template>
    </div>

    <button type="button" class="more-toggle" @click="moreOpen = !moreOpen">
      {{ moreOpen ? t('portal.shotLess') : t('portal.shotMore') }}
    </button>

    <div class="locked-ids">
      <span class="locked-label">{{ t('portal.shotLockedIds') }}</span>
      <template v-if="summary.length">
        <span v-for="line in summary" :key="line" class="locked-chip">{{ line }}</span>
      </template>
      <span v-else class="locked-empty">{{ t('portal.shotLockedEmpty') }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n'
import { libraryCascaderOptions, styleGroupedOptions } from '@/utils/promptComposer'
import { costumeCascaderOptions } from '@/utils/costumeOptions'
import type { ShotLock } from '@/utils/shotTable'

const props = defineProps<{ lock: ShotLock; summary: string[] }>()

// 编辑器直接写父级传入的响应式对象（单一数据源），computed 仅作只读引用，不整体替换
const model = computed(() => props.lock)

const { t } = useI18n()
const moreOpen = ref(false)

const costumeOptions = costumeCascaderOptions
const styleOptions = styleGroupedOptions
const characterOptions = libraryCascaderOptions('characters')
const sceneOptions = libraryCascaderOptions('scene')
const compositionOptions = libraryCascaderOptions('composition')
const lightOptions = libraryCascaderOptions('lightcolor')
const cameraOptions = libraryCascaderOptions('camera')
</script>

<style scoped>
.lock-panel {
  padding: 18px;
  background: var(--brand-soft);
  border: 1px solid var(--brand);
  border-radius: var(--radius);
}

.lock-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.lock-head h2 {
  margin: 0 0 4px;
  font-size: 16px;
}

.lock-head p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.lock-badge {
  flex-shrink: 0;
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: var(--brand);
  border-radius: var(--radius-pill);
}

.lock-fields {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.field label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.field .el-cascader {
  width: 100%;
}

.more-toggle {
  margin: 14px 0 0;
  padding: 0;
  background: none;
  border: none;
  color: var(--brand);
  font-size: 12px;
  cursor: pointer;
}

.locked-ids {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--line-strong);
}

.locked-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.locked-chip {
  padding: 2px 8px;
  font-size: 11px;
  color: var(--ink-2);
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono, monospace);
}

.locked-empty {
  font-size: 12px;
  color: var(--ink-3);
}
</style>
