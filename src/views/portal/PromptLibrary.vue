<template>
  <div class="lib-page">
    <section class="lib-hero">
      <div class="lib-hero-copy">
        <div class="lib-kicker">AI PROMPT LIBRARY · 文生图提示词素材库</div>
        <h1>{{ t('portal.libTitle') }}</h1>
        <p class="lib-lead">{{ t('portal.libSubtitle') }}</p>
        <p class="lib-desc">{{ t('portal.libDesc') }}</p>
      </div>
      <div class="lib-stats">
        <div class="lib-stat">
          <strong>{{ promptLibraryData.meta.total }}</strong>
          <span>{{ t('portal.libTotalEntries') }}</span>
        </div>
        <div class="lib-stat">
          <strong>{{ promptLibraryData.libraries.length }}</strong>
          <span>{{ t('portal.libLibraries') }}</span>
        </div>
        <div class="lib-stat">
          <strong>{{ dimensionCount }}</strong>
          <span>{{ t('portal.libDimensions') }}</span>
        </div>
      </div>
    </section>

    <div class="lib-panel">
      <div class="lib-filters">
        <div class="filter-block">
          <label>{{ t('portal.libLibrary') }}</label>
          <el-select v-model="libraryId" style="width: 150px">
            <el-option :label="t('portal.libAll')" value="" />
            <el-option v-for="lib in promptLibraryData.libraries" :key="lib.id" :label="lib.name" :value="lib.id" />
          </el-select>
        </div>
        <div class="filter-block">
          <label>{{ t('portal.libDimension') }}</label>
          <el-select v-model="dimension" style="width: 190px">
            <el-option :label="t('portal.libAll')" value="" />
            <el-option v-for="name in dimensionOptions" :key="name" :label="name" :value="name" />
          </el-select>
        </div>
        <div class="filter-block">
          <label>{{ t('portal.libScope') }}</label>
          <el-select v-model="scope" style="width: 150px">
            <el-option :label="t('portal.libAll')" value="" />
            <el-option :label="t('portal.libImageOnly')" value="image" />
            <el-option :label="t('portal.libVideoOnly')" value="video" />
          </el-select>
        </div>
        <div class="filter-block filter-search">
          <label>{{ t('portal.libSearch') }}</label>
          <el-input v-model="keyword" clearable :placeholder="t('portal.libSearchPlaceholder')" />
        </div>
        <button type="button" class="reset-btn" @click="resetFilters">{{ t('portal.libReset') }}</button>
      </div>
    </div>

    <div class="result-head">
      <div class="result-title">
        <strong>{{ filteredEntries.length }}</strong>
        {{ t('portal.libTotalEntries') }}
      </div>
      <div class="result-tip">{{ t('portal.libShown', { n: visibleCount, total: filteredEntries.length }) }}</div>
    </div>

    <div class="lib-grid">
      <article v-for="entry in visibleEntries" :key="`${entry.libraryId}-${entry.no}`" class="lib-card">
        <div class="lib-card-head">
          <h2 class="lib-item">{{ entry.item }}</h2>
          <span class="lib-no">#{{ entry.no }}</span>
        </div>
        <div class="lib-tags">
          <span class="tag library">{{ entry.libraryName }}</span>
          <span class="tag dimension">{{ entry.dimension }}</span>
          <span v-if="entry.videoOnly" class="tag video">{{ t('portal.libVideoTag') }}</span>
          <span v-if="entry.fix" class="tag fixed">{{ t('portal.libFixedTag') }}</span>
        </div>
        <p class="lib-feature">{{ entry.feature }}</p>

        <div class="lib-block lib-block-positive">
          <div class="lib-label">{{ t('portal.libPromptZh') }}</div>
          <div class="lib-text positive">{{ entry.promptZh }}</div>
          <div class="lib-label lib-label-en">{{ t('portal.libPromptEn') }}</div>
          <div class="lib-text positive en">{{ entry.promptEn }}</div>
        </div>

        <div class="lib-block">
          <div class="lib-label">{{ t('portal.libPairing') }}</div>
          <div class="lib-text">{{ entry.pairing }}</div>
        </div>

        <div class="lib-block lib-block-negative">
          <div class="lib-label">{{ t('portal.libNegative') }}</div>
          <div class="lib-text negative">{{ entry.negative }}</div>
        </div>

        <div v-if="entry.fix" class="lib-block lib-block-note">
          <div class="lib-label">{{ t('portal.libFixNote') }}</div>
          <div class="lib-text note">{{ entry.fix }}</div>
        </div>

        <div class="lib-actions">
          <el-button size="small" @click="copyText(entry, 'zh')">{{ t('portal.libCopyZh') }}</el-button>
          <el-button size="small" @click="copyText(entry, 'en')">{{ t('portal.libCopyEn') }}</el-button>
          <el-button size="small" @click="copyText(entry, 'negative')">{{ t('portal.libCopyNegative') }}</el-button>
          <el-button size="small" class="copy-all-btn" @click="copyText(entry, 'all')">{{ t('portal.libCopyAll') }}</el-button>
        </div>
      </article>
      <div v-if="!visibleEntries.length" class="lib-empty">
        <el-empty :description="t('portal.libEmpty')" />
      </div>
    </div>

    <div v-if="visibleCount < filteredEntries.length" class="load-more">
      <el-button @click="visibleCount += 20">{{ t('portal.poseLoadMore') }}</el-button>
    </div>

    <el-drawer v-model="methodOpen" :title="t('portal.libMethodTitle')" size="480px">
      <div class="method-body">
        <div class="lib-label">{{ t('portal.libSourceLabel') }}</div>
        <p>{{ promptLibraryData.meta.source }}</p>
        <div v-for="lib in promptLibraryData.libraries" :key="lib.id" class="method-lib">
          <div class="lib-label method-label">{{ lib.name }} · {{ t('portal.libMethodOf') }}</div>
          <ol>
            <li v-for="line in lib.usage" :key="line">{{ line }}</li>
          </ol>
        </div>
      </div>
    </el-drawer>

    <button type="button" class="method-trigger" @click="methodOpen = true">{{ t('portal.libMethod') }}</button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { promptLibraryData, type PromptLibraryEntry } from '@/data/promptLibrary'
