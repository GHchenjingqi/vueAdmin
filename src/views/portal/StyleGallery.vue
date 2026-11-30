<template>
  <div class="style-page">
    <section class="style-hero">
      <div class="style-hero-copy">
        <div class="style-kicker">AI IMAGE STYLE · 文生图风格参考库</div>
        <h1>{{ t('portal.styleTitle') }}</h1>
        <p class="style-lead">{{ t('portal.styleSubtitle') }}</p>
        <p class="style-desc">{{ t('portal.styleDesc') }}</p>
      </div>
      <div class="style-stats">
        <div class="style-stat">
          <strong>{{ styleData.styles.length }}</strong>
          <span>{{ t('portal.styleTotalStyles') }}</span>
        </div>
        <div class="style-stat">
          <strong>{{ styleData.categories.length }}</strong>
          <span>{{ t('portal.styleCategories') }}</span>
        </div>
        <div class="style-stat">
          <strong>4</strong>
          <span>{{ t('portal.styleElements') }}</span>
        </div>
      </div>
    </section>

    <div class="style-panel">
      <div class="style-filters">
        <div class="filter-block">
          <label>{{ t('portal.styleCategory') }}</label>
          <el-select v-model="category" style="width: 170px">
            <el-option :label="t('portal.allCategories')" value="" />
            <el-option v-for="name in styleData.categories" :key="name" :label="name" :value="name" />
          </el-select>
        </div>
        <div class="filter-block">
          <label>{{ t('portal.styleSource') }}</label>
          <el-select v-model="source" style="width: 140px">
            <el-option :label="t('portal.allCategories')" value="" />
            <el-option v-for="name in styleData.sources" :key="name" :label="name" :value="name" />
          </el-select>
        </div>
        <div class="filter-block">
          <label>{{ t('portal.styleOptimization') }}</label>
          <el-select v-model="optimization" style="width: 150px">
            <el-option :label="t('portal.allCategories')" value="" />
            <el-option :label="t('portal.styleOptRewritten')" value="已改写问题词" />
            <el-option :label="t('portal.styleOptCompleted')" value="已补全三要素" />
          </el-select>
        </div>
        <div class="filter-block filter-search">
          <label>{{ t('portal.styleSearch') }}</label>
          <el-input v-model="keyword" clearable :placeholder="t('portal.styleSearchPlaceholder')" />
        </div>
        <button type="button" class="reset-btn" @click="resetFilters">{{ t('portal.styleReset') }}</button>
      </div>
    </div>

    <div class="result-head">
      <div class="result-title">
        <strong>{{ filteredStyles.length }}</strong>
        {{ t('portal.styleTotalStyles') }}
      </div>
      <div class="result-tip">{{ t('portal.styleShown', { n: visibleCount, total: filteredStyles.length }) }}</div>
    </div>

    <div class="style-grid">
      <article v-for="item in visibleStyles" :key="item.id" class="style-card">
        <div class="style-card-head">
          <h2 class="style-name">{{ item.styleName }}</h2>
          <span class="style-id">#{{ item.id }}</span>
        </div>
        <div class="style-tags">
          <span class="tag category">{{ item.category }}</span>
          <span class="tag source">{{ item.source }}</span>
          <span v-if="item.optimization" class="tag optimized">{{ optimizationLabel(item.optimization) }}</span>
        </div>
        <p v-if="item.feature" class="style-feature">{{ item.feature }}</p>

        <div class="style-block style-block-positive">
          <div class="style-label">{{ t('portal.stylePromptZh') }}</div>
          <div class="style-text positive">{{ item.promptZh }}</div>
          <div class="style-label style-label-en">{{ t('portal.stylePromptEn') }}</div>
          <div class="style-text positive en">{{ item.promptEn }}</div>
        </div>

        <div class="style-block">
          <div class="style-label">{{ t('portal.styleComposition') }}</div>
          <div class="style-text">{{ item.composition }}</div>
        </div>

        <div class="style-block style-block-negative">
          <div class="style-label">{{ t('portal.styleNegative') }}</div>
          <div class="style-text negative">{{ item.negative }}</div>
        </div>

        <div v-if="item.issue" class="style-block style-block-note">
          <div class="style-label">{{ t('portal.styleIssue') }}</div>
          <div class="style-text note">{{ item.issue }}</div>
        </div>

        <div class="style-actions">
          <el-button size="small" @click="copyText(item, 'zh')">{{ t('portal.styleCopyZh') }}</el-button>
          <el-button size="small" @click="copyText(item, 'en')">{{ t('portal.styleCopyEn') }}</el-button>
          <el-button size="small" @click="copyText(item, 'negative')">{{ t('portal.styleCopyNegative') }}</el-button>
          <el-button size="small" class="copy-all-btn" @click="copyText(item, 'all')">{{ t('portal.styleCopyAll') }}</el-button>
        </div>
      </article>
      <div v-if="!visibleStyles.length" class="style-empty">
        <el-empty :description="t('portal.styleEmpty')" />
      </div>
    </div>

    <div v-if="visibleCount < filteredStyles.length" class="load-more">
      <el-button @click="visibleCount += 20">{{ t('portal.poseLoadMore') }}</el-button>
    </div>

    <el-drawer v-model="methodOpen" :title="t('portal.styleMethodTitle')" size="460px">
      <div class="method-body">
        <div class="style-label">{{ t('portal.styleSourceLabel') }}</div>
        <p>{{ styleData.meta.source }}</p>
        <div class="style-label method-label">{{ t('portal.styleMethodIntro') }}</div>
        <ol>
          <li v-for="line in methodLines" :key="line">{{ line }}</li>
        </ol>
        <div class="style-label method-label">{{ t('portal.styleMethodNote') }}</div>
        <p>{{ styleData.meta.note }}</p>
      </div>
    </el-drawer>

    <button type="button" class="method-trigger" @click="methodOpen = true">{{ t('portal.styleMethod') }}</button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { styleData, type StyleEntry } from '@/data/styles'
