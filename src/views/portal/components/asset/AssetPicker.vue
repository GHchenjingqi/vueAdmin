<template>
  <div class="asset-picker">
    <div class="picker-selected">
      <span v-for="item in modelValue" :key="item.assetId" class="picked-chip">
        <img v-if="item.coverImage" :src="item.coverImage" class="picked-thumb" />
        <span>{{ item.name }}</span>
        <span class="picked-version">v{{ item.version }}</span>
        <el-button link :icon="Close" class="picked-remove" @click="unpick(item)" />
      </span>
      <span v-if="!modelValue.length" class="picked-empty">{{ t('portal.assetPickerMultiTip') }}</span>
    </div>
    <el-button :icon="Plus" @click="open">{{ t('portal.assetPickerTitle') }}</el-button>

    <el-dialog v-model="visible" :title="t('portal.assetPickerTitle')" width="820px" append-to-body>
      <div class="picker-filters">
        <el-select v-if="!fixedType" v-model="filterType" style="width: 150px" clearable :placeholder="t('portal.assetType')">
          <el-option :label="t('portal.allCategories')" value="" />
          <el-option v-for="opt in typeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
        <el-input v-model="keyword" clearable :placeholder="t('portal.assetPickerSearch')" style="width: 240px" @keyup.enter="reload" />
      </div>

      <el-alert v-if="!apiReady" :title="t('portal.assetUnavailable')" type="info" show-icon class="picker-tip" />

      <div v-loading="loading" class="picker-grid">
        <div v-for="item in rows" :key="item.assetId" class="picker-card" :class="{ selected: isPicked(item) }" @click="toggle(item)">
          <div class="picker-cover">
            <img v-if="item.coverImage" :src="item.coverImage" :alt="item.name" />
            <div v-else class="picker-cover-empty">
              <el-icon :size="24"><Picture /></el-icon>
            </div>
            <span v-if="isPicked(item)" class="picker-check">
              <el-icon><Check /></el-icon>
            </span>
          </div>
          <div class="picker-info">
            <span class="picker-name">{{ item.name }}</span>
            <span class="picker-ver">v{{ item.version }}</span>
          </div>
        </div>
        <el-empty v-if="!loading && !rows.length" :description="t('portal.assetPickerEmpty')" />
      </div>

      <div v-if="hasMore" class="picker-more">
        <el-button :loading="loading" @click="loadMore">{{ t('portal.assetLoadMore') }}</el-button>
      </div>

      <template #footer>
        <el-button @click="visible = false">{{ t('portal.projectCancel') }}</el-button>
        <el-button type="primary" @click="confirm">{{ t('portal.assetPickerConfirm') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Close, Check, Picture } from '@element-plus/icons-vue'
import { assetApi, assetApiAvailable, type AssetType, type VisualAsset } from '@/api/asset'
import { useI18n } from '@/i18n'
import { getErrorMessage } from '@/utils/error'

export interface AssetPickItem {
  assetId: number
  version: number
  name: string
  type: AssetType
  coverImage?: string
}

const props = defineProps<{
  modelValue: AssetPickItem[]
  /** 固定资产类型；不传则可选全部类型 */
  fixedType?: AssetType
  multiple?: boolean
}>()
const emit = defineEmits<{ (e: 'update:modelValue', value: AssetPickItem[]): void }>()

const { t } = useI18n()

const typeOptions: Array<{ value: AssetType; label: string }> = [
  { value: 'character', label: '角色' },
  { value: 'pose', label: '姿势' },
  { value: 'costume', label: '服饰' },
  { value: 'scene', label: '场景' },
  { value: 'prop', label: '道具' },
]

const visible = ref(false)
const apiReady = ref(false)
const loading = ref(false)
const page = ref(1)
const total = ref(0)
const pageSize = 24
const keyword = ref('')
const filterType = ref<AssetType | ''>('')
const rows = ref<AssetPickItem[]>([])
/** 对话框内临时选择，确认后才写回 modelValue */
const draft = ref<AssetPickItem[]>([])

const hasMore = computed(() => rows.value.length < total.value)

watch(visible, (open) => {
  if (!open) return
  draft.value = props.modelValue.map((i) => ({ ...i }))
  page.value = 1
  rows.value = []
  if (apiReady.value) void load()
})

const toPickItem = async (asset: VisualAsset): Promise<AssetPickItem> => {
  const item: AssetPickItem = {
    assetId: asset.id,
    version: asset.currentVersion,
    name: asset.name,
    type: asset.type,
    coverImage: asset.coverUrl ?? undefined,
  }
  if (!item.coverImage && asset.coverImageId) {
    try {
      const res = await assetApi.detail(asset.id)
      const cover = res.data.images.find((img) => img.id === asset.coverImageId) ?? res.data.images[0]
      item.coverImage = cover?.url
    } catch {
      // 封面加载失败不影响选择（老数据源没有 coverUrl 时的兜底）
    }
  }
  return item
}

const load = async (): Promise<void> => {
  loading.value = true
  try {
    const res = await assetApi.list({
      page: page.value,
      pageSize,
      keyword: keyword.value || undefined,
      type: props.fixedType || filterType.value || undefined,
    })
    total.value = res.data.total
    const enriched = await Promise.all(res.data.list.map(toPickItem))
    rows.value = [...rows.value, ...enriched]
  } catch (err: unknown) {
    ElMessage.error(getErrorMessage(err))
  } finally {
    loading.value = false
  }
}

const reload = (): void => {
  page.value = 1
  rows.value = []
  void load()
}
const loadMore = (): void => {
  page.value += 1
  void load()
}

const open = async (): Promise<void> => {
  if (apiReady.value === false) {
    // 已探测不可用：直接提示，不打开空对话框
    ElMessage.info(t('portal.assetUnavailable'))
    return
  }
  visible.value = true
  if (!apiReady.value) {
    apiReady.value = await assetApiAvailable()
    if (apiReady.value) await load()
  }
}

const isPicked = (item: AssetPickItem): boolean => draft.value.some((i) => i.assetId === item.assetId)

const toggle = (item: AssetPickItem): void => {
  const index = draft.value.findIndex((i) => i.assetId === item.assetId)
  if (index >= 0) {
    draft.value.splice(index, 1)
    return
  }
  if (props.multiple === false) draft.value = [item]
  else draft.value.push(item)
}

const unpick = (item: AssetPickItem): void => {
  emit(
    'update:modelValue',
    props.modelValue.filter((i) => i.assetId !== item.assetId),
  )
}

const confirm = (): void => {
  emit(
    'update:modelValue',
    draft.value.map((i) => ({ ...i })),
  )
  visible.value = false
}
</script>

<style scoped>
.asset-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.picker-selected {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.picked-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 2px;
  font-size: 12px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
}
.picked-thumb {
  width: 22px;
  height: 22px;
  object-fit: cover;
  border-radius: 50%;
}
.picked-version {
  color: var(--ink-3);
}
.picked-remove {
  padding: 0;
}
.picked-empty {
  font-size: 12px;
  color: var(--ink-3);
}
.picker-filters {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
}
.picker-tip {
  margin-bottom: 12px;
}
.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 12px;
  min-height: 180px;
  max-height: 460px;
  overflow-y: auto;
}
.picker-card {
  cursor: pointer;
  border: 2px solid transparent;
  border-radius: var(--radius);
  overflow: hidden;
  transition: border-color 0.15s;
}
.picker-card.selected {
  border-color: var(--brand);
}
.picker-cover {
  position: relative;
  aspect-ratio: 1;
  background: var(--brand-soft);
}
.picker-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.picker-cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--ink-3);
}
.picker-check {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  background: var(--brand);
  border-radius: 50%;
}
.picker-info {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  padding: 6px;
  font-size: 12px;
}
.picker-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.picker-ver {
  color: var(--ink-3);
  flex-shrink: 0;
}
.picker-more {
  display: flex;
  justify-content: center;
  margin-top: 12px;
}
</style>
