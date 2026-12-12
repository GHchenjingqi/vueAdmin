<template>
  <section class="lock-panel">
    <div class="lock-head">
      <div>
        <h2>{{ t('portal.shotLockTitle') }}</h2>
        <p>{{ t('portal.shotLockTip') }}</p>
      </div>
      <span class="lock-badge">{{ t('portal.shotLockOnce') }}</span>
    </div>

    <div class="lock-fields">
      <div class="field full">
        <label>{{ t('portal.shotAnchor') }}</label>
        <el-input v-model="model.characterAnchor" type="textarea" :rows="2" :placeholder="t('portal.shotAnchorPlaceholder')" />
      </div>
      <div class="field">
        <label>{{ t('portal.shotCostume') }}</label>
        <el-cascader v-model="model.costumePath" :options="costumeOptions" filterable clearable :placeholder="t('portal.shotSelectPlaceholder')" />
      </div>
      <div class="field">
        <label>{{ t('portal.shotStyle') }}</label>
        <el-cascader v-model="model.stylePath" :options="styleOptions" filterable clearable :placeholder="t('portal.shotSelectPlaceholder')" />
      </div>
      <div class="field">
        <label>{{ t('portal.shotScene') }}</label>
        <el-cascader
          v-model="model.sceneNos"
          :options="sceneOptions"
          :props="{ multiple: true }"
          collapse-tags
          filterable
          clearable
          :placeholder="t('portal.shotSelectPlaceholder')"
        />
      </div>
      <div class="field">
        <label>{{ t('portal.shotComposition') }}</label>
        <el-cascader
          v-model="model.compositionNos"
          :options="compositionOptions"
          :props="{ multiple: true }"
          collapse-tags
          filterable
          clearable
          :placeholder="t('portal.shotSelectPlaceholder')"
        />
      </div>

      <template v-if="moreOpen">
        <div class="field">
          <label>{{ t('portal.shotCharacters') }}</label>
          <el-cascader
            v-model="model.characterNos"
            :options="characterOptions"
            :props="{ multiple: true }"
            collapse-tags
            filterable
            clearable
            :placeholder="t('portal.shotSelectPlaceholder')"
          />
        </div>
        <div class="field">
          <label>{{ t('portal.shotLight') }}</label>
          <el-cascader
            v-model="model.lightNos"
            :options="lightOptions"
            :props="{ multiple: true }"
            collapse-tags
            filterable
            clearable
            :placeholder="t('portal.shotSelectPlaceholder')"
          />
        </div>
        <div class="field full">
          <label>{{ t('portal.shotCamera') }}</label>
          <el-cascader
            v-model="model.cameraNos"
            :options="cameraOptions"
            :props="{ multiple: true }"
            collapse-tags
            filterable
            clearable
            :placeholder="t('portal.shotSelectPlaceholder')"
          />
        </div>
        <div class="field full">
          <label>{{ t('portal.shotSpecial') }}</label>
          <el-input v-model="model.special" clearable :placeholder="t('portal.shotSpecialPlaceholder')" />
        </div>
        <div class="field full">
          <label>{{ t('portal.shotRefs') }}</label>
          <el-input v-model="model.referenceImages" type="textarea" :rows="2" :placeholder="t('portal.shotRefsPlaceholder')" />
        </div>
      </template>
    </div>

    <button type="button" class="more-toggle" @click="moreOpen = !moreOpen">
      {{ moreOpen ? t('portal.shotLess') : t('portal.shotMore') }}
    </button>

    <div class="locked-ids">
      <span class="locked-label">{{ t('portal.shotLockedIds') }}</span>
      <template v-if="summary.length">
        <span v-for="line in summary" :key="line" class="locked-chip">{{ line }}</span>
      </template>
      <span v-else class="locked-empty">{{ t('portal.shotLockedEmpty') }}</span>
    </div>

    <div v-if="bindings" class="asset-binding">
      <div class="asset-binding-head">
        <label>{{ t('portal.assetNav') }}</label>
        <el-select v-model="bindRole" style="width: 130px">
          <el-option v-for="opt in roleOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </div>
      <AssetPicker :fixed-type="fixedAssetType" :model-value="pickerItems" @update:model-value="onBindingsChange" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n'
import { libraryCascaderOptions, styleCascaderOptions } from '@/utils/promptComposer'
import { buildCostumeOptions } from '@/utils/costumeOptionNodes'
import { lexiconReady, lexicons, loadLexicons } from '@/data/lexiconAccess'
import type { ShotLock } from '@/utils/shotTable'
import type { ProjectAssetBinding } from '@/utils/projectStore'
import AssetPicker, { type AssetPickItem } from '@/views/portal/components/asset/AssetPicker.vue'
import type { AssetType } from '@/api/asset'