import { useI18n } from '@/i18n'

const { t } = useI18n()

const libraryId = ref('')
const dimension = ref('')
const scope = ref('')
const keyword = ref('')
const visibleCount = ref(20)
const methodOpen = ref(false)

const dimensionOptions = computed(() => {
  const libs = libraryId.value ? promptLibraryData.libraries.filter((lib) => lib.id === libraryId.value) : promptLibraryData.libraries
  const dims: string[] = []
  for (const lib of libs) {
    for (const name of lib.dimensions) {
      if (!dims.includes(name)) dims.push(name)
    }
  }
  return dims
})

watch(libraryId, () => {
  dimension.value = ''
})

const dimensionCount = computed(() => new Set(promptLibraryData.libraries.flatMap((lib) => lib.dimensions)).size)

interface DecoratedEntry extends PromptLibraryEntry {
  libraryId: string
  libraryName: string
}

const allEntries = computed<DecoratedEntry[]>(() =>
  promptLibraryData.libraries.flatMap((lib) => lib.entries.map((entry) => ({ ...entry, libraryId: lib.id, libraryName: lib.name }))),
)

const filteredEntries = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  return allEntries.value.filter((entry) => {
    if (libraryId.value && entry.libraryId !== libraryId.value) return false
    if (dimension.value && entry.dimension !== dimension.value) return false
    if (scope.value === 'image' && entry.videoOnly) return false
    if (scope.value === 'video' && !entry.videoOnly) return false
    if (!key) return true
    return [entry.item, entry.feature, entry.dimension, entry.libraryName, entry.promptZh, entry.promptEn, entry.pairing, entry.negative]
      .join(' ')
      .toLowerCase()
      .includes(key)
  })
})

const visibleEntries = computed(() => filteredEntries.value.slice(0, visibleCount.value))

const resetFilters = (): void => {
  libraryId.value = ''
  dimension.value = ''
  scope.value = ''
  keyword.value = ''
  visibleCount.value = 20
}

const copyContent = (entry: DecoratedEntry, mode: 'zh' | 'en' | 'negative' | 'all'): string => {
  if (mode === 'zh') return entry.promptZh
  if (mode === 'en') return entry.promptEn
  if (mode === 'negative') return entry.negative
  return `${t('portal.libPromptZh')}：${entry.promptZh}\n${t('portal.libPromptEn')}：${entry.promptEn}\n${t('portal.libPairing')}：${entry.pairing}\n${t('portal.libNegative')}：${entry.negative}`
}

const copyText = async (entry: DecoratedEntry, mode: 'zh' | 'en' | 'negative' | 'all'): Promise<void> => {
  try {
    await navigator.clipboard.writeText(copyContent(entry, mode))
    ElMessage.success(t('portal.libCopied'))
  } catch {
    ElMessage.error(t('portal.libCopyFailed'))
  }
}
</script>

