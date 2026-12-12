<template>
  <div class="asset-page">
    <header class="asset-hero">
      <div class="asset-hero-text">
        <h1>{{ t('portal.assetSquareTitle') }}</h1>
        <p>{{ t('portal.assetSquareSubtitle') }}</p>
      </div>
      <el-button v-if="isLoggedIn" type="primary" :icon="Plus" @click="goCreate">{{ t('portal.assetCreate') }}</el-button>
    </header>

    <el-alert v-if="!apiReady" :title="t('portal.assetUnavailable')" type="info" show-icon class="asset-tip" />

    <div class="asset-filters">
      <div class="filter-block">
        <label>{{ t('portal.assetType') }}</label>
        <el-select v-model="filterType" style="width: 150px" clearable>
          <el-option :label="t('portal.allCategories')" value="" />
          <el-option v-for="opt in typeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </div>
      <div class="filter-block">
        <label>{{ t('portal.assetStatus') }}</label>
        <el-select v-model="filterStatus" style="width: 140px" clearable>
          <el-option :label="t('portal.allCategories')" value="" />
          <el-option :label="t('portal.assetDraft')" value="draft" />
          <el-option :label="t('portal.assetPublished')" value="active" />
        </el-select>
      </div>
      <div class="filter-block filter-search">
        <label>{{ t('portal.assetName') }}</label>
        <el-input v-model="keyword" clearable :placeholder="t('portal.assetSearchPlaceholder')" @keyup.enter="reload" />
      </div>
      <button type="button" class="reset-btn" @click="resetFilters">{{ t('portal.assetReset') }}</button>
    </div>

    <div class="result-head">
      <div class="result-title">
        <strong>{{ total }}</strong>
        {{ t('portal.assetTotal') }}
      </div>
    </div>

    <div v-loading="loading" class="asset-grid">
      <article v-for="item in rows" :key="item.id" class="asset-card" @click="openEditor(item)">
        <div class="asset-cover-wrap">
          <img v-if="item.coverImage" :src="item.coverImage" :alt="item.name" class="asset-cover" />
          <div v-else class="asset-cover-empty">
            <el-icon :size="30"><Picture /></el-icon>
          </div>
          <span class="asset-type-badge">{{ typeLabel(item.type) }}</span>
        </div>
        <div class="asset-body">
          <h3 class="asset-name">
            {{ item.name }}
            <span class="asset-code">#{{ item.code }}</span>
          </h3>
          <p class="asset-summary">{{ item.summary || t('portal.characterNoDesc') }}</p>
          <div class="asset-meta">
            <span class="asset-status" :class="item.status">{{ item.status === 'active' ? t('portal.assetPublished') : t('portal.assetDraft') }}</span>
            <span>v{{ item.currentVersion }}</span>
          </div>
        </div>
      </article>
      <el-empty v-if="!loading && !rows.length" :description="t('portal.assetEmpty')" class="asset-empty" />
    </div>

    <div v-if="hasMore" class="asset-more">
      <el-button :loading="loading" @click="loadMore">{{ t('portal.assetLoadMore') }}</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Picture, Plus } from '@element-plus/icons-vue'
import { assetApi, assetApiAvailable, type AssetType, type VisualAsset } from '@/api/asset'
import { useUserStore } from '@/stores'
import { useI18n } from '@/i18n'
import { getErrorMessage } from '@/utils/error'

interface AssetRow extends VisualAsset {
  coverImage?: string
}

const { t } = useI18n()
const router = useRouter()
const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isLoggedIn)

const typeOptions: Array<{ value: AssetType; label: string }> = [
  { value: 'character', label: '角色' },
  { value: 'pose', label: '姿势' },
  { value: 'costume', label: '服饰' },
  { value: 'scene', label: '场景' },
  { value: 'prop', label: '道具' },
]

const rows = ref<AssetRow[]>([])
const loading = ref(false)
const apiReady = ref(false)
const page = ref(1)
const total = ref(0)
const pageSize = 24
const keyword = ref('')
const filterType = ref<AssetType | ''>('')
const filterStatus = ref('')

