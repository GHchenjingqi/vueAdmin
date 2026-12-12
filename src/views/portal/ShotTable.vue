<!-- 已弃用：镜头表能力已迁入 ProjectWorkbench.vue，本页仅保留作历史兼容，勿再新增功能 -->
<template>
  <div class="shot-page">
    <section class="shot-hero">
      <div class="shot-hero-copy">
        <div class="shot-kicker">{{ t('portal.shotKicker') }}</div>
        <h1>{{ t('portal.shotTitle') }}</h1>
        <p class="shot-lead">{{ t('portal.shotSubtitle') }}</p>
        <p class="shot-desc">{{ t('portal.shotDesc') }}</p>
        <div class="shot-local">
          <span class="shot-local-badge">{{ t('portal.shotLocalOnly') }}</span>
          <span>{{ t('portal.shotLocalTip') }}</span>
        </div>
      </div>
      <div class="shot-stats">
        <div class="shot-stat">
          <strong>{{ shots.length }}</strong>
          <span>{{ t('portal.shotTotal') }}</span>
        </div>
        <div class="shot-stat">
          <strong>{{ totalSeconds }}</strong>
          <span>{{ t('portal.shotDuration') }}</span>
        </div>
        <div class="shot-stat">
          <strong>{{ lockedSummary.length }}</strong>
          <span>{{ t('portal.shotLockedCount') }}</span>
        </div>
      </div>
    </section>

    <div class="shot-workspace">
      <div class="shot-main">
        <section ref="genRef" class="shot-card shot-gen">
          <div class="shot-card-head">
            <div>
              <h2>{{ t('portal.shotGenTitle') }}</h2>
              <p>{{ t('portal.shotGenTip') }}</p>
            </div>
            <span class="lock-badge">{{ t('portal.shotGenBadge') }}</span>
          </div>

          <div class="shot-fields gen-grid">
            <div class="field full">
              <label>{{ t('portal.shotGenStory') }}</label>
              <el-input v-model="genStory" type="textarea" :rows="2" clearable :placeholder="t('portal.shotGenStoryPlaceholder')" />
            </div>
            <div class="field">
              <label>{{ t('portal.shotGenPreset') }}</label>
              <el-select v-model="genPresetId" clearable filterable :placeholder="genPlaceholder" style="width: 100%">
                <el-option v-for="preset in presets" :key="preset.id" :label="preset.name" :value="preset.id">
                  <span>{{ preset.name }}</span>
                  <span class="gen-option-tip">{{ preset.summary }}</span>
                </el-option>
              </el-select>
            </div>
            <div class="field">
              <label>{{ t('portal.shotGenSubject') }}</label>
              <el-input v-model="genSubject" clearable :placeholder="t('portal.shotGenSubjectPlaceholder')" />
            </div>
          </div>

          <div v-if="genStory.trim()" class="gen-recommend">
            {{ t('portal.shotGenRecommend') }} ·
            <strong>{{ recommendedPreset.name }}</strong>
            · {{ recommendedPreset.summary }}
          </div>
          <div class="gen-actions">
            <el-button type="primary" :icon="MagicStick" :disabled="!genStory.trim()" @click="generate">{{ t('portal.shotGenSubmit') }}</el-button>
            <el-button @click="fillDemo">{{ t('portal.shotGenDemo') }}</el-button>
            <span class="gen-hint">{{ t('portal.shotGenHint') }}</span>
          </div>
          <div v-if="genMatched.length" class="gen-matched">
            <span v-for="line in genMatched" :key="line" class="locked-chip">{{ line }}</span>
          </div>
        </section>

        <section class="shot-card shot-lock">
          <div class="shot-card-head">
            <div>
              <h2>{{ t('portal.shotLockTitle') }}</h2>
              <p>{{ t('portal.shotLockTip') }}</p>
            </div>
            <span class="lock-badge">{{ t('portal.shotLockOnce') }}</span>
          </div>

          <div class="shot-fields">
            <div class="field full">
              <label>{{ t('portal.shotProject') }}</label>
              <el-input v-model="lock.project" clearable :placeholder="t('portal.shotProjectPlaceholder')" />
            </div>
            <div class="field full">
              <label>{{ t('portal.shotAnchor') }}</label>
              <el-input v-model="lock.characterAnchor" type="textarea" :rows="2" :placeholder="t('portal.shotAnchorPlaceholder')" />
            </div>
            <div class="field">
              <label>{{ t('portal.shotCostume') }}</label>
              <el-cascader v-model="lock.costumePath" :options="costumeOptions" filterable clearable :placeholder="t('portal.shotSelectPlaceholder')" />
            </div>
            <div class="field">
              <label>{{ t('portal.shotStyle') }}</label>
              <el-cascader v-model="lock.stylePath" :options="styleOptions" filterable clearable :placeholder="t('portal.shotSelectPlaceholder')" />
            </div>
            <div class="field">
              <label>{{ t('portal.shotScene') }}</label>
              <el-cascader
                v-model="lock.sceneNos"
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
                v-model="lock.compositionNos"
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
                  v-model="lock.characterNos"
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
                  v-model="lock.lightNos"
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
                  v-model="lock.cameraNos"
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
                <el-input v-model="lock.special" clearable :placeholder="t('portal.shotSpecialPlaceholder')" />
              </div>
              <div class="field full">
                <label>{{ t('portal.shotRefs') }}</label>
                <el-input v-model="lock.referenceImages" type="textarea" :rows="2" :placeholder="t('portal.shotRefsPlaceholder')" />
              </div>
            </template>
          </div>

          <button type="button" class="more-toggle" @click="moreOpen = !moreOpen">
            {{ moreOpen ? t('portal.shotLess') : t('portal.shotMore') }}
          </button>

          <div class="locked-ids">
            <span class="locked-label">{{ t('portal.shotLockedIds') }}</span>
            <template v-if="lockedSummary.length">
              <span v-for="line in lockedSummary" :key="line" class="locked-chip">{{ line }}</span>
            </template>
            <span v-else class="locked-empty">{{ t('portal.shotLockedEmpty') }}</span>
          </div>
        </section>

        <section class="shot-card">
          <div class="shot-card-head">
            <div>
              <h2>{{ t('portal.shotShotsTitle') }}</h2>
              <p>{{ t('portal.shotShotsTip') }}</p>
            </div>
            <el-button type="primary" :icon="Plus" @click="addShot">{{ t('portal.shotAdd') }}</el-button>
          </div>

          <div v-for="(row, index) in shots" :key="row.id" class="shot-row">
            <div class="shot-row-head">
              <span class="shot-badge">{{ row.id }}</span>
              <span class="shot-time">{{ compiled[index]?.start }} → {{ compiled[index]?.end }}</span>
              <div class="shot-row-actions">
                <el-button link :disabled="index === 0" :icon="ArrowUp" :title="t('portal.shotMoveUp')" @click="move(index, -1)" />
                <el-button link :disabled="index === shots.length - 1" :icon="ArrowDown" :title="t('portal.shotMoveDown')" @click="move(index, 1)" />
                <el-button link :icon="DocumentCopy" :title="t('portal.shotDuplicate')" @click="duplicate(index)" />
                <el-button link type="danger" :icon="Delete" :title="t('portal.shotRemove')" @click="remove(index)" />
              </div>
            </div>
            <div class="shot-row-grid">
              <div class="field">
                <label>{{ t('portal.shotName') }}</label>
                <el-input v-model="row.name" clearable :placeholder="t('portal.shotNamePlaceholder')" />
              </div>
              <div class="field">
                <label>{{ t('portal.shotSeconds') }}</label>
                <el-input-number v-model="row.seconds" :min="1" :max="30" controls-position="right" />
              </div>
              <div class="field full">
                <label>{{ t('portal.shotAction') }}</label>
                <el-input v-model="row.actionPrompt" type="textarea" :rows="2" :placeholder="t('portal.shotActionPlaceholder')" />
              </div>
              <div class="field">
                <label>{{ t('portal.shotCameraField') }}</label>
                <el-input v-model="row.camera" clearable :placeholder="t('portal.shotCameraPlaceholder')" />
              </div>
              <div class="field">
                <label>{{ t('portal.shotTransition') }}</label>
                <el-input v-model="row.transition" clearable :placeholder="t('portal.shotTransitionPlaceholder')" />
              </div>
            </div>
          </div>

          <el-empty v-if="!shots.length" :description="t('portal.shotEmpty')">
            <div class="shot-empty-actions">
              <el-button type="primary" :icon="MagicStick" @click="scrollToGenerator">{{ t('portal.shotGenEmptyAction') }}</el-button>
              <el-button :icon="Plus" @click="addShot">{{ t('portal.shotAdd') }}</el-button>
              <el-button @click="resetSample">{{ t('portal.shotReset') }}</el-button>
            </div>
          </el-empty>
        </section>
      </div>

      <aside class="shot-side">
        <section class="shot-card shot-base">
          <h2>{{ t('portal.shotBaseTitle') }}</h2>
          <p class="shot-card-lead">{{ t('portal.shotBaseTip') }}</p>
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
          <div v-if="base.notes.length" class="base-notes">
            <div v-for="note in base.notes" :key="note">· {{ note }}</div>
          </div>
        </section>

        <section class="shot-card shot-preview">
          <h2>{{ t('portal.shotPreviewTitle') }}</h2>
          <p class="shot-card-lead">{{ t('portal.shotPreviewTip') }}</p>
          <div class="preview-tabs">
            <button type="button" :class="{ active: previewMode === 'all' }" @click="previewMode = 'all'">
              {{ t('portal.shotAll') }}
            </button>
            <button v-for="shot in compiled" :key="shot.id" type="button" :class="{ active: previewMode === shot.id }" @click="previewMode = shot.id">
              {{ shot.id }}
            </button>
          </div>
          <pre class="preview-text">{{ previewText }}</pre>
          <div class="shot-actions">
            <el-button type="primary" :disabled="!shots.length" @click="copyPreview">{{ t('portal.shotCopy') }}</el-button>
            <el-button :disabled="!shots.length" @click="exportJson">{{ t('portal.shotExportJson') }}</el-button>
            <el-button :disabled="!shots.length" @click="exportCsv">{{ t('portal.shotExportCsv') }}</el-button>
          </div>
          <div class="shot-actions">
            <el-button @click="saveDraft">{{ t('portal.shotSave') }}</el-button>
            <el-button @click="loadDraft">{{ t('portal.shotLoad') }}</el-button>
            <el-button @click="resetSample">{{ t('portal.shotReset') }}</el-button>
          </div>
        </section>

        <section class="shot-card shot-notes">
          <h2>{{ t('portal.shotNotesTitle') }}</h2>
          <ol>
            <li>{{ t('portal.shotNotes1') }}</li>
            <li>{{ t('portal.shotNotes2') }}</li>
            <li>{{ t('portal.shotNotes3') }}</li>
            <li>{{ t('portal.shotNotes4') }}</li>
          </ol>
        </section>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowUp, ArrowDown, Delete, DocumentCopy, MagicStick, Plus } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import { shotPresets, recommendPreset } from '@/data/shotPresets'
