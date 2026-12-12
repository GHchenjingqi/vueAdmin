import { describe, it, expect, vi, beforeEach } from 'vitest'

// transaction 直通到底，保证整项目保存的多表写入在测试里按顺序执行
vi.mock('../config/database.js', () => ({
  default: {
    transaction: async (fn: (t: unknown) => Promise<unknown>) => fn({}),
  },
}))

const { store, VideoProject, ProjectAsset, VideoShot, ShotTake, AssetVersion, AssetImage, VisualAsset, ShotAsset } = vi.hoisted(() => {
  const store = {
    projects: [] as any[],
    assets: [] as any[],
    versions: [] as any[],
    images: [] as any[],
    shots: [] as any[],
    shotAssets: [] as any[],
    takes: [] as any[],
    seq: 1,
  }
  const makeRow = (data: any) => ({
    ...data,
    id: data.id ?? store.seq++,
    toJSON() {
      return { ...this }
    },
    async update(patch: any) {
      Object.assign(this, patch)
      return this
    },
    async destroy() {
      for (const [k, arr] of Object.entries(store)) {
        if (Array.isArray(arr)) {
          const i = arr.indexOf(this)
          if (i >= 0) arr.splice(i, 1)
        }
      }
    },
  })
  const list = (arr: any[], where: any) =>
    arr.filter((row) => {
      if (!where) return true
      return Object.entries(where).every(([k, v]) => {
        if (v && typeof v === 'object' && 'like' in (v as any)) return String(row[k]).includes(String((v as any).like).replace(/%/g, ''))
        const symbols = v && typeof v === 'object' ? Object.getOwnPropertySymbols(v) : []
        if (symbols.length) {
          const expected = (v as any)[symbols[0]]
          return Array.isArray(expected) ? expected.includes(row[k]) : true
        }
        return row[k] === v
      })
    })
  const findOne = (arr: any[], where: any) => list(arr, where)[0] ?? null
  /** 模拟 SQL 聚合：group 存在时按 projectId 汇总，供列表接口 B-3 断言 */
  const aggregate = (rows: any[], groupBy: string, seed: () => Record<string, number>, summarize: (acc: any, row: any) => void) => {
    const grouped = new Map<unknown, any>()
    for (const row of rows) {
      const key = row[groupBy]
      const acc = grouped.get(key) ?? { [groupBy]: key, ...seed() }
      summarize(acc, row)
      grouped.set(key, acc)
    }
    return [...grouped.values()]
  }

  const VideoProject = {
    findAll: vi.fn(async ({ where }: any = {}) => list(store.projects, { ...where, isDeleted: 0 })),
    findOne: vi.fn(async ({ where }: any) => findOne(store.projects, where)),
    findAndCountAll: vi.fn(async ({ where }: any = {}) => {
      const rows = list(store.projects, { ...where, isDeleted: 0 })
      return { rows, count: rows.length }
    }),
    create: vi.fn(async (data: any) => {
      const row = makeRow({ version: 1, isDeleted: 0, ...data })
      store.projects.push(row)
      return row
    }),
  }
  const ProjectAsset = {
    findAll: vi.fn(async ({ where, group }: any) => {
      const rows = list(store.assets, where)
      if (!group) return rows
      return aggregate(
        rows,
        'projectId',
        () => ({ assetCount: 0, totalSeconds: 0 }),
        (acc, row) => {
          acc.assetCount += 1
        },
      )
    }),
    findOne: vi.fn(async ({ where }: any) => findOne(store.assets, where)),
    create: vi.fn(async (data: any) => {
      const row = makeRow(data)
      store.assets.push(row)
      return row
    }),
  }
  const VideoShot = {
    findAll: vi.fn(async ({ where, order, group }: any = {}) => {
      const rows = list(store.shots, where)
      if (group) {
        return aggregate(
          rows,
          'projectId',
          () => ({ shotCount: 0, totalSeconds: 0 }),
          (acc, row) => {
            acc.shotCount += 1
            acc.totalSeconds += Number(row.durationSec) || 0
          },
        )
      }
      if (Array.isArray(order) && order.length) {
        const [field, dir] = order[0] as [string, string]
        rows.sort((a, b) => (dir === 'DESC' ? b[field] - a[field] : a[field] - b[field]))
      }
      return rows
    }),
    findOne: vi.fn(async ({ where }: any) => findOne(store.shots, where)),
    create: vi.fn(async (data: any) => {
      const row = makeRow({ version: 1, status: 'draft', ...data })
      store.shots.push(row)
      return row
    }),
  }
  const ShotAsset = {
    findAll: vi.fn(async ({ where }: any) => list(store.shotAssets, where)),
    create: vi.fn(async (data: any) => {
      const row = makeRow(data)
      store.shotAssets.push(row)
      return row
    }),
  }
  const AssetVersion = {
    findOne: vi.fn(async ({ where }: any) => {
      const rows = store.versions.filter((v) => v.assetId === where.assetId)
      return rows.sort((a, b) => b.version - a.version)[0] ?? null
    }),
  }
  const AssetImage = {
    findAll: vi.fn(async ({ where }: any) => list(store.images, where)),
  }
  const VisualAsset = {
    findOne: vi.fn(async ({ where }: any) => findOne(store.projects, where)),
  }
  const ShotTake = {
    findAll: vi.fn(async ({ where }: any) => list(store.takes, where)),
    findOne: vi.fn(async ({ where }: any) => findOne(store.takes, where)),
    create: vi.fn(async (data: any) => {
      const row = makeRow({ status: 'queued', costMicros: 0, ...data })
      store.takes.push(row)
      return row
    }),
  }
  return { store, VideoProject, ProjectAsset, VideoShot, ShotTake, AssetVersion, AssetImage, VisualAsset, ShotAsset }
})

