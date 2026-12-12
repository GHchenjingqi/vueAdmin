<template>
  <div class="proj-page">
    <section class="proj-hero">
      <div class="hero-copy">
        <div class="kicker">{{ t('portal.projectKicker') }}</div>
        <h1>{{ t('portal.projectTitle') }}</h1>
        <p class="lead">{{ t('portal.projectSubtitle') }}</p>
        <p class="desc">{{ t('portal.projectDesc') }}</p>
        <div class="mode-line">
          <span class="mode-badge">{{ mode === 'remote' ? t('portal.wbRemoteMode') : t('portal.wbLocalMode') }}</span>
          <span>{{ t('portal.projectLocalTip') }}</span>
        </div>
      </div>
      <div class="hero-stats">
        <div class="stat">
          <strong>{{ projects.length }}</strong>
          <span>{{ t('portal.projectCount') }}</span>
        </div>
        <div class="stat">
          <strong>{{ totalShots }}</strong>
          <span>{{ t('portal.projectShotTotal') }}</span>
        </div>
        <div class="stat">
          <strong>{{ totalSeconds }}</strong>
          <span>{{ t('portal.projectDurationTotal') }}</span>
        </div>
      </div>
    </section>
    <div v-if="truncated" class="truncate-tip">
      <span>{{ t('portal.projectTruncated', { n: projects.length, total: totalProjects }) }}</span>
      <el-button link type="primary" size="small" :loading="loadingMore" @click="loadMore">{{ t('portal.projectLoadMore') }}</el-button>
    </div>

    <section class="proj-toolbar">
      <el-input v-model="keyword" class="search" clearable :placeholder="t('portal.projectSearch')" :prefix-icon="Search" />
      <div class="toolbar-actions">
        <el-button v-if="legacyReady" @click="importLegacy">{{ t('portal.projectImport') }}</el-button>
        <el-button v-if="cloudReady && pendingCount" type="success" plain :icon="Upload" :loading="importing" @click="openCloudImport">
          {{ t('portal.cloudImportBtn') }}
        </el-button>
        <el-button type="primary" :icon="Plus" @click="openCreate">{{ t('portal.projectNew') }}</el-button>
      </div>
    </section>

    <el-empty v-if="!filtered.length" :description="t('portal.projectEmpty')">
      <div class="empty-actions">
        <el-button type="primary" :icon="Plus" @click="openCreate">{{ t('portal.projectNew') }}</el-button>
        <el-button v-if="legacyReady" @click="importLegacy">{{ t('portal.projectImport') }}</el-button>
      </div>
    </el-empty>

    <div v-else class="proj-grid">
      <article v-for="item in filtered" :key="item.id" class="proj-card" @click="open(item)">
        <div class="cover">
          <img v-if="item.coverUrl" :src="item.coverUrl" :alt="item.title" loading="lazy" />
          <div v-else class="cover-fallback">
            <span>{{ item.aspectRatio }}</span>
            <em>{{ t('portal.projectNoCover') }}</em>
          </div>
          <span class="shot-badge">{{ statsOf(item).shots }} {{ t('portal.wbShotUnit') }}</span>
        </div>
        <div class="body">
          <h3>{{ item.title }}</h3>
          <div class="meta">
            <span class="code">{{ item.code }}</span>
            <span>{{ statsOf(item).seconds }}s</span>
            <span class="status">{{ statusLabel(item.status) }}</span>
          </div>
          <div class="foot">
            <span class="time">{{ t('portal.projectUpdatedAt') }} {{ formatDate(item.updatedAt) }}</span>
            <el-button link type="danger" size="small" @click.stop="remove(item)">{{ t('portal.projectDelete') }}</el-button>
          </div>
        </div>
      </article>
    </div>

    <el-dialog v-model="createOpen" :title="t('portal.projectNew')" width="460px" append-to-body>
      <div class="create-form">
        <div class="field">
          <label>{{ t('portal.projectTitleLabel') }}</label>
          <el-input v-model="form.title" clearable :placeholder="t('portal.projectTitlePlaceholder')" @keyup.enter="submitCreate" />
        </div>
        <div class="field">
          <label>{{ t('portal.projectSynopsisLabel') }}</label>
          <el-input v-model="form.synopsis" type="textarea" :rows="2" :placeholder="t('portal.projectSynopsisPlaceholder')" />
        </div>
        <div class="field-row">
          <div class="field">
            <label>{{ t('portal.projectAspect') }}</label>
            <el-select v-model="form.aspectRatio" style="width: 100%">
              <el-option v-for="item in ASPECTS" :key="item" :label="item" :value="item" />
            </el-select>
          </div>
          <div class="field">
            <label>{{ t('portal.projectTarget') }}</label>
            <el-input-number v-model="form.targetDuration" :min="1" :max="600" controls-position="right" style="width: 100%" />
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="createOpen = false">{{ t('portal.projectCancel') }}</el-button>
        <el-button type="primary" :disabled="!form.title.trim()" @click="submitCreate">{{ t('portal.projectCreate') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="cloudImportOpen" :title="t('portal.cloudImportTitle')" width="560px" append-to-body>
      <p class="cloud-tip">{{ t('portal.cloudImportTip') }}</p>
      <el-checkbox-group v-model="selectedIds" class="cloud-list">
        <div v-for="item in projects" :key="item.id" class="cloud-row" :class="{ done: isImported(item.id) }">
          <el-checkbox :value="item.id" :disabled="isImported(item.id)">
            <span class="cloud-name">{{ item.title }}</span>
          </el-checkbox>
          <span class="cloud-meta">{{ item.code }} · {{ statsOf(item).shots }} {{ t('portal.wbShotUnit') }}</span>
          <span v-if="isImported(item.id)" class="cloud-done">{{ t('portal.cloudImportDone') }} #{{ importedMap[item.id].projectId }}</span>
        </div>
      </el-checkbox-group>
      <template #footer>
        <el-button @click="cloudImportOpen = false">{{ t('portal.projectCancel') }}</el-button>
        <el-button type="primary" :loading="importing" :disabled="!selectedIds.length" @click="submitCloudImport">
          {{ t('portal.cloudImportSubmit') }}（{{ selectedIds.length }}）
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search, Upload } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import { projectApi, projectApiAvailable } from '@/api/project'
import {
  createFromLegacyDraft,
  hasLegacyDraft,
  markImported,
  projectStats,
  readImportedMap,
  toImportPayload,
  type ImportedMap,
  type LocalProject,
} from '@/utils/projectStore'
import { createProject, deleteProject, detectProjectMode, listProjectsPage, type ProjectMode } from '@/utils/projectRepository'

const { t } = useI18n()
const router = useRouter()
const ASPECTS = ['16:9', '9:16', '1:1', '4:3', '21:9']

const projects = ref<LocalProject[]>([])
const totalProjects = ref(0)
const keyword = ref('')
const legacyReady = ref(false)
const createOpen = ref(false)
const form = reactive({ title: '', synopsis: '', aspectRatio: '16:9', targetDuration: 30 })

const importedMap = ref<ImportedMap>({})
const mode = ref<ProjectMode>('local')
const cloudAvailable = ref(false)
const cloudImportOpen = ref(false)
const selectedIds = ref<string[]>([])
const importing = ref(false)

const PAGE_SIZE = 100
const loadedPage = ref(1)
const loadingMore = ref(false)

const refresh = async (): Promise<void> => {
  mode.value = await detectProjectMode()
  const page = await listProjectsPage(mode.value, 1, PAGE_SIZE)
  projects.value = page.list
  totalProjects.value = page.total
  loadedPage.value = 1
  legacyReady.value = hasLegacyDraft()
  importedMap.value = readImportedMap()
}

onMounted(() => {
  void refresh()
  projectApiAvailable().then((ok) => {
    cloudAvailable.value = ok
  })
})

const statsOf = projectStats

const totalShots = computed(() => projects.value.reduce((sum, item) => sum + statsOf(item).shots, 0))
const totalSeconds = computed(() => projects.value.reduce((sum, item) => sum + statsOf(item).seconds, 0))
/** 远程列表分页加载，未加载完时给出提示与「加载更多」 */
const truncated = computed(() => mode.value === 'remote' && totalProjects.value > projects.value.length)

/** 追加下一页并按 id 去重，total 以服务端为准 */
const loadMore = async (): Promise<void> => {
  if (loadingMore.value || !truncated.value) return
  loadingMore.value = true
  try {
    const next = await listProjectsPage(mode.value, loadedPage.value + 1, PAGE_SIZE)
    const seen = new Set(projects.value.map((item) => item.id))
    projects.value = [...projects.value, ...next.list.filter((item) => !seen.has(item.id))]
    totalProjects.value = next.total
    loadedPage.value += 1
  } catch {
    ElMessage.error(t('portal.projectLoadMoreFailed'))
  } finally {
    loadingMore.value = false
  }
}

const cloudReady = computed(() => cloudAvailable.value && mode.value === 'local')
const isImported = (id: string): boolean => Boolean(importedMap.value[id])
const pendingCount = computed(() => projects.value.filter((item) => !isImported(item.id)).length)

const filtered = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return projects.value
  return projects.value.filter((item) => item.title.toLowerCase().includes(text) || item.code.toLowerCase().includes(text))
})

