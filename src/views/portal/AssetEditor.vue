<template>
  <div class="asset-editor-page">
    <div class="editor-head">
      <el-button :icon="ArrowLeft" @click="backToList">{{ t('portal.assetBackToList') }}</el-button>
      <h1>{{ isNew ? t('portal.assetEditorNew') : t('portal.assetEditorTitle') }}</h1>
      <div v-if="!isNew && detail" class="version-chips">
        <span class="v-chip">{{ t('portal.assetPublishedVersion') }}: v{{ detail.currentVersion }}</span>
        <span class="v-chip draft">{{ t('portal.assetDraftVersion') }}: v{{ detail.draftVersion }}</span>
      </div>
    </div>

    <el-alert v-if="!apiReady" :title="t('portal.assetUnavailable')" type="info" show-icon class="editor-tip" />

    <div v-loading="loading" class="editor-body">
      <section class="editor-card">
        <h2 class="section-title">{{ t('portal.assetEditorTitle') }}</h2>
        <el-form label-position="top" class="asset-form">
          <div class="form-grid">
            <el-form-item :label="t('portal.assetName')">
              <el-input v-model="form.name" :placeholder="t('portal.assetNamePlaceholder')" />
            </el-form-item>
            <el-form-item :label="t('portal.assetTypeSelect')">
              <el-select v-model="form.type" :disabled="!isNew" style="width: 100%">
                <el-option v-for="opt in typeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
            <el-form-item :label="t('portal.assetSummary')">
              <el-input v-model="form.summary" type="textarea" :rows="2" />
            </el-form-item>
            <el-form-item :label="t('portal.assetAnchor')">
              <el-input v-model="form.anchorText" />
            </el-form-item>
            <el-form-item :label="t('portal.assetNegative')">
              <el-input v-model="form.negativeText" />
            </el-form-item>
            <el-form-item :label="t('portal.assetLexiconKey')">
              <el-input v-model="form.lexiconKey" />
            </el-form-item>
          </div>

          <template v-if="form.type === 'character'">
            <h3 class="subsection-title">{{ t('portal.assetProfile') }}</h3>
            <div class="form-grid">
              <el-form-item label="性别">
                <el-select v-model="profile.gender" style="width: 100%">
                  <el-option label="女" value="female" />
                  <el-option label="男" value="male" />
                  <el-option label="未知" value="unknown" />
                </el-select>
              </el-form-item>
              <el-form-item label="身份">
                <el-input v-model="profile.identity" />
              </el-form-item>
              <el-form-item label="体型">
                <el-input v-model="profile.bodyType" />
              </el-form-item>
              <el-form-item label="发型">
                <el-input v-model="profile.hair" />
              </el-form-item>
              <el-form-item label="一致性别子">
                <el-input v-model="profile.consistencyPrompt" type="textarea" :rows="2" />
              </el-form-item>
            </div>
          </template>

          <div class="form-actions">
            <el-button type="primary" :loading="saving" :disabled="!form.name.trim()" @click="save">{{ t('portal.assetSave') }}</el-button>
            <el-button v-if="!isNew" type="success" :loading="publishing" @click="publish">{{ t('portal.assetPublish') }}</el-button>
            <el-button v-if="!isNew" type="danger" plain @click="remove">{{ t('portal.assetDeleteConfirm') }}</el-button>
          </div>
        </el-form>
      </section>

      <section v-if="!isNew" class="editor-card">
        <h2 class="section-title">
          {{ t('portal.assetImages') }}
          <el-select v-model="uploadRole" style="width: 160px; margin-left: 12px">
            <el-option v-for="opt in roleOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-button type="primary" :icon="Plus" style="margin-left: 8px" @click="triggerUpload">{{ t('portal.assetImageUpload') }}</el-button>
          <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onFiles" />
        </h2>
        <p v-if="detail && detail.currentVersion > 0" class="images-hint">{{ t('portal.assetDraftHint') }}</p>
        <AssetImageGroups :images="draftImages" @sort="sortImage" @remove="removeImage" @primary="setPrimary" />
      </section>

      <section v-if="!isNew && versions.length" class="editor-card">
        <h2 class="section-title">{{ t('portal.assetVersionHistory') }}</h2>
        <el-timeline>
          <el-timeline-item v-for="v in versions" :key="v.id" :timestamp="formatTime(v.createdAt)">
            v{{ v.version }} · {{ v.changeNote || '-' }}
          </el-timeline-item>
        </el-timeline>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, Plus } from '@element-plus/icons-vue'
