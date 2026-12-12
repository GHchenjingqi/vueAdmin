/**
 * 资产 → 项目 五步冒烟（复审 C-4）
 *
 * 覆盖复审要求的自动化链路：新建 → 传图 → 发布 → 绑定 → 编译
 * 同时钉住本批 P0 修复的行为：发布结转草稿基线、无图发布被拒、排序不动主键、编译产物含资产段。
 *
 * 只创建 SMOKE- 前缀的临时数据，结束（含异常）时整体清理，不触碰库中既有数据。
 * 运行：DB_NAME=<隔离库> npx tsx scripts/smoke-portal-asset-flow.ts
 */
import sequelize from '../config/database.js'
import VisualAsset from '../modules/asset/models/VisualAsset.js'
import AssetImage from '../modules/asset/models/AssetImage.js'
import AssetVersion from '../modules/asset/models/AssetVersion.js'
import CharacterProfile from '../modules/asset/models/CharacterProfile.js'
import VideoProject from '../modules/project/models/VideoProject.js'
import VideoShot from '../modules/project/models/VideoShot.js'
import ProjectAsset from '../modules/project/models/ProjectAsset.js'
import * as assetService from '../modules/asset/services/assetService.js'
import * as projectService from '../modules/project/services/projectService.js'
import { compileProject } from '../modules/project/services/compileService.js'

const ANCHOR = 'SMOKE 银发红瞳少女，白色长裙'
const ASSET_NEGATIVE = 'SMOKE模糊，变形'
const DIALOGUE = 'SMOKE台词不应进入提示词'

let passed = 0
let failed = 0
function check(label: string, cond: boolean, extra = '') {
  if (cond) {
    passed++
    console.log(`  ✓ ${label}`)
  } else {
    failed++
    console.log(`  ✗ ${label} ${extra}`)
  }
}

async function expectStatus(label: string, fn: () => Promise<unknown>, statusCode: number) {
  try {
    await fn()
    check(label, false, `期望 ${statusCode}，实际未抛错`)
  } catch (err: any) {
    check(label, err?.statusCode === statusCode, `实际 ${err?.statusCode ?? err?.message}`)
  }
}