const props = defineProps<{
  lock: ShotLock
  summary: string[]
  bindings?: ProjectAssetBinding[]
}>()
const emit = defineEmits<{ (e: 'update:bindings', value: ProjectAssetBinding[]): void }>()

// 编辑器直接写父级传入的响应式对象（单一数据源），computed 仅作只读引用，不整体替换
const model = computed(() => props.lock)

const { t } = useI18n()
const moreOpen = ref(false)

const roleOptions = [
  { value: 'character', label: '角色' },
  { value: 'costume', label: '服饰' },
  { value: 'scene', label: '场景' },
  { value: 'style', label: '风格' },
  { value: 'prop', label: '道具' },
  { value: 'reference', label: '参考' },
] as const
const bindRole = ref<(typeof roleOptions)[number]['value']>('character')

/** 资产域没有 style 类型；style/reference 角色不固定资产类型，放开筛选 */
const fixedAssetType = computed<AssetType | undefined>(() => {
  const role = bindRole.value
  if (role === 'character' || role === 'costume' || role === 'scene' || role === 'prop') return role
  return undefined
})

const roleToAssetType = (role: ProjectAssetBinding['role']): AssetPickItem['type'] => {
  if (role === 'character' || role === 'costume' || role === 'scene' || role === 'prop') return role
  return 'character'
}

const pickerItems = computed<AssetPickItem[]>(() =>
  (props.bindings ?? [])
    .filter((b) => b.role === bindRole.value)
    .map((b) => ({
      assetId: b.assetId,
      version: b.assetVersion,
      name: b.name ?? `#${b.assetId}`,
      type: roleToAssetType(b.role),
      coverImage: b.coverImage,
    })),
)

/** AssetPicker 选择回写：替换当前 role 的绑定，保留其他 role */
const onBindingsChange = (items: AssetPickItem[]): void => {
  const others = (props.bindings ?? []).filter((b) => b.role !== bindRole.value)
  const currentRoleItems: ProjectAssetBinding[] = items.map((item, index) => ({
    assetId: item.assetId,
    assetVersion: item.version,
    role: bindRole.value,
    weight: 1,
    sort: index,
    locked: 1,
    name: item.name,
    coverImage: item.coverImage,
  }))
  emit('update:bindings', [...others, ...currentRoleItems])
}

/** 级联选项来自懒加载的词条数据：数据到位后 lexiconReady 触发重建，未到位时为空列表 */
const costumeOptions = computed(() => {
  void lexiconReady.value
  const prompts = lexicons()?.costumes.costumeData.prompts
  return prompts ? buildCostumeOptions(prompts) : []
})
const styleOptions = computed(() => {
  void lexiconReady.value
  return styleCascaderOptions()
})
const characterOptions = computed(() => {
  void lexiconReady.value
  return libraryCascaderOptions('characters')
})
const sceneOptions = computed(() => {
  void lexiconReady.value
  return libraryCascaderOptions('scene')
})
const compositionOptions = computed(() => {
  void lexiconReady.value
  return libraryCascaderOptions('composition')
})
const lightOptions = computed(() => {
  void lexiconReady.value
  return libraryCascaderOptions('lightcolor')
})
const cameraOptions = computed(() => {
  void lexiconReady.value
  return libraryCascaderOptions('camera')
})

onMounted(() => {
  void loadLexicons()
})
</script>

<style scoped>
.lock-panel {
  padding: 18px;
  background: var(--brand-soft);
  border: 1px solid var(--brand);
  border-radius: var(--radius);
}

.lock-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.lock-head h2 {
  margin: 0 0 4px;
  font-size: 16px;
}

.lock-head p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.lock-badge {
  flex-shrink: 0;
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: var(--brand);
  border-radius: var(--radius-pill);
}

.lock-fields {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.field label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.field .el-cascader {
  width: 100%;
}

.more-toggle {
  margin: 14px 0 0;
  padding: 0;
  background: none;
  border: none;
  color: var(--brand);
  font-size: 12px;
  cursor: pointer;
}

.locked-ids {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--line-strong);
}

.locked-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.locked-chip {
  padding: 2px 8px;
  font-size: 11px;
  color: var(--ink-2);
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono, monospace);
}

.locked-empty {
  font-size: 12px;
  color: var(--ink-3);
}

.asset-binding {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--line-strong);
}
.asset-binding-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.asset-binding-head label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}
</style>