import { assetApi, assetApiAvailable, type AssetDetail, type AssetImage, type AssetImageRole, type AssetType, type AssetVersion } from '@/api'
import { useI18n } from '@/i18n'
import { getErrorMessage } from '@/utils/error'
import AssetImageGroups from '@/views/portal/components/asset/AssetImageGroups.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const rawId = computed(() => String(route.params.id || ''))
const isNew = computed(() => rawId.value === 'new' || !rawId.value)
const apiReady = ref(false)
const loading = ref(false)
const saving = ref(false)
const publishing = ref(false)
const detail = ref<AssetDetail | null>(null)
const versions = ref<AssetVersion[]>([])
const draftImages = ref<AssetImage[]>([])
const fileInput = ref<HTMLInputElement | null>(null)
const uploadRole = ref<AssetImageRole>('other')

const typeOptions: Array<{ value: AssetType; label: string }> = [
  { value: 'character', label: '角色' },
  { value: 'pose', label: '姿势' },
  { value: 'costume', label: '服饰' },
  { value: 'scene', label: '场景' },
  { value: 'prop', label: '道具' },
]
const roleOptions: Array<{ value: AssetImageRole; label: string }> = [
  { value: 'turnaround_front', label: '正面三视图' },
  { value: 'turnaround_side', label: '侧面三视图' },
  { value: 'turnaround_back', label: '背面三视图' },
  { value: 'costume', label: '服饰' },
  { value: 'hairstyle', label: '发型' },
  { value: 'expression', label: '表情' },
  { value: 'prop', label: '道具' },
  { value: 'pose_ref', label: '姿势参考' },
  { value: 'scene_ref', label: '场景参考' },
  { value: 'result', label: '效果图' },
  { value: 'other', label: '其他' },
]

const form = reactive({
  type: 'character' as AssetType,
  name: '',
  summary: '',
  anchorText: '',
  negativeText: '',
  lexiconKey: '',
})
const profile = reactive({
  gender: 'unknown' as 'female' | 'male' | 'unknown',
  identity: '',
  bodyType: '',
  hair: '',
  consistencyPrompt: '',
})

const formatTime = (value: string): string => (value ? value.slice(0, 16).replace('T', ' ') : '')

const loadDetail = async (): Promise<void> => {
  if (isNew.value) return
  loading.value = true
  try {
    const [detailRes, versionsRes] = await Promise.all([assetApi.detail(rawId.value), assetApi.versions(rawId.value)])
    detail.value = detailRes.data
    const asset = detailRes.data.asset
    form.type = asset.type
    form.name = asset.name
    form.summary = asset.summary ?? ''
    form.anchorText = asset.anchorText ?? ''
    form.negativeText = asset.negativeText ?? ''
    form.lexiconKey = asset.lexiconKey ?? ''
    draftImages.value = detailRes.data.draftImages
    versions.value = versionsRes.data
    const p = detailRes.data.profile
    if (p) {
      profile.gender = p.gender
      profile.identity = p.identity ?? ''
      profile.bodyType = p.bodyType ?? ''
      profile.hair = p.hair ?? ''
      profile.consistencyPrompt = p.consistencyPrompt ?? ''
    }
  } catch (err: unknown) {
    ElMessage.error(getErrorMessage(err))
  } finally {
    loading.value = false
  }
}

const save = async (): Promise<void> => {
  saving.value = true
  try {
    if (isNew.value) {
      const res = await assetApi.create({
        type: form.type,
        name: form.name,
        summary: form.summary || null,
        anchorText: form.anchorText || null,
        negativeText: form.negativeText || null,
        lexiconKey: form.lexiconKey || null,
        profile: form.type === 'character' ? { ...profile } : undefined,
      })
      ElMessage.success(t('portal.assetCreateSuccess'))
      await router.push(`/portal/assets/${res.data.assetId}`)
    } else {
      await assetApi.update(rawId.value, {
        name: form.name,
        summary: form.summary || null,
        anchorText: form.anchorText || null,
        negativeText: form.negativeText || null,
        lexiconKey: form.lexiconKey || null,
        profile: form.type === 'character' ? { ...profile } : undefined,
      })
      ElMessage.success(t('portal.assetSaved'))
      await loadDetail()
    }
  } catch (err: unknown) {
    ElMessage.error(getErrorMessage(err))
  } finally {
    saving.value = false
  }
}

const publish = async (): Promise<void> => {
  if (!detail.value) return
  // 与后端一致：已发布资产的新版本必须有图，否则详情与封面会被清空
  if (!draftImages.value.length) {
    ElMessage.warning(t('portal.assetNeedImage'))
    return
  }
  publishing.value = true
  try {
    await assetApi.publish(rawId.value)
    ElMessage.success(t('portal.assetPublishSuccess'))
    await loadDetail()
  } catch (err: unknown) {
    ElMessage.error(getErrorMessage(err))
  } finally {
    publishing.value = false
  }
}

