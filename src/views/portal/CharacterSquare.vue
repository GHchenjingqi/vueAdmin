<template>
  <div class="character-page">
    <header class="character-hero">
      <div class="character-hero-text">
        <h1>{{ t('portal.characterSquareTitle') }}</h1>
        <p>{{ t('portal.characterSquareSubtitle') }}</p>
      </div>
      <el-button v-if="isLoggedIn" type="primary" :icon="EditPen" @click="goPublish">{{ t('portal.publishCharacter') }}</el-button>
    </header>

    <div v-loading="loading" class="character-grid">
      <router-link v-for="item in rows" :key="item.id" :to="item.link" class="character-card">
        <div class="character-cover-wrap">
          <img v-if="item.coverImage" :src="item.coverImage" :alt="item.title" class="character-cover" />
          <div v-else class="character-cover-empty">
            <el-icon :size="30"><Avatar /></el-icon>
          </div>
        </div>
        <div class="character-body">
          <h3 class="character-title">{{ item.title }}</h3>
          <p class="character-desc">{{ item.content || t('portal.characterNoDesc') }}</p>
          <div class="character-meta">
            <span>{{ item.authorName || '-' }}</span>
            <span class="character-views">
              <el-icon><View /></el-icon>
              {{ item.viewCount ?? 0 }}
            </span>
          </div>
        </div>
      </router-link>
      <el-empty v-if="!loading && !rows.length" :description="t('portal.characterEmpty')" class="character-empty" />
    </div>

    <div v-if="hasMore" class="character-more">
      <el-button :loading="loading" @click="loadMore">{{ t('portal.poseLoadMore') }}</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Avatar, EditPen, View } from '@element-plus/icons-vue'
import { portalApi, assetApi, assetApiAvailable, type PortalPrompt } from '@/api'
import { useUserStore } from '@/stores'
import { useI18n } from '@/i18n'
import { getErrorMessage } from '@/utils/error'

interface CharacterRow {
  id: string
  title: string
  content: string
  coverImage: string
  authorName: string
  viewCount: number
  link: string
}

const { t } = useI18n()
const router = useRouter()
const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isLoggedIn)

const rows = ref<CharacterRow[]>([])
const loading = ref(false)
const page = ref(1)
const total = ref(0)
const pageSize = 12
const useAsset = ref(false)

const hasMore = computed(() => rows.value.length < total.value)

const fromPrompt = (item: PortalPrompt): CharacterRow => ({
  id: String(item.id),
  title: item.title,
  content: item.content ?? '',
  coverImage: item.coverImage ?? '',
  authorName: item.authorName ?? '',
  viewCount: item.viewCount ?? 0,
  link: `/portal/prompts/${item.id}`,
})

/** 资产模式：封面由列表接口批量返回，缺少封面的老数据才回退详情 */
const fromAsset = async (asset: {
  id: number
  name: string
  summary: string | null
  anchorText: string | null
  usageCount: number
  coverImageId: number | null
  coverUrl?: string | null
}): Promise<CharacterRow> => {
  let coverImage = asset.coverUrl ?? ''
  let content = asset.summary ?? ''
  if (!coverImage || !content) {
    try {
      const detail = await assetApi.detail(asset.id)
      const images = detail.data.images
      const cover = images.find((img) => img.id === asset.coverImageId) ?? images.find((img) => img.isPrimary === 1) ?? images[0]
      coverImage = coverImage || cover?.url || ''
      if (!content && detail.data.profile?.consistencyPrompt) content = detail.data.profile.consistencyPrompt
      if (!content && detail.data.asset.anchorText) content = detail.data.asset.anchorText
    } catch {
      // 详情加载失败时保留列表字段，不阻断整页
    }
  }
  if (!content && asset.anchorText) content = asset.anchorText
  return {
    id: String(asset.id),
    title: asset.name,
    content,
    coverImage,
    authorName: '',
    viewCount: asset.usageCount ?? 0,
    link: `/portal/assets/${asset.id}`,
  }
}

const loadAssetRows = async (): Promise<void> => {
  const res = await assetApi.list({ page: page.value, pageSize, type: 'character' })
  total.value = res.data.total
  const enriched = await Promise.all(res.data.list.map(fromAsset))
  rows.value = page.value === 1 ? enriched : [...rows.value, ...enriched]
}

const loadPromptRows = async (): Promise<void> => {
  const res = await portalApi.getPrompts({ page: page.value, pageSize, scope: 'character' })
  total.value = res.data.total
  const mapped = res.data.rows.map(fromPrompt)
  rows.value = page.value === 1 ? mapped : [...rows.value, ...mapped]
}

const load = async (): Promise<void> => {
  loading.value = true
  try {
    if (useAsset.value) await loadAssetRows()
    else await loadPromptRows()
  } catch (err: unknown) {
    ElMessage.error(getErrorMessage(err))
  } finally {
    loading.value = false
  }
}

const loadMore = (): void => {
  page.value += 1
  void load()
}

const goPublish = (): void => {
  void router.push('/portal/publish-character')
}

onMounted(async () => {
  // 探测资产接口：可用切到资产数据源，不可用保留旧 prompt 源，避免线上空白。
  useAsset.value = await assetApiAvailable()
  await load()
})
</script>

<style scoped>
.character-page {
  width: min(1680px, 100%);
  margin: 0 auto;
}
.character-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
  padding: 22px 26px;
  border-radius: var(--radius);
  background: var(--brand-gradient);
  color: #fff;
}
.character-hero h1 {
  margin: 0 0 6px;
  font-size: 22px;
  color: #fff;
}
.character-hero p {
  margin: 0;
  font-size: 13px;
  opacity: 0.85;
}
.character-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 16px;
  min-height: 200px;
}
.character-card {
  text-decoration: none;
  color: inherit;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  transition:
    transform 0.15s,
    box-shadow 0.15s;
}
.character-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
}
.character-cover-wrap {
  aspect-ratio: 1;
  background: var(--brand-soft);
}
.character-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.character-cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--ink-3);
}
.character-body {
  padding: 12px;
}
.character-title {
  margin: 0 0 6px;
  font-size: 14px;
}
.character-desc {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--ink-3);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.character-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ink-3);
}
.character-views {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.character-empty {
  grid-column: 1 / -1;
}
.character-more {
  display: flex;
  justify-content: center;
  margin-top: 18px;
}
</style>