import { generateShotTable } from '@/utils/shotGenerator'
import { copyText } from '@/utils/clipboard'
import { downloadBlob } from '@/utils/download'
import { libraryCascaderOptions, styleCascaderOptions } from '@/utils/promptComposer'
import { buildCostumeOptions } from '@/utils/costumeOptionNodes'
import { lexiconReady, lexicons, loadLexicons } from '@/data/lexiconAccess'
import {
  buildBase,
  buildExport,
  compileShots,
  emptyLock,
  emptyShot,
  lockSummary,
  normalizeShotDraft,
  sampleLock,
  sampleShots,
  shotId,
  shotsToCsv,
  type ShotLock,
  type ShotRow,
} from '@/utils/shotTable'

const { t } = useI18n()
const DRAFT_KEY = 'portal-shot-table-draft-v1'

/** 旧版本把示例直接写进草稿；这类从未编辑过的演示草稿不再自动恢复 */
const isPristineSample = (draft: { lock: ShotLock; shots: ShotRow[] }): boolean => {
  const samples = sampleShots()
  return (
    draft.lock.project === sampleLock().project &&
    draft.shots.length === samples.length &&
    draft.shots.every((row, index) => row.name === samples[index].name && row.actionPrompt === samples[index].actionPrompt)
  )
}

