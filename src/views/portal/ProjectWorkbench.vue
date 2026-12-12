<template>
  <div v-if="project" class="wb-page">
    <ProjectHeader :project="project" :stats="stats" :mode="mode" :saving="saving" @back="backToList" @save="saveNow" @export="exportAs" />

    <div class="wb-grid">
      <aside class="wb-col wb-left">
        <LockPanel :lock="project.lock" :summary="lockedSummary" :bindings="project.assetBindings" @update:bindings="onBindingsChange" />
      </aside>

      <main class="wb-col wb-center">
        <section class="gen-card">
          <div class="gen-head">
            <div>
              <h2>{{ t('portal.shotGenTitle') }}</h2>
              <p>{{ t('portal.shotGenTip') }}</p>
            </div>
            <span class="gen-badge">{{ t('portal.shotGenBadge') }}</span>
          </div>
          <div class="gen-fields">
            <el-input v-model="genStory" type="textarea" :rows="2" clearable :placeholder="t('portal.shotGenStoryPlaceholder')" />
            <div class="gen-row">
              <el-select v-model="genPresetId" clearable filterable :placeholder="genPlaceholder" style="width: 100%">
                <el-option v-for="preset in presets" :key="preset.id" :label="preset.name" :value="preset.id">
                  <span>{{ preset.name }}</span>
                  <span class="gen-option-tip">{{ preset.summary }}</span>
                </el-option>
              </el-select>
              <el-input v-model="genSubject" clearable :placeholder="t('portal.shotGenSubjectPlaceholder')" />
            </div>
          </div>
          <div v-if="genStory.trim()" class="gen-recommend">
            {{ t('portal.shotGenRecommend') }} ·
            <strong>{{ recommendedPreset.name }}</strong>
            · {{ recommendedPreset.summary }}
          </div>
          <div class="gen-actions">
            <el-button type="primary" :icon="MagicStick" :loading="genLoading" :disabled="!genStory.trim()" @click="generate">
              {{ t('portal.shotGenSubmit') }}
            </el-button>
            <el-button @click="fillDemo">{{ t('portal.shotGenDemo') }}</el-button>
            <span class="gen-hint">{{ t('portal.shotGenHint') }}</span>
          </div>
          <div v-if="genMatched.length" class="gen-matched">
            <span v-for="line in genMatched" :key="line" class="chip">{{ line }}</span>
          </div>
        </section>

        <ShotGrid
          :shots="project.shots"
          :compiled="compiled"
          :selected-id="selectedId"
          @add="addShot"
          @generate="scrollToGenerator"
          @remove="removeShot"
          @move="moveShot"
          @duplicate="duplicateShot"
          @select="selectShot"
        />

        <section class="timeline">
          <div class="tl-head">
            <h2>{{ t('portal.wbTimeline') }}</h2>
            <span class="tl-total" :class="{ over: overTarget }">
              {{ totalSeconds }}s / {{ project.targetDuration ? `${project.targetDuration}s` : t('portal.wbNoTarget') }}
            </span>
          </div>
          <div class="tl-track">
            <div
              v-for="shot in compiled"
              :key="shot.id"
              class="tl-seg"
              :class="{ active: shot.id === selectedId }"
              :style="{ flexGrow: shot.seconds, flexBasis: 0 }"
              @click="selectShot(shot.id)"
            >
              <span>{{ shot.id }}</span>
              <em>{{ shot.seconds }}s</em>
            </div>
            <div v-if="!compiled.length" class="tl-empty">{{ t('portal.wbEmptyShots') }}</div>
          </div>
          <div v-if="overTarget" class="tl-warn">{{ t('portal.wbOverTarget') }} {{ totalSeconds - Number(project.targetDuration) }}s</div>
        </section>
      </main>

      <aside class="wb-col wb-right">
        <ShotInspector :shot="selectedShot" :compiled="compiled" :base="base" />
      </aside>
    </div>
  </div>

  <el-empty v-else :description="t('portal.projectNotFound')">
    <el-button type="primary" @click="backToList">{{ t('portal.wbBack') }}</el-button>
  </el-empty>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { MagicStick } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import { AppError } from '@/utils/errors'