async function main() {
  const [ownerRows] = await sequelize.query('SELECT id FROM users ORDER BY id ASC LIMIT 1')
  const ownerId = Number((ownerRows as any[])[0]?.id)
  if (!ownerId) throw new Error('users 表为空，无法确定资产归属人')

  let assetId = 0
  let projectId = 0
  let shotId = 0

  try {
    console.log('\n[1/5] 新建资产')
    const created = await assetService.createAsset(
      { type: 'character', name: `SMOKE-角色-${Date.now()}`, anchorText: ANCHOR, negativeText: ASSET_NEGATIVE },
      ownerId,
      { gender: 'female', identity: '少女' },
    )
    assetId = created.assetId
    check('返回资产编号', /^CH-\d{4}$/.test(created.code), created.code)
    const afterCreate = await assetService.getAssetDetail(assetId)
    check('草稿期 currentVersion=0', afterCreate.currentVersion === 0)
    check('草稿期无已发布图', afterCreate.images.length === 0)

    console.log('\n[2/5] 上传图片 + 排序')
    await assetService.addImages(
      assetId,
      [
        { url: '/uploads/smoke-b.png', sort: 1 },
        { url: '/uploads/smoke-a.png', sort: 0, isPrimary: 1 },
      ],
      ownerId,
    )
    const draftAfterUpload = await assetService.getAssetDetail(assetId)
    check('两张图落在草稿 v1', draftAfterUpload.draftVersion === 1 && draftAfterUpload.draftImages.length === 2, `${draftAfterUpload.draftImages.length}`)
    const draftIds = draftAfterUpload.draftImages.map((row: any) => Number(row.id)).sort((a, b) => a - b)
    const ordered = await assetService.reorderImages(
      assetId,
      draftAfterUpload.draftImages.map((row: any, index: number) => ({ id: Number(row.id), sort: index === 0 ? 5 : 1 })),
      ownerId,
    )
    const orderedIds = ordered.map((row: any) => Number(row.id)).sort((a, b) => a - b)
    check('排序不改图片 id', JSON.stringify(orderedIds) === JSON.stringify(draftIds), JSON.stringify({ draftIds, orderedIds }))
    const primaryCount = ordered.filter((row: any) => Number(row.isPrimary) === 1).length
    check('主图唯一', primaryCount === 1, `实际 ${primaryCount} 张`)

    console.log('\n[3/5] 发布 v1')
    const v1 = await assetService.publishAsset(assetId, ownerId, 'SMOKE 首次发布')
    check('生成 v1 版本', Number((v1 as any).version) === 1)
    check('v1 快照含 2 张图', ((v1 as any).snapshot?.images ?? []).length === 2)
    const afterPublish = await assetService.getAssetDetail(assetId)
    check('currentVersion=1', afterPublish.currentVersion === 1)
    check('打开已发布资产图片可见', afterPublish.images.length === 2, `${afterPublish.images.length}`)
    check('封面已写入', Boolean((afterPublish.asset as any).coverImageId))
    check('发布后自动建立 v2 草稿基线', afterPublish.draftVersion === 2 && afterPublish.draftImages.length === 2, `${afterPublish.draftImages.length}`)

    console.log('\n[4/5] 无图发布被拒（A-2）')
    const draftTwo = afterPublish.draftImages.map((row: any) => Number(row.id))
    for (const imageId of draftTwo) await assetService.deleteImage(assetId, imageId, ownerId)
    await expectStatus('清空草稿图后发布返回 400', () => assetService.publishAsset(assetId, ownerId), 400)
    const afterReject = await assetService.getAssetDetail(assetId)
    check('被拒后已发布图仍在', afterReject.images.length === 2, `${afterReject.images.length}`)
    check('被拒后 currentVersion 未变', afterReject.currentVersion === 1)

    await assetService.addImages(assetId, [{ url: '/uploads/smoke-c.png', isPrimary: 1 }], ownerId)
    const v2 = await assetService.publishAsset(assetId, ownerId, 'SMOKE 二版')
    check('补图后可发布 v2', Number((v2 as any).version) === 2)
    const afterV2 = await assetService.getAssetDetail(assetId)
    check('v2 已发布图为 1 张', afterV2.images.length === 1, `${afterV2.images.length}`)

    console.log('\n[5/5] 绑定资产并编译')
    const project = await projectService.createProject({ title: `SMOKE-项目-${Date.now()}` }, ownerId)
    projectId = project.projectId
    check('项目编号符合 PJ 规则', /^PJ-\d{8}-\d{3}$/.test(project.code), project.code)
    const binding = await projectService.bindAsset(projectId, { assetId, role: 'character' }, ownerId)
    check('绑定锁定当前生效版本 v2', Number((binding as any).assetVersion) === 2, `${(binding as any).assetVersion}`)

    const shot = await projectService.addShot(
      projectId,
      { actionPrompt: '少女回眸，衣摆被风扬起', shotSize: '中景', cameraAngle: '平视', dialogue: DIALOGUE, seconds: 4 },
      ownerId,
    )
    shotId = Number((shot as any).id)
    check('镜头创建成功', Boolean(shotId), JSON.stringify(shot).slice(0, 120))

    const compiled = await compileProject(projectId, ownerId)
    const first: any = compiled.shots[0]
    check('编译返回镜头结果', Boolean(first?.promptZh))
    check('提示词含资产锚定词', String(first.promptZh).includes('银发红瞳少女'), String(first.promptZh).slice(0, 120))
    check('提示词含镜头动作', String(first.promptZh).includes('回眸'))
    check('负向词含资产负向词', String(first.negativeZh).includes('模糊'))
    check('台词不进中文提示词', !String(first.promptZh).includes('台词不应进入'))
    check('台词不进英文提示词', !String(first.promptEn ?? '').includes('台词不应进入'))
    const refs: any[] = first.references ?? []
    check('参考图归属该资产', refs.length > 0 && refs.every((ref) => Number(ref.assetId) === assetId), JSON.stringify(refs))
    check('参考图带资产编号', refs.length > 0 && refs.every((ref) => String(ref.assetCode).startsWith('CH-')))

    const shotRow: any = await VideoShot.findByPk(shotId)
    check('编译结果已落库', String(shotRow.promptZh).includes('银发红瞳少女'))
    check('镜头状态置为 ready', shotRow.status === 'ready', String(shotRow.status))

    const list = await assetService.listAssets({ page: 1, pageSize: 20, keyword: 'SMOKE-角色' })
    const listed: any = list.list.find((row: any) => Number(row.id) === assetId)
    check('列表批量返回封面', Boolean(listed?.coverUrl), JSON.stringify(listed?.coverUrl ?? null))
    check('列表带使用统计字段', typeof listed?.currentVersion === 'number')
  } finally {
    await cleanup({ assetId, projectId, shotId })
  }
}

async function cleanup(ids: { assetId: number; projectId: number; shotId: number }) {
  try {
    if (ids.projectId) {
      await VideoShot.destroy({ where: { projectId: ids.projectId } })
      await ProjectAsset.destroy({ where: { projectId: ids.projectId } })
      await VideoProject.destroy({ where: { id: ids.projectId } })
    }
    if (ids.assetId) {
      await AssetImage.destroy({ where: { assetId: ids.assetId } })
      await AssetVersion.destroy({ where: { assetId: ids.assetId } })
      await CharacterProfile.destroy({ where: { assetId: ids.assetId } })
      await VisualAsset.destroy({ where: { id: ids.assetId } })
    }
    console.log('\n[cleanup] SMOKE- 临时数据已清理')
  } catch (err: any) {
    console.log(`\n[cleanup] 清理失败：${err?.message}`)
  }
}

main()
  .catch((err) => {
    failed++
    console.log(`\n✗ 冒烟中断：${err?.message}`)
    if (err?.stack) console.log(err.stack)
  })
  .finally(async () => {
    await sequelize.close()
    console.log(`\n结果：${passed} 通过 / ${failed} 失败`)
    process.exit(failed ? 1 : 0)
  })