import { useI18n } from '@/i18n'

const { t } = useI18n()

const category = ref('')
const source = ref('')
const optimization = ref('')
const keyword = ref('')
const visibleCount = ref(20)
const methodOpen = ref(false)

const filteredStyles = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  return styleData.styles.filter((item) => {
    if (category.value && item.category !== category.value) return false
    if (source.value && item.source !== source.value) return false
    if (optimization.value && item.optimization !== optimization.value) return false
    if (!key) return true
    return [item.styleName, item.feature, item.category, item.source, item.promptZh, item.promptEn, item.composition, item.negative, item.issue]
      .join(' ')
      .toLowerCase()
      .includes(key)
  })
})

const visibleStyles = computed(() => filteredStyles.value.slice(0, visibleCount.value))

const resetFilters = (): void => {
  category.value = ''
  source.value = ''
  optimization.value = ''
  keyword.value = ''
  visibleCount.value = 20
}

const optimizationLabel = (value: string): string => {
  if (value === '已改写问题词') return t('portal.styleOptRewritten')
  if (value === '已补全三要素') return t('portal.styleOptCompleted')
  return value
}

const copyContent = (item: StyleEntry, mode: 'zh' | 'en' | 'negative' | 'all'): string => {
  if (mode === 'zh') return `${item.promptZh}，${item.composition}`
  if (mode === 'en') return `${item.promptEn}`
  if (mode === 'negative') return item.negative
  return `${t('portal.stylePromptZh')}：${item.promptZh}\n${t('portal.stylePromptEn')}：${item.promptEn}\n${t('portal.styleComposition')}：${item.composition}\n${t('portal.styleNegative')}：${item.negative}`
}

const copyText = async (item: StyleEntry, mode: 'zh' | 'en' | 'negative' | 'all'): Promise<void> => {
  try {
    await navigator.clipboard.writeText(copyContent(item, mode))
    ElMessage.success(t('portal.styleCopied'))
  } catch {
    ElMessage.error(t('portal.styleCopyFailed'))
  }
}

const methodLines = computed(() => [t('portal.styleMethodLine1'), t('portal.styleMethodLine2'), t('portal.styleMethodLine3')])
</script>

<style scoped>
.style-page {
  padding-bottom: 40px;
}
.style-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 30px 32px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.style-kicker {
  color: var(--brand);
  font-size: 12px;
  letter-spacing: 1px;
  margin-bottom: 8px;
}
.style-hero h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
  color: var(--ink);
}
.style-lead {
  margin: 10px 0 0;
  font-size: 14px;
  color: var(--ink-2);
}
.style-desc {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.style-stats {
  display: flex;
  gap: 28px;
  flex-shrink: 0;
}
.style-stat {
  text-align: center;
}
.style-stat strong {
  display: block;
  font-size: 24px;
  color: var(--brand);
}
.style-stat span {
  font-size: 12px;
  color: var(--ink-3);
}
.style-panel {
  margin-top: 16px;
  padding: 18px 20px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.style-filters {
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
.style-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 16px;
}
.style-card {
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 18px;
}
.style-card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.style-name {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.5;
}
.style-id {
  font-size: 11px;
  color: var(--ink-3);
  flex-shrink: 0;
}
.style-tags {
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
.tag.category {
  background: var(--brand-soft);
  color: var(--brand);
}
.tag.source {
  background: var(--page-bg);
  color: var(--ink-2);
  border: 1px solid var(--line);
}
.tag.optimized {
  background: #f0f7ff;
  color: #2b6cb0;
  border: 1px solid #cfe2f7;
}
.style-feature {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--ink-2);
  line-height: 1.6;
}
.style-block {
  margin-bottom: 12px;
}
.style-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-2);
  margin-bottom: 6px;
}
.style-label::before {
  content: '';
  width: 3px;
  height: 11px;
  border-radius: 2px;
  background: var(--brand);
}
.style-label-en {
  margin-top: 8px;
}
.style-text {
  background: var(--page-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 9px 11px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
  word-break: break-word;
}
.style-block-positive .style-label::before {
  background: #38a169;
}
.style-text.positive {
  background: #f2fbf5;
  border-color: #c9ecd5;
  color: #276749;
}
.style-text.positive.en {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}
.style-block-negative .style-label {
  color: #b63b3b;
}
.style-block-negative .style-label::before {
  background: #d04848;
}
.style-text.negative {
  background: #fff0f0;
  border-color: #f5d5d5;
  color: #b63b3b;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}
.style-block-note .style-label {
  color: #b4543b;
}
.style-block-note .style-label::before {
  background: #d98a4a;
}
.style-text.note {
  background: #fff7f2;
  border-color: #f2d9c8;
  color: #9c4221;
}
.style-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 14px;
}
.style-actions :deep(.copy-all-btn) {
  color: var(--brand);
  background: var(--brand-soft);
  border-color: var(--brand);
}
.style-actions :deep(.copy-all-btn):hover,
.style-actions :deep(.copy-all-btn):focus {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}
.style-empty {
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
.method-body ol {
  padding-left: 20px;
  margin: 8px 0 0;
}
.method-body li {
  margin-bottom: 8px;
}
</style>