/** 只在组件创建时同步读一次；坏草稿与纯示例草稿一律回退到空白 */
const readInitialDraft = (): { lock: ShotLock; shots: ShotRow[] } | null => {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DRAFT_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const draft = normalizeShotDraft(parsed)
    // auto 标记表示由新版自动保存写入；旧版草稿若只是未编辑过的示例则丢弃
    if (!draft || (parsed?.auto !== true && isPristineSample(draft))) {
      try {
        localStorage.removeItem(DRAFT_KEY)
      } catch {
        // 存储不可用时忽略，页面仍以空白开始
      }
      return null
    }
    return draft
  } catch {
    return null
  }
}

const initialDraft = readInitialDraft()
const lock = reactive<ShotLock>(initialDraft?.lock ?? emptyLock())
const shots = ref<ShotRow[]>(initialDraft?.shots ?? [])
const moreOpen = ref(false)
const previewMode = ref('all')

/** 一句话生成器的输入不写入草稿：刷新后不默认替用户填任何提示词 */
const genRef = ref<HTMLElement | null>(null)
const genStory = ref('')
const genPresetId = ref('')
const genSubject = ref('')
const genMatched = ref<string[]>([])
const presets = shotPresets
const recommendedPreset = computed(() => recommendPreset(genStory.value))
const genPlaceholder = computed(() => `${t('portal.shotGenPresetPlaceholder')} ${recommendedPreset.value.name}`)