import { shotPresets, recommendPreset } from '@/data/shotPresets'
import { lexiconReady, loadLexicons } from '@/data/lexiconAccess'
import { downloadBlob } from '@/utils/download'
import { buildBase, buildExport, compileShots, emptyShot, lockSummary, shotId, shotsToCsv } from '@/utils/shotTable'
import { resolveBindings, type ResolvedAsset } from '@/utils/assetCompile'
import { type LocalProject, type ProjectAssetBinding } from '@/utils/projectStore'
import { detectProjectMode, getProject, saveProject, type ProjectMode } from '@/utils/projectRepository'
import ProjectHeader from './components/project/ProjectHeader.vue'
import LockPanel from './components/project/LockPanel.vue'
import ShotGrid from './components/project/ShotGrid.vue'
import ShotInspector from './components/project/ShotInspector.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const project = ref<LocalProject | null>(null)
const mode = ref<ProjectMode>('local')
const selectedId = ref('')
const saving = ref(false)
/** 版本冲突后暂停自动保存，等用户刷新，避免继续覆盖别人的修改 */
const savingBlocked = ref(false)

const genStory = ref('')
const genPresetId = ref('')
const genSubject = ref('')
const genMatched = ref<string[]>([])
/** 生成器改为按需加载：首次点击要拉分块，期间按钮进入 loading 避免重复触发 */
const genLoading = ref(false)
const presets = shotPresets
const recommendedPreset = computed(() => recommendPreset(genStory.value))
const genPlaceholder = computed(() => `${t('portal.shotGenPresetPlaceholder')} ${recommendedPreset.value.name}`)

const load = async (): Promise<void> => {
  mode.value = await detectProjectMode()
  const id = String(route.params.id || '')
  project.value = await getProject(mode.value, id)
  selectedId.value = project.value?.shots[0]?.id ?? ''
}

onMounted(() => {
  void load()
  // 词条数据按需异步加载，项目页首屏 JS 不再包含 costumes/styles/promptLibrary
  void loadLexicons()
})
watch(
  () => route.params.id,
  () => {
    void load()
  },
)

const stats = computed(() => ({
  shots: project.value?.shots.length ?? 0,
  seconds: (project.value?.shots ?? []).reduce((sum, row) => sum + Math.max(1, Number(row.seconds) || 4), 0),
}))

const base = computed(() => {
  void lexiconReady.value
  return buildBase(project.value?.lock ?? { ...emptyShotLock() })
})
/** 绑定资产解析结果：锚定词、负向词与参考图参与编译，绑定后提示词立刻变化 */
const assetRefs = ref<ResolvedAsset[]>([])
const compiled = computed(() => {
  void lexiconReady.value
  return project.value ? compileShots(project.value.lock, project.value.shots, assetRefs.value) : []
})
const lockedSummary = computed(() => {
  void lexiconReady.value
  return project.value ? lockSummary(project.value.lock, assetRefs.value) : []
})

const syncAssetRefs = async (): Promise<void> => {
  const bindings = project.value?.assetBindings ?? []
  if (!bindings.length) {
    assetRefs.value = []
    return
  }
  assetRefs.value = await resolveBindings(bindings)
}
watch(
  () => project.value?.assetBindings,
  () => void syncAssetRefs(),
  { deep: true, immediate: true },
)

/** 锁定区资产绑定变更：本地模式直接暂存，远程模式随自动保存同步到 /projects/:id/assets */
const onBindingsChange = (bindings: ProjectAssetBinding[]): void => {
  if (!project.value) return
  project.value.assetBindings = bindings
}
const totalSeconds = computed(() => stats.value.seconds)
const overTarget = computed(() => Boolean(project.value?.targetDuration) && totalSeconds.value > Number(project.value?.targetDuration))

const selectedShot = computed(() => project.value?.shots.find((row) => row.id === selectedId.value) ?? null)