const hasMore = computed(() => rows.value.length < total.value)

const typeLabel = (type: AssetType): string => typeOptions.find((o) => o.value === type)?.label ?? type

/** 封面取图片组的首图：列表接口不含图片，逐个补封面（仅当前页，量小） */
const withCovers = async (list: VisualAsset[]): Promise<AssetRow[]> =>
  Promise.all(
    list.map(async (item) => {
      if (!item.coverImageId) return { ...item }
      try {
        const res = await assetApi.detail(item.id)
        const cover = res.data.images.find((img) => img.id === item.coverImageId) ?? res.data.images[0]
        return { ...item, coverImage: cover?.url }
      } catch {
        return { ...item }
      }
    }),
  )

const load = async (reset = false): Promise<void> => {
  if (!apiReady.value) return
  loading.value = true
  try {
    const res = await assetApi.list({
      page: page.value,
      pageSize,
      keyword: keyword.value || undefined,
      type: filterType.value || undefined,
      status: filterStatus.value || undefined,
    })
    total.value = res.data.total
    const enriched = await withCovers(res.data.list)
    rows.value = reset || page.value === 1 ? enriched : [...rows.value, ...enriched]
  } catch (err: unknown) {
    ElMessage.error(getErrorMessage(err))
  } finally {
    loading.value = false
  }
}

const reload = (): void => {
  page.value = 1
  void load(true)
}
const loadMore = (): void => {
  page.value += 1
  void load()
}
const resetFilters = (): void => {
  keyword.value = ''
  filterType.value = ''
  filterStatus.value = ''
  reload()
}
const openEditor = (item: AssetRow): void => {
  void router.push(`/portal/assets/${item.id}`)
}
const goCreate = (): void => {
  void router.push('/portal/assets/new')
}

onMounted(async () => {
  apiReady.value = await assetApiAvailable()
  if (apiReady.value) await load(true)
})
</script>

<style scoped>
.asset-page {
  width: min(1680px, 100%);
  margin: 0 auto;
}
.asset-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  padding: 22px 26px;
  border-radius: var(--radius);
  background: var(--brand-gradient);
  color: #fff;
}
.asset-hero h1 {
  margin: 0 0 6px;
  font-size: 22px;
  color: #fff;
}
.asset-hero p {
  margin: 0;
  font-size: 13px;
  opacity: 0.85;
}
.asset-tip {
  margin-bottom: 16px;
}
.asset-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px;
  padding: 16px 18px;
  margin-bottom: 16px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.filter-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.filter-block label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}
.filter-search {
  flex: 1;
  min-width: 200px;
}
.reset-btn {
  padding: 8px 14px;
  background: var(--brand-soft);
  border: 1px solid var(--brand);
  color: var(--brand);
  border-radius: var(--radius);
  cursor: pointer;
  font-size: 13px;
}
.result-head {
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--ink-2);
}
.result-title strong {
  color: var(--brand);
}
.asset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
  min-height: 200px;
}
.asset-card {
  cursor: pointer;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  transition:
    transform 0.15s,
    box-shadow 0.15s;
}
.asset-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
}
.asset-cover-wrap {
  position: relative;
  aspect-ratio: 1;
  background: var(--brand-soft);
}
.asset-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.asset-cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--ink-3);
}
.asset-type-badge {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  font-size: 11px;
  color: #fff;
  background: rgba(0, 0, 0, 0.5);
  border-radius: var(--radius-pill);
}
.asset-body {
  padding: 12px;
}
.asset-name {
  margin: 0 0 6px;
  font-size: 14px;
}
.asset-code {
  font-size: 11px;
  color: var(--ink-3);
  font-weight: 400;
}
.asset-summary {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--ink-3);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.asset-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ink-3);
}
.asset-status.active {
  color: #67c23a;
}
.asset-status.draft {
  color: #e6a23c;
}
.asset-empty {
  grid-column: 1 / -1;
}
.asset-more {
  display: flex;
  justify-content: center;
  margin-top: 18px;
}
</style>
