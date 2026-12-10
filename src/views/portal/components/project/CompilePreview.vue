<template>
  <section class="compile-preview">
    <h2>{{ t('portal.wbCompileTitle') }}</h2>
    <p class="lead">{{ t('portal.wbCompileTip') }}</p>

    <div class="base-block">
      <label>{{ t('portal.shotBaseZh') }}</label>
      <div class="base-text">{{ base.zh }}</div>
    </div>
    <div class="base-block">
      <label>{{ t('portal.shotBaseEn') }}</label>
      <div class="base-text en">{{ base.en }}</div>
    </div>
    <div class="base-block">
      <label>{{ t('portal.shotBaseNeg') }}</label>
      <div class="base-text neg">{{ base.negativeZh }}</div>
    </div>

    <div v-if="compiled.length" class="preview-tabs">
      <button type="button" :class="{ active: mode === 'all' }" @click="mode = 'all'">{{ t('portal.shotAll') }}</button>
      <button v-for="shot in compiled" :key="shot.id" type="button" :class="{ active: mode === shot.id }" @click="mode = shot.id">
        {{ shot.id }}
      </button>
    </div>

    <pre class="preview-text">{{ previewText }}</pre>

    <div class="actions">
      <el-button type="primary" size="small" :disabled="!previewText.trim()" @click="copy">{{ t('portal.shotCopy') }}</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useI18n } from '@/i18n'
import { copyText } from '@/utils/clipboard'
import type { ComposerResult } from '@/utils/promptComposer'
import type { CompiledShot } from '@/utils/shotTable'

const props = defineProps<{ compiled: CompiledShot[]; base: ComposerResult; shotId?: string }>()

const { t } = useI18n()
const mode = ref(props.shotId || 'all')

watch(
  () => props.shotId,
  (value) => {
    if (value) mode.value = value
  },
)

const previewText = computed(() => {
  if (mode.value === 'all') return props.compiled.map((shot) => shot.text).join('\n\n' + '—'.repeat(24) + '\n\n')
  return props.compiled.find((shot) => shot.id === mode.value)?.text || ''
})

const copy = async (): Promise<void> => {
  try {
    await copyText(previewText.value)
    ElMessage.success(t('portal.shotCopied'))
  } catch {
    ElMessage.error(t('portal.shotCopyFailed'))
  }
}
</script>

<style scoped>
.compile-preview h2 {
  margin: 0 0 4px;
  font-size: 15px;
}

.lead {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.base-block {
  margin-top: 10px;
}

.base-block label {
  display: block;
  margin-bottom: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.base-text {
  padding: 8px 10px;
  max-height: 88px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
  background: var(--page-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  white-space: pre-wrap;
  word-break: break-word;
}

.base-text.en {
  font-family: var(--font-mono, monospace);
}

.base-text.neg {
  color: #b54730;
}

.preview-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 12px 0 10px;
}

.preview-tabs button {
  padding: 3px 10px;
  font-size: 12px;
  color: var(--ink-2);
  background: var(--card-bg);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-pill);
  cursor: pointer;
}

.preview-tabs button.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}

.preview-text {
  margin: 0;
  padding: 10px;
  max-height: 320px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.75;
  color: var(--ink-2);
  background: var(--page-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--font-mono, monospace);
}

.actions {
  margin-top: 8px;
}
</style>