vi.mock('../modules/project/models/VideoProject.js', () => ({ default: VideoProject }))
vi.mock('../modules/project/models/ProjectAsset.js', () => ({ default: ProjectAsset }))
vi.mock('../modules/project/models/VideoShot.js', () => ({ default: VideoShot }))
vi.mock('../modules/project/models/ShotAsset.js', () => ({ default: ShotAsset }))
vi.mock('../modules/project/models/ShotTake.js', () => ({ default: ShotTake }))
vi.mock('../modules/asset/models/AssetVersion.js', () => ({ default: AssetVersion }))
vi.mock('../modules/asset/models/AssetImage.js', () => ({ default: AssetImage }))
vi.mock('../modules/asset/models/VisualAsset.js', () => ({ default: VisualAsset }))

import {
  nextProjectCode,
  shotCode,
  normalizeSeconds,
  createProject,
  updateProject,
  bindAsset,
  unbindAsset,
  addShot,
  updateShot,
  saveProjectFull,
  getProject,
  listProjects,
  reorderShots,
  normalizeLockImport,
  importLock,
} from '../modules/project/services/projectService.js'
import { createTake, transition } from '../modules/project/services/takeService.js'

function reset() {
  for (const key of Object.keys(store)) (store as any)[key] = []
  store.seq = 1
}

beforeEach(reset)

describe('projectService 纯函数', () => {
  it('nextProjectCode 同日递增，忽略其它日期', () => {
    const now = new Date(2026, 11, 10)
    expect(nextProjectCode([], now)).toBe('PJ-20261210-001')
    expect(nextProjectCode(['PJ-20261210-001', 'PJ-20261210-009', 'PJ-20261209-999'], now)).toBe('PJ-20261210-010')
  })

  it('shotCode / normalizeSeconds 与前端一致', () => {
    expect(shotCode(1)).toBe('S01')
    expect(shotCode(12)).toBe('S12')
    expect(normalizeSeconds(0)).toBe(1)
    expect(normalizeSeconds(999)).toBe(30)
    expect(normalizeSeconds('abc')).toBe(4)
    expect(normalizeSeconds(3.6)).toBe(4)
  })

  it('normalizeLockImport 解析旧草稿，坏数据返回 null', () => {
    const parsed = normalizeLockImport({
      lock: { project: '雪夜', characterAnchor: '女子' },
      shots: [{ name: '推门', seconds: 99, actionPrompt: '推门', camera: '推镜', transition: '' }],
    })
    expect(parsed?.lock).toMatchObject({ project: '雪夜' })
    expect(parsed?.shots[0]).toMatchObject({ name: '推门', seconds: 30, actionPrompt: '推门' })
    expect(normalizeLockImport({ shots: 'not array' })).toBe(null)
    expect(normalizeLockImport(null)).toBe(null)
  })
})