const scrollToGenerator = (): void => genRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })

const fillDemo = (): void => {
  genStory.value = t('portal.shotGenDemoText')
  genPresetId.value = ''
  genSubject.value = ''
  scrollToGenerator()
}

const generate = async (): Promise<void> => {
  if (!genStory.value.trim()) return
  if (shots.value.length) {
    try {
      await ElMessageBox.confirm(t('portal.shotGenOverwrite'), t('portal.shotGenOverwriteTitle'), {
        confirmButtonText: t('portal.shotGenConfirm'),
        cancelButtonText: t('portal.shotGenCancel'),
        type: 'warning',
      })
    } catch {
      return
    }
  }
  const result = generateShotTable({ story: genStory.value, presetId: genPresetId.value, subject: genSubject.value }, lock)
  Object.assign(lock, result.lock)
  shots.value = result.shots
  genMatched.value = result.matched
  previewMode.value = 'all'
  ElMessage.success(`${result.shots.length} ${t('portal.shotGenDone')}`)
}

const costumeOptions = computed(() => {
  void lexiconReady.value
  return buildCostumeOptions(lexicons()?.costumes.costumeData.prompts ?? [])
})
/** 素材库与风格选项依赖懒加载词条：就绪后重建（该页已下线，仅保留可运行） */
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