const statusLabel = (status: string): string => {
  if (status === 'storyboard') return t('portal.projectStatusStoryboard')
  if (status === 'done') return t('portal.projectStatusDone')
  return t('portal.projectStatusDraft')
}

const formatDate = (value: string): string => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const open = (item: LocalProject): void => {
  router.push(`/portal/projects/${item.id}`)
}

const openCreate = (): void => {
  form.title = ''
  form.synopsis = ''
  form.aspectRatio = '16:9'
  form.targetDuration = 30
  createOpen.value = true
}

const submitCreate = async (): Promise<void> => {
  if (!form.title.trim()) return
  try {
    const project = await createProject(mode.value, {
      title: form.title,
      synopsis: form.synopsis,
      aspectRatio: form.aspectRatio,
      targetDuration: form.targetDuration,
    })
    createOpen.value = false
    ElMessage.success(t('portal.projectCreated'))
    router.push(`/portal/projects/${project.id}`)
  } catch {
    ElMessage.error(t('portal.projectRemoteFailed'))
  }
}

const importLegacy = (): void => {
  const title = t('portal.projectImportTitle')
  const project = createFromLegacyDraft(title)
  if (!project) {
    ElMessage.warning(t('portal.projectImportFailed'))
    void refresh()
    return
  }
  ElMessage.success(t('portal.projectImported'))
  router.push(`/portal/projects/${project.id}`)
}