describe('projectService 项目与镜头链路', () => {
  it('建项目 → 加镜头 → 重排，编号与时间码字段正确', async () => {
    const created = await createProject({ title: '雪夜古宅' }, 7)
    expect(created.code).toMatch(/^PJ-\d{8}-001$/)
    const pid = created.projectId

    await addShot(pid, { name: 'A', seconds: 3, actionPrompt: '推门' }, 7)
    await addShot(pid, { name: 'B', seconds: 5, actionPrompt: '回眸', camera: '特写' }, 7)
    const shots = await VideoShot.findAll({ where: { projectId: pid } })
    expect(shots.map((s) => s.code)).toEqual(['S01', 'S02'])
    expect((shots[0] as any).durationSec).toBe(3)
    expect((shots[1] as any).cameraMove).toBe('特写')
    expect((shots[1] as any).sort).toBe(2)

    const reordered = await reorderShots(
      pid,
      [
        { shotId: shots[1].id, sort: 1 },
        { shotId: shots[0].id, sort: 2 },
      ],
      7,
    )
    expect(reordered.map((s) => s.code)).toEqual(['S01', 'S02'])
    expect(reordered[0].name).toBe('B')
  })

  it('乐观锁 version 不匹配时抛 409', async () => {
    const created = await createProject({ title: '测试' }, 7)
    await expect(updateProject(created.projectId, { title: '改', version: 99 }, 7)).rejects.toMatchObject({ statusCode: 409 })
    const updated = await updateProject(created.projectId, { title: '改', version: 1 }, 7)
    expect(updated.title).toBe('改')
    expect(updated.version).toBe(2)
  })

  it('更新项目时保存锁定区快照（远程模式工作台必需）', async () => {
    const created = await createProject({ title: '远程保存' }, 7)
    const lockSnapshot = { characterAnchor: '同一位女子', stylePath: ['写实', '电影'] }
    const updated = await updateProject(created.projectId, { lockSnapshot }, 7)
    const row = await VideoProject.findOne({ where: { id: created.projectId } })
    expect((row as any).lockSnapshot).toMatchObject(lockSnapshot)
    expect(updated.version).toBe(2)
  })

  it('绑定、改锁定项、解绑与镜头排序均递增项目版本', async () => {
    const created = await createProject({ title: '版本测试' }, 7)
    const pid = created.projectId
    const versionNow = async () => Number((await VideoProject.findOne({ where: { id: pid } }))!.version)
    expect(await versionNow()).toBe(1)

    await bindAsset(pid, { assetId: 10, role: 'character' }, 7)
    expect(await versionNow()).toBe(2)
    await bindAsset(pid, { assetId: 10, role: 'character', locked: 0 }, 7)
    expect(await versionNow()).toBe(3)
    await unbindAsset(pid, 10, 7)
    expect(await versionNow()).toBe(4)

    const first = await addShot(pid, { name: 'A' }, 7)
    const second = await addShot(pid, { name: 'B' }, 7)
    await reorderShots(
      pid,
      [
        { shotId: second.id, sort: 1 },
        { shotId: first.id, sort: 2 },
      ],
      7,
    )
    expect(await versionNow()).toBe(5)
  })

  it('import-lock 导入旧草稿：原样存快照并生成镜头', async () => {
    const result = await importLock(
      {
        lock: { project: '旧草稿', characterAnchor: '同一位男子', costumePath: ['明', '男', 'x'] },
        shots: [
          { name: '一', seconds: 4 },
          { name: '二', seconds: 6 },
        ],
      },
      '导入项目',
      7,
    )
    expect(result.shots).toBe(2)
    const project = await VideoProject.findOne({ where: { id: result.projectId } })
    expect((project as any).lockSnapshot).toMatchObject({ characterAnchor: '同一位男子' })
    expect((project as any).status).toBe('storyboard')
    const shots = await VideoShot.findAll({ where: { projectId: result.projectId } })
    expect(shots).toHaveLength(2)
    expect((shots[1] as any).durationSec).toBe(6)
  })

  it('非创建者不能修改项目', async () => {
    const created = await createProject({ title: '测试' }, 7)
    await expect(updateProject(created.projectId, { title: '改' }, 8)).rejects.toMatchObject({ statusCode: 403 })
  })

  it('导入保留台词、负向词、景别、机位与音效（B-1）', () => {
    const parsed = normalizeLockImport({
      lock: {},
      shots: [
        {
          name: '一',
          actionPrompt: '推门',
          camera: '推镜',
          shotSize: '中景',
          cameraAngle: '平视',
          dialogue: '有人吗',
          sfx: '木门吱呀',
          negativePrompt: '现代服装，字幕',
        },
      ],
    })
    expect(parsed?.shots[0]).toMatchObject({
      shotSize: '中景',
      cameraAngle: '平视',
      dialogue: '有人吗',
      sfx: '木门吱呀',
      negativePrompt: '现代服装，字幕',
    })
  })

  it('改镜头内容后回到草稿态并清空旧编译结果（B-2）', async () => {
    const created = await createProject({ title: '状态重置' }, 7)
    const shot = await addShot(created.projectId, { name: 'A', actionPrompt: '推门' }, 7)
    await VideoShot.findOne({ where: { id: shot.id } }).then((row: any) =>
      row.update({ status: 'ready', promptZh: '旧提示词', promptEn: 'old', compilerVersion: 'v2', compiledAt: new Date() }),
    )
    const before = Number((await VideoProject.findOne({ where: { id: created.projectId } }))!.version)

    const next = await updateShot(shot.id, { actionPrompt: '推门后转身' }, 7)
    expect(next.status).toBe('draft')
    expect(next.promptZh).toBe(null)
    expect(next.compilerVersion).toBe(null)
    expect(Number((await VideoProject.findOne({ where: { id: created.projectId } }))!.version)).toBe(before + 1)

    // 仅排序不算内容变化，不清空编译结果
    await VideoShot.findOne({ where: { id: shot.id } }).then((row: any) => row.update({ status: 'ready', promptZh: '新提示词' }))
    const sorted = await updateShot(shot.id, { sort: 3 }, 7)
    expect(sorted.status).toBe('ready')
    expect(sorted.promptZh).toBe('新提示词')
  })

  it('内容未变的保存不升版本、不重写镜头（P2 写放大）', async () => {
    const created = await createProject({ title: '无变化保存' }, 7)
    const shot = await addShot(created.projectId, { name: 'A', actionPrompt: '推门', seconds: 4 }, 7)
    const row: any = await VideoShot.findOne({ where: { id: shot.id } })
    const shotVersion = Number(row.version)
    const projectBefore = Number((await VideoProject.findOne({ where: { id: created.projectId } }))!.version)

    const same = await updateShot(shot.id, { name: 'A', actionPrompt: '推门', seconds: 4 }, 7)
    expect(Number(same.version)).toBe(shotVersion)
    expect(Number((await VideoProject.findOne({ where: { id: created.projectId } }))!.version)).toBe(projectBefore)

    const changed = await updateShot(shot.id, { actionPrompt: '推门后转身' }, 7)
    expect(Number(changed.version)).toBe(shotVersion + 1)
  })

  it('整项目保存单事务：项目、绑定、镜头增删改排一次完成（P2-3）', async () => {
    const created = await createProject({ title: '整项目保存' }, 7)
    const projectVersion = Number(((await getProject(created.projectId, [])) as any).project.version)
    const first = await addShot(created.projectId, { name: 'A', seconds: 4 }, 7)
    const second = await addShot(created.projectId, { name: 'B', seconds: 4 }, 7)
    const before: any = await getProject(created.projectId, ['shots', 'assets'])
    const firstBefore = before.shots.find((row: any) => row.id === first.id)

    const saved: any = await saveProjectFull(
      created.projectId,
      {
        project: { title: '整项目保存-改', version: projectVersion },
        shots: [
          { id: first.id, name: 'A2', seconds: 6, actionPrompt: '推门', version: firstBefore.version },
          { name: 'C', seconds: 3, actionPrompt: '转身' },
        ],
        assets: [{ assetId: 11, role: 'character', assetVersion: 2, weight: 1.2 }],
      },
      7,
    )

    expect(saved.project.title).toBe('整项目保存-改')
    expect(Number(saved.project.version)).toBe(projectVersion + 1)
    expect(saved.shots.map((row: any) => row.name)).toEqual(['A2', 'C'])
    expect(saved.shots.map((row: any) => row.shotNo)).toEqual([1, 2])
    expect(saved.shots[0].version).toBe(Number(firstBefore.version) + 1)
    expect(saved.shots[0].status).toBe('draft')
    expect(saved.shots.some((row: any) => row.id === second.id)).toBe(false)
    expect(saved.assets).toHaveLength(1)
    expect(saved.assets[0]).toMatchObject({ assetId: 11, assetVersion: 2, weight: 1.2 })
  })

  it('整项目保存的镜头版本冲突在写入前中止（P2-3）', async () => {
    const created = await createProject({ title: '回滚校验' }, 7)
    const projectVersion = Number(((await getProject(created.projectId, [])) as any).project.version)
    const shot = await addShot(created.projectId, { name: 'A', seconds: 4 }, 7)
    await expect(
      saveProjectFull(
        created.projectId,
        {
          project: { title: '不应落库', version: projectVersion },
          shots: [{ id: shot.id, name: 'A2', version: 999 }],
        },
        7,
      ),
    ).rejects.toThrow('数据已被其他操作修改')
    const after: any = await getProject(created.projectId, ['shots'])
    expect(after.project.title).toBe('回滚校验')
  })

  it('列表聚合镜头数与总时长，不再逐个拉详情（B-3）', async () => {
    const created = await createProject({ title: '列表聚合' }, 7)
    await addShot(created.projectId, { name: 'A', seconds: 3 }, 7)
    await addShot(created.projectId, { name: 'B', seconds: 5 }, 7)
    await bindAsset(created.projectId, { assetId: 12, role: 'character' }, 7)

    const listed = await listProjects({ page: 1, pageSize: 10 })
    const row = listed.list.find((item) => item.id === created.projectId) as any
    expect(row.shotCount).toBe(2)
    expect(row.totalSeconds).toBe(8)
    expect(row.assetCount).toBe(1)
  })
})