const base = computed(() => buildBase(lock))
const compiled = computed(() => {
  void lexiconReady.value
  return compileShots(lock, shots.value)
})
const lockedSummary = computed(() => {
  void lexiconReady.value
  return lockSummary(lock)
})
const totalSeconds = computed(() => compiled.value.reduce((sum, shot) => sum + shot.seconds, 0))
const allText = computed(() => compiled.value.map((shot) => shot.text).join('\n\n' + '—'.repeat(24) + '\n\n'))
const previewText = computed(() => {
  if (previewMode.value === 'all') return allText.value
  return compiled.value.find((shot) => shot.id === previewMode.value)?.text || ''
})

const renumber = (): void => {
  // 记住当前预览的是「哪一行」，避免重排镜号后 tab 静默切到别的镜头
  const previewRow = previewMode.value === 'all' ? undefined : shots.value.find((row) => row.id === previewMode.value)
  shots.value.forEach((row, index) => {
    row.id = shotId(index)
  })
  if (previewMode.value !== 'all') {
    previewMode.value = previewRow && shots.value.includes(previewRow) ? previewRow.id : 'all'
  }
}

const addShot = (): void => {
  shots.value.push(emptyShot(shots.value.length))
  renumber()
}

const remove = (index: number): void => {
  shots.value.splice(index, 1)
  renumber()
}

const move = (index: number, direction: -1 | 1): void => {
  const target = index + direction
  if (target < 0 || target >= shots.value.length) return
  const next = [...shots.value]
  ;[next[index], next[target]] = [next[target], next[index]]
  shots.value = next
  renumber()
}

const duplicate = (index: number): void => {
  shots.value.splice(index + 1, 0, { ...shots.value[index] })
  renumber()
}

const filename = (): string => (lock.project.trim() || 'shot-list').replace(/[\\/:*?"<>|\s]+/g, '-')

const copyPreview = async (): Promise<void> => {
  if (!previewText.value.trim()) {
    ElMessage.warning(t('portal.shotEmpty'))
    return
  }
  try {
    await copyText(previewText.value)
    ElMessage.success(t('portal.shotCopied'))
  } catch {
    ElMessage.error(t('portal.shotCopyFailed'))
  }
}

const exportJson = (): void => {
  const data = buildExport(lock, shots.value)
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }), `${filename()}-shots.json`)
  ElMessage.success(t('portal.shotExported'))
}

const exportCsv = (): void => {
  const data = buildExport(lock, shots.value)
  downloadBlob(new Blob([shotsToCsv(data)], { type: 'text/csv;charset=utf-8' }), `${filename()}-shots.csv`)
  ElMessage.success(t('portal.shotExported'))
}

const saveDraft = (): void => {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ auto: true, lock, shots: shots.value }))
    ElMessage.success(t('portal.shotSaved'))
  } catch {
    ElMessage.error(t('portal.shotSaveFailed'))
  }
}

const loadDraft = (): void => {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DRAFT_KEY)
  } catch {
    ElMessage.error(t('portal.shotSaveFailed'))
    return
  }
  if (!raw) {
    ElMessage.warning(t('portal.shotNoDraft'))
    return
  }
  try {
    const draft = normalizeShotDraft(JSON.parse(raw))
    if (!draft) throw new Error('invalid draft')
    Object.assign(lock, draft.lock)
    shots.value = draft.shots
    renumber()
    ElMessage.success(t('portal.shotLoaded'))
  } catch {
    ElMessage.warning(t('portal.shotNoDraft'))
  }
}

const resetSample = (): void => {
  Object.assign(lock, sampleLock())
  shots.value = sampleShots()
  previewMode.value = 'all'
  ElMessage.success(t('portal.shotLoaded'))
}

/** 编辑内容自动写入本地草稿，防抖避免每个按键都触发写入 */
let saveTimer: ReturnType<typeof setTimeout> | undefined
const persistDraft = (): void => {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ auto: true, lock, shots: shots.value }))
  } catch {
    // 自动保存失败不弹窗打扰；手动保存按钮会给出明确提示
  }
}

