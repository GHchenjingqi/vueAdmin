<template>
  <header class="proj-header">
    <div class="head-main">
      <button type="button" class="back-link" @click="emit('back')">← {{ t('portal.wbBack') }}</button>
      <div class="head-title">
        <el-input v-model="model.title" class="title-input" :placeholder="t('portal.projectTitlePlaceholder')" />
        <span class="code-chip">{{ project.code }}</span>
        <span class="mode-chip" :class="mode">{{ mode === 'remote' ? t('portal.wbRemoteMode') : t('portal.wbLocalMode') }}</span>
      </div>
      <el-input v-model="model.synopsis" class="synopsis-input" size="small" clearable :placeholder="t('portal.projectSynopsisPlaceholder')" />
      <div class="head-fields">
        <div class="field">
          <label>{{ t('portal.projectAspect') }}</label>
          <el-select v-model="model.aspectRatio" size="small" style="width: 100%">
            <el-option v-for="item in ASPECTS" :key="item" :label="item" :value="item" />
          </el-select>
        </div>
        <div class="field">
          <label>{{ t('portal.projectTarget') }}</label>
          <el-input-number v-model="model.targetDuration" size="small" :min="1" :max="600" controls-position="right" :placeholder="t('portal.wbOptional')" />
        </div>
      </div>
    </div>

    <div class="head-side">
      <div class="head-stats">
        <div class="stat">
          <strong>{{ stats.shots }}</strong>
          <span>{{ t('portal.projectShots') }}</span>
        </div>
        <div class="stat" :class="{ over: overTarget }">
          <strong>{{ stats.seconds }}</strong>
          <span>{{ t('portal.projectSeconds') }}</span>
        </div>
        <div class="stat">
          <strong>{{ statusLabel }}</strong>
          <span>{{ t('portal.wbStatus') }}</span>
        </div>
      </div>
      <div class="head-actions">
        <el-button size="small" :loading="saving" @click="emit('save')">{{ t('portal.wbSave') }}</el-button>
        <el-button size="small" :disabled="!stats.shots" @click="emit('export', 'json')">{{ t('portal.shotExportJson') }}</el-button>
        <el-button size="small" :disabled="!stats.shots" @click="emit('export', 'csv')">{{ t('portal.shotExportCsv') }}</el-button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/i18n'

const props = defineProps<{
  project: { title: string; synopsis: string; code: string; aspectRatio: string; targetDuration: number | null; status: string }
  stats: { shots: number; seconds: number }
  mode: 'local' | 'remote'
  saving?: boolean
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'save'): void
  (e: 'export', kind: 'json' | 'csv'): void
}>()

// 编辑器直接写父级传入的响应式对象（单一数据源），computed 仅作只读引用
const model = computed(() => props.project)

const { t } = useI18n()
const ASPECTS = ['16:9', '9:16', '1:1', '4:3', '21:9']

const statusLabel = computed(() => {
  const map: Record<string, string> = {
    draft: t('portal.projectStatusDraft'),
    storyboard: t('portal.projectStatusStoryboard'),
    done: t('portal.projectStatusDone'),
    generating: t('portal.projectStatusStoryboard'),
    review: t('portal.projectStatusStoryboard'),
    archived: t('portal.projectStatusDone'),
  }
  return map[props.project.status] ?? t('portal.projectStatusDraft')
})

const overTarget = computed(() => Boolean(props.project.targetDuration) && props.stats.seconds > Number(props.project.targetDuration))
</script>

<style scoped>
.proj-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 20px;
  padding: 18px 20px;
  margin-bottom: 16px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.back-link {
  padding: 0;
  margin-bottom: 8px;
  background: none;
  border: none;
  color: var(--brand);
  font-size: 12px;
  cursor: pointer;
}

.head-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.title-input {
  width: auto;
  min-width: 220px;
  max-width: 420px;
}

.title-input :deep(.el-input__inner) {
  font-size: 20px;
  font-weight: 600;
}

.code-chip,
.mode-chip {
  padding: 2px 8px;
  font-size: 11px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--line);
  color: var(--ink-3);
  font-family: var(--font-mono, monospace);
}

.mode-chip.local {
  color: var(--brand);
  border-color: var(--brand);
}

.mode-chip.remote {
  color: #2f7d32;
  border-color: #2f7d32;
}

.synopsis-input {
  margin: 10px 0;
  max-width: 620px;
}

.head-fields {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.head-fields .field {
  min-width: 130px;
}

.head-fields label {
  display: block;
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.head-side {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
}

.head-stats {
  display: flex;
  gap: 8px;
}

.stat {
  min-width: 76px;
  padding: 10px 12px;
  text-align: center;
  background: var(--brand-soft);
  border-radius: var(--radius);
}

.stat.over {
  background: #fdeceb;
}

.stat.over strong {
  color: #b54730;
}

.stat strong {
  display: block;
  font-size: 18px;
  line-height: 1.2;
  color: var(--brand);
}

.stat span {
  font-size: 11px;
  color: var(--ink-2);
}

.head-actions {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}

@media (max-width: 1100px) {
  .proj-header {
    grid-template-columns: 1fr;
  }
  .head-actions {
    justify-content: flex-start;
  }
}
</style>