describe('takeService 状态流转骨架', () => {
  it('take 序号递增，queued 可取消，succeeded 可选定', async () => {
    const created = await createProject({ title: '测试' }, 7)
    await addShot(created.projectId, { actionPrompt: 'x' }, 7)
    const shot = (await VideoShot.findAll({ where: { projectId: created.projectId } }))[0]
    const t1 = await createTake(shot.id, { modelKey: 'kling' })
    const t2 = await createTake(shot.id)
    expect(t1.takeNo).toBe(1)
    expect(t2.takeNo).toBe(2)

    const canceled = await transition(t1.id, 'cancel')
    expect(canceled.status).toBe('canceled')
    await expect(transition(canceled.id, 'select')).rejects.toMatchObject({ statusCode: 409 })

    const row = (await ShotTake.findOne({ where: { id: t2.id } })) as any
    await row.update({ status: 'succeeded' })
    const selected = await transition(t2.id, 'select')
    expect(selected.status).toBe('succeeded')

    const refreshedShot = (await VideoShot.findOne({ where: { id: shot.id } })) as any
    expect(refreshedShot.selectedTakeId).toBe(t2.id)
    expect((await ShotTake.findOne({ where: { id: t1.id } }))!.status).toBe('skipped')
    expect((await ShotTake.findOne({ where: { id: t2.id } }))!.status).toBe('succeeded')
  })

  it('非项目所有者不能创建、列出或流转 Take（B-5）', async () => {
    const created = await createProject({ title: '归属校验' }, 7)
    const shot = await addShot(created.projectId, { actionPrompt: 'x' }, 7)
    await expect(createTake(shot.id, {}, 8)).rejects.toMatchObject({ statusCode: 403 })
    const mine = await createTake(shot.id, {}, 7)
    await expect(transition(mine.id, 'cancel', 8)).rejects.toMatchObject({ statusCode: 403 })
    const canceled = await transition(mine.id, 'cancel', 7)
    expect(canceled.status).toBe('canceled')
  })
})