watch(
  [lock, shots],
  () => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(persistDraft, 400)
  },
  { deep: true },
)

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer)
  persistDraft()
})
</script>

<style scoped>
.shot-page {
  width: 100%;
}

.shot-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  padding: 24px 28px;
  margin-bottom: 16px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.shot-kicker {
  font-size: 11px;
  letter-spacing: 0.14em;
  color: var(--brand);
  font-weight: 600;
}

.shot-hero h1 {
  margin: 8px 0 6px;
  font-size: 26px;
}

.shot-lead {
  margin: 0 0 6px;
  font-size: 14px;
  color: var(--ink-2);
}

.shot-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--ink-3);
  max-width: 760px;
}

.shot-local {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  font-size: 12px;
  color: var(--ink-3);
}

.shot-local-badge {
  padding: 2px 8px;
  border: 1px solid var(--brand);
  border-radius: var(--radius-pill);
  color: var(--brand);
  font-weight: 600;
}

.shot-stats {
  display: flex;
  gap: 12px;
  flex-shrink: 0;
}

.shot-stat {
  min-width: 88px;
  padding: 12px 14px;
  text-align: center;
  background: var(--brand-soft);
  border-radius: var(--radius);
}

.shot-stat strong {
  display: block;
  font-size: 24px;
  color: var(--brand);
  line-height: 1.2;
}

.shot-stat span {
  font-size: 12px;
  color: var(--ink-2);
}

.shot-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.shot-main,
.shot-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.shot-side {
  position: sticky;
  top: 16px;
}

.shot-card {
  padding: 18px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.shot-card h2 {
  margin: 0 0 4px;
  font-size: 16px;
}

.shot-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.shot-card-head p,
.shot-card-lead {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.shot-gen {
  border-color: var(--brand);
}

.gen-option-tip {
  margin-left: 10px;
  font-size: 11px;
  color: var(--ink-3);
}

.gen-recommend {
  margin-top: 12px;
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-2);
  background: var(--brand-soft);
  border-radius: var(--radius-sm);
}

.gen-recommend strong {
  color: var(--brand);
}

.gen-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.gen-hint {
  font-size: 12px;
  color: var(--ink-3);
}

.gen-matched {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--line-strong);
}

.shot-lock {
  background: var(--brand-soft);
  border-color: var(--brand);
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

.shot-fields,
.shot-row-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 16px;
}

.field.full {
  grid-column: 1 / -1;
}

.field label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.field .el-cascader,
.field .el-input-number {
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

.shot-row {
  padding: 14px;
  margin-bottom: 12px;
  background: var(--card-bg);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
}

.shot-row:last-child {
  margin-bottom: 0;
}

.shot-row-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.shot-badge {
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: var(--brand);
  border-radius: var(--radius-pill);
}

.shot-time {
  font-size: 12px;
  color: var(--ink-3);
  font-family: var(--font-mono, monospace);
}

.shot-row-actions {
  margin-left: auto;
  display: flex;
  gap: 2px;
}

.base-block {
  margin-top: 12px;
}

.base-block label {
  display: block;
  margin-bottom: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.base-text {
  padding: 9px 10px;
  max-height: 108px;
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

.base-notes {
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.preview-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 12px 0;
}

.preview-tabs button {
  padding: 4px 10px;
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
  margin: 0 0 12px;
  padding: 12px;
  max-height: 420px;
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

.shot-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.shot-notes ol {
  margin: 10px 0 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.9;
  color: var(--ink-2);
}

@media (max-width: 1100px) {
  .shot-workspace {
    grid-template-columns: 1fr;
  }
  .shot-side {
    position: static;
  }
}

@media (max-width: 720px) {
  .shot-hero {
    flex-direction: column;
  }
  .shot-fields,
  .shot-row-grid {
    grid-template-columns: 1fr;
  }
}

.shot-empty-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
}
</style>
