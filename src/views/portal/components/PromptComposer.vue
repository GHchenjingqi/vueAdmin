<template>
  <section class="composer-card">
    <button type="button" class="composer-head" @click="expanded = !expanded">
      <div class="composer-head-copy">
        <h2>{{ t('portal.composerTitle') }}</h2>
        <p>{{ t('portal.composerSubtitle') }}</p>
      </div>
      <span class="composer-toggle">{{ expanded ? t('portal.composerCollapse') : t('portal.composerExpand') }}</span>
    </button>

    <div v-show="expanded" class="composer-body">
      <div class="composer-field composer-field-subject">
        <label>{{ t('portal.composerSubject') }}</label>
        <el-input v-model="subject" type="textarea" :rows="2" :placeholder="t('portal.composerSubjectPlaceholder')" />
      </div>

      <div class="composer-grid">
        <div class="composer-field">
          <label>{{ t('portal.composerStyle') }}</label>
          <el-cascader v-model="stylePath" :options="styleOptions" filterable clearable :placeholder="t('portal.composerStylePlaceholder')" />
        </div>
        <div class="composer-field">
          <label>{{ t('portal.composerCostume') }}</label>
          <el-cascader v-model="costumePath" :options="costumeOptions" filterable clearable :placeholder="t('portal.composerCostumePlaceholder')" />
        </div>
        <div v-for="field in libraryFields" :key="field.libId" class="composer-field">
          <label>{{ field.label }}</label>
          <el-cascader
            v-model="field.model.value"
            :options="field.options"
            :props="{ multiple: true }"
            filterable
            clearable
            collapse-tags
            :placeholder="field.placeholder"
          />
        </div>
        <div class="composer-field">
          <label>{{ t('portal.composerSpecial') }}</label>
          <el-input v-model="special" clearable :placeholder="t('portal.composerSpecialPlaceholder')" />
        </div>
      </div>

      <div class="composer-actions">
        <button type="button" class="composer-reset" @click="resetAll">{{ t('portal.composerReset') }}</button>
      </div>

      <div v-if="result" class="composer-result">
        <div class="composer-block composer-block-positive">
          <div class="composer-label">{{ t('portal.composerZh') }}</div>
          <div class="composer-text positive">{{ result.zh }}</div>
          <div class="composer-label composer-label-en">{{ t('portal.composerEn') }}</div>
          <div class="composer-text positive en">{{ result.en }}</div>
        </div>
        <div class="composer-block composer-block-negative">
          <div class="composer-label">{{ t('portal.composerNegative') }}</div>
          <div class="composer-text negative">{{ result.negativeZh }}</div>
          <div class="composer-label composer-label-en">{{ t('portal.composerNegativeEn') }}</div>
          <div class="composer-text negative en">{{ result.negativeEn }}</div>
        </div>
        <div class="composer-block">
          <div class="composer-label">{{ t('portal.composerTags') }}</div>
          <div class="composer-tags">
            <span v-for="tag in result.tags" :key="tag.label" class="composer-tag">
              <b>{{ tag.label }}</b>
              {{ tag.value }}
            </span>
          </div>
        </div>
        <div v-if="result.notes.length" class="composer-block composer-block-note">
          <div class="composer-label">{{ t('portal.composerNotes') }}</div>
          <ul class="composer-notes">
            <li v-for="note in result.notes" :key="note">{{ note }}</li>
          </ul>
        </div>
        <div class="composer-copy">
          <el-button size="small" @click="copyResult('zh')">{{ t('portal.composerCopyZh') }}</el-button>
          <el-button size="small" @click="copyResult('en')">{{ t('portal.composerCopyEn') }}</el-button>
          <el-button size="small" @click="copyResult('negative')">{{ t('portal.composerCopyNegative') }}</el-button>
          <el-button size="small" class="composer-copy-all" @click="copyResult('all')">{{ t('portal.composerCopyAll') }}</el-button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { composePrompt, libraryCascaderOptions, styleGroupedOptions, type ComposerCascaderNode, type ComposerInput } from '@/utils/promptComposer'
import { costumeCascaderOptions } from '@/utils/costumeOptions'
import { useI18n } from '@/i18n'

const { t } = useI18n()

const expanded = ref(false)
const subject = ref('')
const stylePath = ref<string[]>([])
const costumePath = ref<string[]>([])
const characterNos = ref<string[]>([])
const sceneNos = ref<string[]>([])
const compositionNos = ref<string[]>([])
const lightNos = ref<string[]>([])
const cameraNos = ref<string[]>([])
const special = ref('')

const styleOptions: ComposerCascaderNode[] = styleGroupedOptions
const costumeOptions = costumeCascaderOptions