function emptyShotLock() {
  return {
    project: '',
    characterAnchor: '',
    stylePath: [] as string[],
    costumePath: [] as string[],
    characterNos: [] as string[][],
    sceneNos: [] as string[][],
    compositionNos: [] as string[][],
    lightNos: [] as string[][],
    cameraNos: [] as string[][],
    special: '',
    referenceImages: '',
  }
}

const selectShot = (id: string): void => {
  selectedId.value = id
}

const renumber = (): void => {
  if (!project.value) return
  const previewRow = project.value.shots.find((row) => row.id === selectedId.value)
  project.value.shots.forEach((row, index) => {
    row.id = shotId(index)
  })
  selectedId.value = previewRow && project.value.shots.includes(previewRow) ? previewRow.id : (project.value.shots[0]?.id ?? '')
}

const addShot = (): void => {
  if (!project.value) return
  project.value.shots.push(emptyShot(project.value.shots.length))
  renumber()
  selectedId.value = project.value.shots[project.value.shots.length - 1]?.id ?? ''
}

const removeShot = (index: number): void => {
  if (!project.value) return
  project.value.shots.splice(index, 1)
  renumber()
}

const moveShot = (payload: { index: number; direction: -1 | 1 }): void => {
  if (!project.value) return
  const { index, direction } = payload
  const target = index + direction
  if (target < 0 || target >= project.value.shots.length) return
  const next = [...project.value.shots]
  ;[next[index], next[target]] = [next[target], next[index]]
  project.value.shots = next
  renumber()
}

const duplicateShot = (index: number): void => {
  if (!project.value) return
  // 复制的是内容，不是生成结果：新镜头一律回到草稿态，避免误显示「已完成」
  project.value.shots.splice(index + 1, 0, { ...project.value.shots[index], status: 'draft' })
  renumber()
}

const scrollToGenerator = (): void => {
  document.querySelector('.gen-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

const fillDemo = (): void => {
  genStory.value = t('portal.shotGenDemoText')
  genPresetId.value = ''
  genSubject.value = ''
  scrollToGenerator()
}

const generate = async (): Promise<void> => {
  if (!project.value || !genStory.value.trim()) return
  if (project.value.shots.length) {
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
  genLoading.value = true
  try {
    // 生成器与三份词条数据都不在项目页首屏：首次点击时才拉取（P0-1）
    await loadLexicons()
    const { generateShotTable } = await import('@/utils/shotGenerator')
    const result = generateShotTable({ story: genStory.value, presetId: genPresetId.value, subject: genSubject.value }, project.value.lock)
    Object.assign(project.value.lock, result.lock)
    project.value.shots = result.shots
    project.value.status = 'storyboard'
    genMatched.value = result.matched
    selectedId.value = result.shots[0]?.id ?? ''
    ElMessage.success(`${result.shots.length} ${t('portal.shotGenDone')}`)
  } catch {
    ElMessage.error(t('portal.shotGenLoadFailed'))
  } finally {
    genLoading.value = false
  }
}

const filename = (): string => (project.value?.title || 'project').replace(/[\\/:*?"<>|\s]+/g, '-')

const exportAs = (kind: 'json' | 'csv'): void => {
  if (!project.value) return
  const data = buildExport(project.value.lock, project.value.shots, assetRefs.value)
  if (kind === 'json') {
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }), `${filename()}-shots.json`)
  } else {
    downloadBlob(new Blob([shotsToCsv(data)], { type: 'text/csv;charset=utf-8' }), `${filename()}-shots.csv`)
  }
  ElMessage.success(t('portal.shotExported'))
}

const applySaved = (next: LocalProject): void => {
  if (!project.value || project.value.id !== next.id) return
  persisting = true
  project.value.remoteVersion = next.remoteVersion
  project.value.remoteShotIds = next.remoteShotIds
  project.value.remoteShotVersions = next.remoteShotVersions
  project.value.updatedAt = next.updatedAt
  nextTick(() => {
    persisting = false
  })
}

/** 409 表示别处已改过该项目：提示刷新并停止自动保存，避免后写覆盖（A-5） */
const isConflict = (err: unknown): boolean => err instanceof AppError && err.status === 409
const reportSaveError = (err: unknown): void => {
  if (isConflict(err)) {
    savingBlocked.value = true
    ElMessage.warning(t('portal.projectVersionConflict'))
    return
  }
  ElMessage.error(t('portal.projectRemoteFailed'))
}

const saveNow = async (): Promise<void> => {
  if (!project.value) return
  saving.value = true
  try {
    const next = await saveProject(mode.value, JSON.parse(JSON.stringify(project.value)) as LocalProject)
    applySaved(next)
    savingBlocked.value = false
    ElMessage.success(t('portal.shotSaved'))
  } catch (err: unknown) {
    reportSaveError(err)
  } finally {
    saving.value = false
  }
}

/** 编辑后自动保存：500ms 防抖，远程写入串行化，persisting 阻断回环 */
let timer: ReturnType<typeof setTimeout> | undefined
let persisting = false
let savingQueue: Promise<void> = Promise.resolve()
const persist = (): void => {
  if (!project.value || savingBlocked.value) return
  const snapshot = JSON.parse(JSON.stringify(project.value)) as LocalProject
  savingQueue = savingQueue
    .catch(() => undefined)
    .then(async () => {
      if (savingBlocked.value) return
      saving.value = true
      try {
        const next = await saveProject(mode.value, snapshot)
        applySaved(next)
      } catch (err: unknown) {
        reportSaveError(err)
      } finally {
        saving.value = false
      }
    })
}

watch(
  () => project.value,
  () => {
    if (persisting || !project.value || savingBlocked.value) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(persist, 500)
  },
  { deep: true },
)

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
  if (project.value) persist()
})