const openCloudImport = (): void => {
  selectedIds.value = projects.value.filter((item) => !isImported(item.id)).map((item) => item.id)
  cloudImportOpen.value = true
}

const submitCloudImport = async (): Promise<void> => {
  if (importing.value || !selectedIds.value.length) return
  importing.value = true
  let succeeded = 0
  let failed = 0
  try {
    for (const id of selectedIds.value) {
      // 幂等：其他标签页可能已导入同一项目
      if (isImported(id)) continue
      const project = projects.value.find((item) => item.id === id)
      if (!project) continue
      try {
        const res = await projectApi.importLock(project.title, toImportPayload(project))
        importedMap.value = markImported(id, res.data)
        succeeded++
      } catch {
        failed++
      }
    }
    cloudImportOpen.value = false
    if (failed > 0) ElMessage.warning(`${t('portal.cloudImportPartial')} ${succeeded} / ${failed}`)
    else if (succeeded > 0) ElMessage.success(`${t('portal.cloudImportSuccess')} ${succeeded}`)
    else ElMessage.info(t('portal.cloudImportNoPending'))
  } finally {
    importing.value = false
  }
}

const remove = async (item: LocalProject): Promise<void> => {
  try {
    await ElMessageBox.confirm(t('portal.projectDeleteConfirm'), item.title, {
      confirmButtonText: t('portal.projectDelete'),
      cancelButtonText: t('portal.projectCancel'),
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    await deleteProject(mode.value, item.id)
  } catch {
    ElMessage.error(t('portal.projectRemoteFailed'))
    return
  }
  await refresh()
  ElMessage.success(t('portal.projectDeleted'))
}
</script>

<style scoped>
.proj-page {
  width: 100%;
}

.proj-hero {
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

.kicker {
  font-size: 11px;
  letter-spacing: 0.14em;
  color: var(--brand);
  font-weight: 600;
}

.proj-hero h1 {
  margin: 8px 0 6px;
  font-size: 26px;
}

.lead {
  margin: 0 0 6px;
  font-size: 14px;
  color: var(--ink-2);
}

.desc {
  margin: 0;
  max-width: 760px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--ink-3);
}

.mode-line {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  font-size: 12px;
  color: var(--ink-3);
}

.mode-badge {
  padding: 2px 8px;
  border: 1px solid var(--brand);
  border-radius: var(--radius-pill);
  color: var(--brand);
  font-weight: 600;
}

.hero-stats {
  display: flex;
  gap: 12px;
  flex-shrink: 0;
}

.truncate-tip {
  margin: 8px 4px 0;
  font-size: 12px;
  color: var(--ink-3);
  text-align: right;
}

.stat {
  min-width: 88px;
  padding: 12px 14px;
  text-align: center;
  background: var(--brand-soft);
  border-radius: var(--radius);
}

.stat strong {
  display: block;
  font-size: 24px;
  line-height: 1.2;
  color: var(--brand);
}

.stat span {
  font-size: 12px;
  color: var(--ink-2);
}

.proj-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.search {
  max-width: 320px;
}

.toolbar-actions {
  margin-left: auto;
  display: flex;
  gap: 8px;
}

.proj-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.proj-card {
  overflow: hidden;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    transform 0.15s ease;
}

.proj-card:hover {
  border-color: var(--brand);
  transform: translateY(-2px);
}

.cover {
  position: relative;
  aspect-ratio: 16 / 9;
  background: linear-gradient(135deg, var(--brand-soft), var(--page-bg));
}

.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 100%;
  color: var(--ink-3);
}

.cover-fallback span {
  font-size: 20px;
  font-weight: 600;
  color: var(--brand);
}

.cover-fallback em {
  font-size: 12px;
  font-style: normal;
}

.shot-badge {
  position: absolute;
  right: 8px;
  bottom: 8px;
  padding: 2px 8px;
  font-size: 11px;
  color: #fff;
  background: rgba(0, 0, 0, 0.55);
  border-radius: var(--radius-pill);
}

.body {
  padding: 12px 14px 14px;
}

.body h3 {
  margin: 0 0 8px;
  font-size: 15px;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-3);
}

.code {
  font-family: var(--font-mono, monospace);
}

.status {
  padding: 1px 7px;
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
}

.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

.time {
  font-size: 11px;
  color: var(--ink-3);
}

.create-form .field {
  margin-bottom: 14px;
}

.create-form .field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.create-form label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.empty-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
}

.cloud-tip {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-3);
}

.cloud-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 320px;
  overflow-y: auto;
}

.cloud-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.cloud-row.done {
  opacity: 0.65;
}

.cloud-name {
  font-weight: 600;
}

.cloud-meta {
  margin-left: auto;
  font-family: var(--font-mono, monospace);
  font-size: 12px;
  color: var(--ink-3);
}

.cloud-done {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--success, #67c23a);
}

@media (max-width: 720px) {
  .proj-hero {
    flex-direction: column;
  }
  .proj-toolbar {
    flex-wrap: wrap;
  }
}
</style>
