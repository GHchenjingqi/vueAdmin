<template>
  <div class="asset-image-groups">
    <div v-for="group in groups" :key="group.role" class="image-group">
      <div class="group-head">
        <h4>{{ roleLabel(group.role) }}</h4>
        <span class="group-count">{{ group.items.length }}</span>
      </div>
      <div class="group-grid">
        <div v-for="img in group.items" :key="img.id" class="image-tile">
          <img :src="img.url" :alt="roleLabel(img.role)" class="tile-img" />
          <span v-if="img.isPrimary === 1" class="tile-primary">{{ t('portal.assetImagePrimarySet') }}</span>
          <div class="tile-actions">
            <el-button size="small" :icon="ArrowUp" :title="t('portal.assetImageSortUp')" @click="emit('sort', img, -1)" />
            <el-button size="small" :icon="ArrowDown" :title="t('portal.assetImageSortDown')" @click="emit('sort', img, 1)" />
            <el-button size="small" :icon="Star" :title="t('portal.assetImagePrimary')" @click="emit('primary', img)" />
            <el-button size="small" type="danger" :icon="Delete" :title="t('portal.assetImageDelete')" @click="emit('remove', img)" />
          </div>
        </div>
      </div>
    </div>
    <el-empty v-if="!images.length" :description="t('portal.assetImageEmpty')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUp, ArrowDown, Star, Delete } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import type { AssetImage, AssetImageRole } from '@/api/asset'

const props = defineProps<{ images: AssetImage[] }>()
const emit = defineEmits<{
  (e: 'sort', img: AssetImage, direction: -1 | 1): void
  (e: 'remove', img: AssetImage): void
  (e: 'primary', img: AssetImage): void
}>()

const { t } = useI18n()

const ROLE_LABELS: Record<AssetImageRole, string> = {
  turnaround_front: '正面三视图',
  turnaround_side: '侧面三视图',
  turnaround_back: '背面三视图',
  costume: '服饰',
  hairstyle: '发型',
  expression: '表情',
  prop: '道具',
  pose_ref: '姿势参考',
  scene_ref: '场景参考',
  result: '效果图',
  other: '其他',
}

const roleLabel = (role: AssetImageRole): string => ROLE_LABELS[role] ?? role

const groups = computed(() => {
  const map = new Map<AssetImageRole, AssetImage[]>()
  for (const img of props.images) {
    const list = map.get(img.role) ?? []
    list.push(img)
    map.set(img.role, list)
  }
  return Array.from(map, ([role, items]) => ({ role, items: items.sort((a, b) => a.sort - b.sort) }))
})
</script>

<style scoped>
.asset-image-groups {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.image-group {
  padding: 14px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.group-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.group-head h4 {
  margin: 0;
  font-size: 14px;
}
.group-count {
  padding: 1px 7px;
  font-size: 11px;
  color: var(--ink-3);
  background: var(--brand-soft);
  border-radius: var(--radius-pill);
}
.group-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
}
.image-tile {
  position: relative;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
}
.tile-img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}
.tile-primary {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 6px;
  font-size: 10px;
  color: #fff;
  background: var(--brand);
  border-radius: var(--radius-pill);
}
.tile-actions {
  display: flex;
  justify-content: space-around;
  padding: 4px;
  background: var(--brand-soft);
}
</style>
