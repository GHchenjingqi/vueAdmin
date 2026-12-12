<template>
  <section class="shot-grid">
    <div class="grid-head">
      <div>
        <h2>{{ t('portal.shotShotsTitle') }}</h2>
        <p>{{ t('portal.shotShotsTip') }}</p>
      </div>
      <el-button type="primary" :icon="Plus" @click="emit('add')">{{ t('portal.shotAdd') }}</el-button>
    </div>

    <div class="grid-body">
      <article v-for="(row, index) in shots" :key="row.id" class="grid-row" :class="{ active: row.id === selectedId }" @click="emit('select', row.id)">
        <div class="row-head">
          <span class="row-badge">{{ row.id }}</span>
          <span class="row-time">{{ compiled[index]?.start }} → {{ compiled[index]?.end }}</span>
          <span class="row-name">{{ row.name || t('portal.wbUntitledShot') }}</span>
          <el-tag class="row-status" size="small" effect="plain" :type="statusTone(row)">{{ t(statusKey(row)) }}</el-tag>
          <div class="row-actions" @click.stop>
            <el-button link :disabled="index === 0" :icon="ArrowUp" :title="t('portal.shotMoveUp')" @click="emit('move', { index, direction: -1 })" />
            <el-button
              link
              :disabled="index === shots.length - 1"
              :icon="ArrowDown"
              :title="t('portal.shotMoveDown')"
              @click="emit('move', { index, direction: 1 })"
            />
            <el-button link :icon="DocumentCopy" :title="t('portal.shotDuplicate')" @click="emit('duplicate', index)" />
            <el-button link type="danger" :icon="Delete" :title="t('portal.shotRemove')" @click="emit('remove', index)" />
          </div>
        </div>

        <div class="row-grid" @click.stop>
          <div class="field">
            <label>{{ t('portal.shotName') }}</label>
            <el-input v-model="row.name" size="small" clearable :placeholder="t('portal.shotNamePlaceholder')" />
          </div>
          <div class="field">
            <label>{{ t('portal.shotSeconds') }}</label>
            <el-input-number v-model="row.seconds" size="small" :min="1" :max="30" controls-position="right" />
          </div>
          <div class="field full">
            <label>{{ t('portal.shotAction') }}</label>
            <el-input v-model="row.actionPrompt" type="textarea" :rows="2" :placeholder="t('portal.shotActionPlaceholder')" />
          </div>
          <div class="field">
            <label>{{ t('portal.shotCameraField') }}</label>
            <el-input v-model="row.camera" size="small" clearable :placeholder="t('portal.shotCameraPlaceholder')" />
          </div>
          <div class="field">
            <label>{{ t('portal.shotTransition') }}</label>
            <el-input v-model="row.transition" size="small" clearable :placeholder="t('portal.shotTransitionPlaceholder')" />
          </div>
        </div>
      </article>

      <el-empty v-if="!shots.length" :description="t('portal.wbEmptyShots')">
        <div class="empty-actions">
          <el-button type="primary" :icon="MagicStick" @click="emit('generate')">{{ t('portal.shotGenEmptyAction') }}</el-button>
          <el-button :icon="Plus" @click="emit('add')">{{ t('portal.shotAdd') }}</el-button>
        </div>
      </el-empty>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowUp, ArrowDown, Delete, DocumentCopy, MagicStick, Plus } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import type { CompiledShot, ShotRow } from '@/utils/shotTable'
import { SHOT_STATUS_I18N, SHOT_STATUS_TONE, normalizeShotStatus } from '@/utils/shotStatus'

defineProps<{ shots: ShotRow[]; compiled: CompiledShot[]; selectedId: string }>()

// 状态只读展示：本地草稿缺省 draft，旧值由 normalizeShotStatus 归一
const statusKey = (row: ShotRow): string => SHOT_STATUS_I18N[normalizeShotStatus(row.status)]

const statusTone = (row: ShotRow) => SHOT_STATUS_TONE[normalizeShotStatus(row.status)]

const emit = defineEmits<{
  (e: 'add'): void
  (e: 'generate'): void
  (e: 'remove', index: number): void
  (e: 'move', payload: { index: number; direction: -1 | 1 }): void
  (e: 'duplicate', index: number): void
  (e: 'select', id: string): void
}>()

const { t } = useI18n()
</script>

<style scoped>
.shot-grid {
  padding: 18px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.grid-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.grid-head h2 {
  margin: 0 0 4px;
  font-size: 16px;
}

.grid-head p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.grid-row {
  padding: 12px 14px;
  margin-bottom: 10px;
  background: var(--card-bg);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.grid-row:last-child {
  margin-bottom: 0;
}

.grid-row.active {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px var(--brand-soft);
}

.row-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--line);
}

.row-badge {
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: var(--brand);
  border-radius: var(--radius-pill);
}

.row-time {
  font-size: 12px;
  color: var(--ink-3);
  font-family: var(--font-mono, monospace);
}

.row-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-status {
  flex: none;
}

.row-actions {
  margin-left: auto;
  display: flex;
  gap: 2px;
}

.row-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 14px;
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

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
}

@media (max-width: 720px) {
  .row-grid {
    grid-template-columns: 1fr;
  }
}
</style>