<style scoped>
.lib-page {
  padding-bottom: 40px;
}
.lib-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 30px 32px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.lib-kicker {
  color: var(--brand);
  font-size: 12px;
  letter-spacing: 1px;
  margin-bottom: 8px;
}
.lib-hero h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
  color: var(--ink);
}
.lib-lead {
  margin: 10px 0 0;
  font-size: 14px;
  color: var(--ink-2);
}
.lib-desc {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.lib-stats {
  display: flex;
  gap: 28px;
  flex-shrink: 0;
}
.lib-stat {
  text-align: center;
}
.lib-stat strong {
  display: block;
  font-size: 24px;
  color: var(--brand);
}
.lib-stat span {
  font-size: 12px;
  color: var(--ink-3);
}
.lib-panel {
  margin-top: 16px;
  padding: 18px 20px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.lib-filters {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;
}
.filter-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.filter-block label {
  font-size: 12px;
  color: var(--ink-3);
}
.filter-search {
  flex: 1;
  min-width: 200px;
}
.reset-btn {
  border: 1px solid var(--line-strong);
  background: var(--card-bg);
  color: var(--ink-2);
  font-size: 13px;
  padding: 7px 16px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 20px 0 12px;
}
.result-title {
  font-size: 13px;
  color: var(--ink-2);
}
.result-title strong {
  color: var(--brand);
}
.result-tip {
  font-size: 12px;
  color: var(--ink-3);
}
.lib-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 16px;
}
.lib-card {
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 18px;
}
.lib-card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.lib-item {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.5;
}
.lib-no {
  font-size: 11px;
  color: var(--ink-3);
  flex-shrink: 0;
}
.lib-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin: 10px 0;
}
.tag {
  font-size: 11px;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  line-height: 1.6;
}
.tag.library {
  background: var(--brand-soft);
  color: var(--brand);
}
.tag.dimension {
  background: var(--page-bg);
  color: var(--ink-2);
  border: 1px solid var(--line);
}
.tag.video {
  background: #f0f7ff;
  color: #2b6cb0;
  border: 1px solid #cfe2f7;
}
.tag.fixed {
  background: #fff7f2;
  color: #9c4221;
  border: 1px solid #f2d9c8;
}
.lib-feature {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--ink-2);
  line-height: 1.6;
}
.lib-block {
  margin-bottom: 12px;
}
.lib-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-2);
  margin-bottom: 6px;
}
.lib-label::before {
  content: '';
  width: 3px;
  height: 11px;
  border-radius: 2px;
  background: var(--brand);
}
.lib-label-en {
  margin-top: 8px;
}
.lib-text {
  background: var(--page-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 9px 11px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
  word-break: break-word;
}
.lib-block-positive .lib-label::before {
  background: #38a169;
}
.lib-text.positive {
  background: #f2fbf5;
  border-color: #c9ecd5;
  color: #276749;
}
.lib-text.positive.en {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}
.lib-block-negative .lib-label {
  color: #b63b3b;
}
.lib-block-negative .lib-label::before {
  background: #d04848;
}
.lib-text.negative {
  background: #fff0f0;
  border-color: #f5d5d5;
  color: #b63b3b;
}
.lib-block-note .lib-label {
  color: #b4543b;
}
.lib-block-note .lib-label::before {
  background: #d98a4a;
}
.lib-text.note {
  background: #fff7f2;
  border-color: #f2d9c8;
  color: #9c4221;
}
.lib-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 14px;
}
.lib-actions :deep(.copy-all-btn) {
  color: var(--brand);
  background: var(--brand-soft);
  border-color: var(--brand);
}
.lib-actions :deep(.copy-all-btn):hover,
.lib-actions :deep(.copy-all-btn):focus {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}
.lib-empty {
  grid-column: 1 / -1;
}
.load-more {
  display: flex;
  justify-content: center;
  margin-top: 24px;
}
.method-trigger {
  position: fixed;
  right: 24px;
  bottom: 24px;
  border: 1px solid var(--line-strong);
  background: var(--card-bg);
  color: var(--brand);
  font-size: 12px;
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  cursor: pointer;
  box-shadow: var(--shadow-md);
}
.method-body {
  font-size: 13px;
  color: var(--ink-2);
  line-height: 1.7;
}
.method-body p {
  margin: 8px 0 0;
}
.method-label {
  margin-top: 18px;
}
.method-lib ol {
  padding-left: 20px;
  margin: 8px 0 0;
}
.method-lib li {
  margin-bottom: 8px;
  word-break: break-word;
}
</style>