const remove = async (): Promise<void> => {
  try {
    await ElMessageBox.confirm(t('portal.assetDeleteConfirm'))
    await assetApi.remove(rawId.value)
    ElMessage.success(t('portal.assetDeleted'))
    await router.push('/portal/assets')
  } catch (err: unknown) {
    if (err !== 'cancel' && err !== 'close') ElMessage.error(getErrorMessage(err))
  }
}

const triggerUpload = (): void => {
  fileInput.value?.click()
}

/** 量宽高：浏览器解码最可靠，失败就不传，服务端允许为空（P2-3） */
const measureImage = async (file: File): Promise<{ width: number; height: number } | null> => {
  try {
    const bitmap = await createImageBitmap(file)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close?.()
    return size
  } catch {
    return null
  }
}

const onFiles = async (event: Event): Promise<void> => {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length || isNew.value) return
  for (const file of files) {
    try {
      // 统一走资产域上传入口，返回体带文件 id 与 url，便于后续按资产归档（P2-3）
      const formData = new FormData()
      formData.append('file', file)
      const up = await assetApi.uploadImage(formData)
      const size = await measureImage(file)
      const created = await assetApi.addImages(rawId.value, [
        {
          url: up.data.url,
          filePath: up.data.id,
          role: uploadRole.value,
          source: 'upload',
          width: size?.width ?? null,
          height: size?.height ?? null,
          sort: draftImages.value.length,
        },
      ])
      draftImages.value.push(...created.data)
    } catch (err: unknown) {
      ElMessage.error(getErrorMessage(err))
    }
  }
}

/** 排序：单次提交 sort，图片行 id 不变，镜头按 refImageId 的引用不会断链 */
const sortImage = async (img: AssetImage, direction: -1 | 1): Promise<void> => {
  const list = [...draftImages.value].sort((a, b) => a.sort - b.sort)
  const index = list.findIndex((i) => i.id === img.id)
  const target = index + direction
  if (index < 0 || target < 0 || target >= list.length) return
  ;[list[index], list[target]] = [list[target], list[index]]
  const previous = draftImages.value
  draftImages.value = list.map((item, idx) => ({ ...item, sort: idx }))
  try {
    const res = await assetApi.reorderImages(
      rawId.value,
      list.map((item, idx) => ({ id: item.id, sort: idx })),
    )
    draftImages.value = res.data
  } catch (err: unknown) {
    draftImages.value = previous
    ElMessage.error(getErrorMessage(err))
  }
}

const removeImage = async (img: AssetImage): Promise<void> => {
  try {
    await assetApi.deleteImage(rawId.value, img.id)
    draftImages.value = draftImages.value.filter((i) => i.id !== img.id)
  } catch (err: unknown) {
    ElMessage.error(getErrorMessage(err))
  }
}

const setPrimary = async (img: AssetImage): Promise<void> => {
  const previous = draftImages.value
  const ordered = [...draftImages.value].sort((a, b) => a.sort - b.sort).map((item) => ({ ...item, isPrimary: item.id === img.id ? 1 : 0 }))
  draftImages.value = ordered
  try {
    const res = await assetApi.reorderImages(
      rawId.value,
      ordered.map((item, idx) => ({ id: item.id, sort: idx, isPrimary: item.isPrimary })),
    )
    draftImages.value = res.data
  } catch (err: unknown) {
    draftImages.value = previous
    ElMessage.error(getErrorMessage(err))
  }
}

const backToList = (): void => {
  void router.push('/portal/assets')
}

onMounted(async () => {
  apiReady.value = await assetApiAvailable()
  await loadDetail()
})
</script>

<style scoped>
.asset-editor-page {
  width: min(1200px, 100%);
  margin: 0 auto;
}
.editor-head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 18px;
}
.editor-head h1 {
  margin: 0;
  font-size: 20px;
}
.version-chips {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
.v-chip {
  padding: 3px 10px;
  font-size: 12px;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: var(--radius-pill);
}
.v-chip.draft {
  color: #e6a23c;
}
.editor-tip {
  margin-bottom: 16px;
}
.editor-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.editor-card {
  padding: 20px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.section-title {
  margin: 0 0 16px;
  font-size: 16px;
  display: flex;
  align-items: center;
}
.subsection-title {
  margin: 16px 0 8px;
  font-size: 14px;
  color: var(--ink-2);
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 6px 18px;
}
.form-actions {
  display: flex;
  gap: 10px;
  margin-top: 10px;
}
.images-hint {
  margin: -8px 0 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-3);
}
</style>