const backToList = (): void => {
  router.push('/portal/projects')
}
</script>

<style scoped>
.wb-page {
  width: 100%;
}

.wb-grid {
  display: grid;
  grid-template-columns: minmax(240px, 0.85fr) minmax(0, 1.6fr) minmax(260px, 0.95fr);
  gap: 16px;
  align-items: start;
}

.wb-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.wb-right {
  position: sticky;
  top: 16px;
}

.gen-card {
  padding: 18px;
  background: var(--card-bg);
  border: 1px solid var(--brand);
  border-radius: var(--radius);
}

.gen-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.gen-head h2 {
  margin: 0 0 4px;
  font-size: 16px;
}

.gen-head p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}

.gen-badge {
  flex-shrink: 0;
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: var(--brand);
  border-radius: var(--radius-pill);
}

.gen-fields {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gen-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.gen-option-tip {
  margin-left: 10px;
  font-size: 11px;
  color: var(--ink-3);
}

.gen-recommend {
  margin-top: 10px;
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

.chip {
  padding: 2px 8px;
  font-size: 11px;
  color: var(--ink-2);
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono, monospace);
}

.timeline {
  padding: 16px 18px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.tl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.tl-head h2 {
  margin: 0;
  font-size: 15px;
}

.tl-total {
  font-size: 12px;
  color: var(--ink-3);
  font-family: var(--font-mono, monospace);
}

.tl-total.over {
  color: #b54730;
  font-weight: 600;
}

.tl-track {
  display: flex;
  gap: 4px;
  min-height: 44px;
}

.tl-seg {
  flex-basis: 0;
  min-width: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px 4px;
  background: var(--brand-soft);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.tl-seg.active {
  border-color: var(--brand);
  background: var(--card-bg);
}

.tl-seg span {
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
}

.tl-seg em {
  font-size: 11px;
  font-style: normal;
  color: var(--ink-3);
}

.tl-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--ink-3);
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-sm);
}

.tl-warn {
  margin-top: 8px;
  font-size: 12px;
  color: #b54730;
}

@media (max-width: 1280px) {
  .wb-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  }
  .wb-right {
    position: static;
    grid-column: 1 / -1;
  }
}

@media (max-width: 900px) {
  .wb-grid {
    grid-template-columns: 1fr;
  }
  .gen-row {
    grid-template-columns: 1fr;
  }
}
</style>