const libraryFields = computed(() => [
  {
    libId: 'characters',
    label: t('portal.composerCharacters'),
    placeholder: t('portal.composerCharactersPlaceholder'),
    options: libraryCascaderOptions('characters'),
    model: characterNos,
  },
  {
    libId: 'scene',
    label: t('portal.composerScene'),
    placeholder: t('portal.composerScenePlaceholder'),
    options: libraryCascaderOptions('scene'),
    model: sceneNos,
  },
  {
    libId: 'composition',
    label: t('portal.composerComposition'),
    placeholder: t('portal.composerCompositionPlaceholder'),
    options: libraryCascaderOptions('composition'),
    model: compositionNos,
  },
  {
    libId: 'lightcolor',
    label: t('portal.composerLight'),
    placeholder: t('portal.composerLightPlaceholder'),
    options: libraryCascaderOptions('lightcolor'),
    model: lightNos,
  },
  {
    libId: 'camera',
    label: t('portal.composerCamera'),
    placeholder: t('portal.composerCameraPlaceholder'),
    options: libraryCascaderOptions('camera'),
    model: cameraNos,
  },
])

const result = computed(() => {
  const input: ComposerInput = {
    subject: subject.value,
    styleId: stylePath.value.length === 2 ? stylePath.value[1] : '',
    costumeKey: costumePath.value.length === 3 ? costumePath.value[2] : '',
    characterNos: characterNos.value.map((path) => String(path[path.length - 1])),
    sceneNos: sceneNos.value.map((path) => String(path[path.length - 1])),
    compositionNos: compositionNos.value.map((path) => String(path[path.length - 1])),
    lightNos: lightNos.value.map((path) => String(path[path.length - 1])),
    cameraNos: cameraNos.value.map((path) => String(path[path.length - 1])),
    special: special.value,
  }
  return composePrompt(input)
})

const resetAll = (): void => {
  subject.value = ''
  stylePath.value = []
  costumePath.value = []
  characterNos.value = []
  sceneNos.value = []
  compositionNos.value = []
  lightNos.value = []
  cameraNos.value = []
  special.value = ''
}

const buildCopyText = (mode: 'zh' | 'en' | 'negative' | 'all'): string => {
  const r = result.value
  if (mode === 'zh') return r.zh
  if (mode === 'en') return r.en
  if (mode === 'negative') return `${r.negativeZh}，${r.negativeEn}`
  return [
    `${t('portal.composerZh')}：${r.zh}`,
    `${t('portal.composerEn')}：${r.en}`,
    `${t('portal.composerNegative')}：${r.negativeZh}，${r.negativeEn}`,
    `${t('portal.composerTags')}：${r.tags.map((tag) => `${tag.label}：${tag.value}`).join('｜')}`,
  ].join('\n')
}

const copyResult = async (mode: 'zh' | 'en' | 'negative' | 'all'): Promise<void> => {
  try {
    await navigator.clipboard.writeText(buildCopyText(mode))
    ElMessage.success(t('portal.composerCopied'))
  } catch {
    ElMessage.error(t('portal.composerCopyFailed'))
  }
}
</script>

<style scoped>
.composer-card {
  margin-bottom: 16px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
}
.composer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 16px 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
}
.composer-head-copy h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}
.composer-head-copy p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.composer-toggle {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--brand);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-pill);
  padding: 5px 14px;
  background: var(--card-bg);
}
.composer-body {
  padding: 4px 20px 20px;
  border-top: 1px solid var(--line);
}
.composer-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 12px;
}
.composer-field label {
  font-size: 12px;
  color: var(--ink-3);
}
.composer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 0 16px;
}
.composer-grid .composer-field {
  margin-top: 12px;
}
.composer-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}
.composer-reset {
  border: 1px solid var(--line-strong);
  background: var(--card-bg);
  color: var(--ink-2);
  font-size: 13px;
  padding: 7px 16px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.composer-result {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--line);
}
.composer-block {
  margin-bottom: 12px;
}
.composer-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-2);
  margin-bottom: 6px;
}
.composer-label::before {
  content: '';
  width: 3px;
  height: 11px;
  border-radius: 2px;
  background: var(--brand);
}
.composer-label-en {
  margin-top: 8px;
}
.composer-text {
  background: var(--page-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 9px 11px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
  word-break: break-word;
}
.composer-block-positive .composer-label::before {
  background: #38a169;
}
.composer-text.positive {
  background: #f2fbf5;
  border-color: #c9ecd5;
  color: #276749;
}
.composer-text.positive.en {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}
.composer-block-negative .composer-label {
  color: #b63b3b;
}
.composer-block-negative .composer-label::before {
  background: #d04848;
}
.composer-text.negative {
  background: #fff0f0;
  border-color: #f5d5d5;
  color: #b63b3b;
}
.composer-text.negative.en {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}
.composer-block-note .composer-label {
  color: #b4543b;
}
.composer-block-note .composer-label::before {
  background: #d98a4a;
}
.composer-notes {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.7;
  color: #9c4221;
}
.composer-notes li {
  margin-bottom: 4px;
}
.composer-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.composer-tag {
  font-size: 11px;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--brand-soft);
  color: var(--brand);
  line-height: 1.6;
}
.composer-tag b {
  font-weight: 600;
  margin-right: 2px;
}
.composer-copy {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.composer-copy :deep(.composer-copy-all) {
  color: var(--brand);
  background: var(--brand-soft);
  border-color: var(--brand);
}
.composer-copy :deep(.composer-copy-all):hover,
.composer-copy :deep(.composer-copy-all):focus {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}
</style>
