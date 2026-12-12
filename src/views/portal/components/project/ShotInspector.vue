<template>
  <section class="inspector">
    <div class="insp-head">
      <div>
        <h2>{{ t('portal.wbInspectorTitle') }}</h2>
        <p>{{ t('portal.wbInspectorTip') }}</p>
      </div>
      <div v-if="shot" class="insp-tags">
        <el-tag size="small" effect="plain" :type="statusTone">{{ t(statusKey) }}</el-tag>
        <span class="insp-badge">{{ model.id }}</span>
      </div>
    </div>

    <template v-if="model">
      <div class="insp-fields">
        <div class="field">
          <label>{{ t('portal.shotName') }}</label>
          <el-input v-model="model.name" size="small" clearable :placeholder="t('portal.shotNamePlaceholder')" />
        </div>
        <div class="field">
          <label>{{ t('portal.shotSeconds') }}</label>
          <el-input-number v-model="model.seconds" size="small" :min="1" :max="30" controls-position="right" />
        </div>
        <div class="field full">
          <label>{{ t('portal.shotAction') }}</label>
          <el-input v-model="model.actionPrompt" type="textarea" :rows="3" :placeholder="t('portal.shotActionPlaceholder')" />
        </div>
        <div class="field">
          <label>{{ t('portal.shotCameraField') }}</label>
          <el-input v-model="model.camera" size="small" clearable :placeholder="t('portal.shotCameraPlaceholder')" />
        </div>
        <div class="field">
          <label>{{ t('portal.shotTransition') }}</label>
          <el-input v-model="model.transition" size="small" clearable :placeholder="t('portal.shotTransitionPlaceholder')" />
        </div>
        <div class="field full">
          <label>{{ t('portal.wbDialogue') }}</label>
          <el-input v-model="model.dialogue" size="small" clearable :placeholder="t('portal.wbDialoguePlaceholder')" />
        </div>
        <div class="field full">
          <label>{{ t('portal.wbNegative') }}</label>
          <el-input v-model="model.negativePrompt" type="textarea" :rows="2" :placeholder="t('portal.wbNegativePlaceholder')" />
        </div>
      </div>

      <div class="insp-actions">
        <el-tooltip :content="t('portal.wbGenerateTip')" placement="top">
          <span>
            <el-button type="primary" size="small" :icon="VideoCamera" disabled>{{ t('portal.wbGenerate') }}</el-button>
          </span>
        </el-tooltip>
        <span class="insp-hint">{{ t('portal.wbGenerateStage') }}</span>
      </div>

      <CompilePreview :compiled="compiled" :base="base" :shot-id="model.id" />
    </template>

    <el-empty v-else :description="t('portal.wbInspectorEmpty')" :image-size="72" />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { VideoCamera } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import CompilePreview from './CompilePreview.vue'
import type { ComposerResult } from '@/utils/promptComposer'
import type { CompiledShot, ShotRow } from '@/utils/shotTable'
import { SHOT_STATUS_I18N, SHOT_STATUS_TONE, normalizeShotStatus } from '@/utils/shotStatus'

const props = defineProps<{ shot: ShotRow | null; compiled: CompiledShot[]; base: ComposerResult }>()

// 检视器直接写父级选中的镜头行（单一数据源），computed 只做空值收窄
const model = computed(() => props.shot as ShotRow)

// 状态由编译/生成流程推进，这里只展示，不提供手动切换
const statusKey = computed(() => SHOT_STATUS_I18N[normalizeShotStatus(props.shot?.status)])

const statusTone = computed(() => SHOT_STATUS_TONE[normalizeShotStatus(props.shot?.status)])

const { t } = useI18n()
</script>

<style scoped>
.inspector {
  padding: 18px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.insp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.insp-head h2 {
  margin: 0 0 4px;
  font-size: 15px;
}

.insp-head p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.insp-badge {
  flex-shrink: 0;
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: var(--brand);
  border-radius: var(--radius-pill);
}

.insp-tags {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
}

.insp-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 12px;
}

.field.full {
  grid-column: 1 / -1;
}

.field label {
  display: block;
  margin-bottom: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.field .el-input-number {
  width: 100%;
}

.insp-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 14px 0;
  padding-top: 12px;
  border-top: 1px dashed var(--line-strong);
}

.insp-hint {
  font-size: 12px;
  color: var(--ink-3);
}

@media (max-width: 720px) {
  .insp-fields {
    grid-template-columns: 1fr;
  }
}
</style>
