/**
 * P5 词条导入脚本：把前端静态数据包（ts 字面量）导出为服务端可用的 JSON。
 *
 * 产物（output/lexicons/）：
 *   prompt-lexicons.json  词条库定义（5 素材库 + style + costume）
 *   lexicon-entries.json  素材库词条 318 条
 *   costume-entries.json  服饰词条 262 条
 *   style-entries.json    风格词条 148 条
 *   import-report.json    条数与校验报告
 *
 * 只读前端源码与 output 目录，不写数据库；真实入库由 P6 用 seeder/迁移执行。
 * 用法：node scripts/import-lexicons.mjs [--out <dir>]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const __filename = fileURLToPath(import.meta.url)
const ROOT = resolve(dirname(__filename), '..')
const require = createRequire(import.meta.url)
const esbuild = require(resolve(ROOT, 'server/node_modules/esbuild'))

const argOut = process.argv.indexOf('--out')
const OUT_DIR = argOut > -1 ? resolve(process.argv[argOut + 1]) : resolve(ROOT, 'output/lexicons')

/** 用 esbuild 把 ts 字面量模块转译为 esm 数据 URL 后 import，拿到真实导出对象 */
async function loadTsData(relPath, exportName) {
  const src = readFileSync(resolve(ROOT, relPath), 'utf8')
  const result = await esbuild.transform(src, { loader: 'ts', format: 'esm', target: 'es2022' })
  const dataUrl = 'data:text/javascript;base64,' + Buffer.from(result.code).toString('base64')
  const mod = await import(dataUrl)
  if (!mod[exportName]) throw new Error(`${relPath} 未导出 ${exportName}`)
  return mod[exportName]
}

function write(name, data) {
  const file = resolve(OUT_DIR, name)
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
  console.log('WROTE', name, Array.isArray(data) ? data.length + ' rows' : 'object', (Buffer.byteLength(JSON.stringify(data)) / 1024).toFixed(1) + 'KB')
}

async function main() {
  if (!existsSync(resolve(ROOT, 'server/node_modules/esbuild'))) {
    throw new Error('缺少 server/node_modules/esbuild，无法转译静态数据')
  }
  const libraryData = await loadTsData('src/data/promptLibrary.ts', 'promptLibraryData')
  const costumeData = await loadTsData('src/data/costumes.ts', 'costumeData')
  const styleData = await loadTsData('src/data/styles.ts', 'styleData')

  mkdirSync(OUT_DIR, { recursive: true })

  // 1) 词条库定义：素材库原样 + 两个虚拟库（style / costume）供统一枚举
  const lexicons = [
    ...libraryData.libraries.map((lib) => ({
      id: lib.id,
      name: lib.name,
      file: lib.file,
      dimensions: lib.dimensions,
      usage: lib.usage,
      entryCount: lib.entries.length,
      sourceType: 'library',
    })),
    {
      id: 'style',
      name: styleData.meta.title,
      file: 'src/data/styles.ts',
      dimensions: styleData.categories,
      usage: [styleData.meta.note],
      entryCount: styleData.styles.length,
      sourceType: 'style',
    },
    {
      id: 'costume',
      name: costumeData.meta.title,
      file: 'src/data/costumes.ts',
      dimensions: costumeData.meta.dimensions,
      usage: [costumeData.meta.note],
      entryCount: costumeData.prompts.length,
      sourceType: 'costume',
    },
  ]

  // 2) 素材库词条明细（318）
  const lexiconEntries = libraryData.libraries.flatMap((lib) =>
    lib.entries.map((entry) => ({
      libraryId: lib.id,
      no: entry.no,
      dimension: entry.dimension,
      item: entry.item,
      feature: entry.feature,
      promptZh: entry.promptZh,
      promptEn: entry.promptEn,
      pairing: entry.pairing,
      negative: entry.negative,
      fix: entry.fix,
      videoOnly: entry.videoOnly ? 1 : 0,
    })),
  )

  // 3) 服饰词条（262）：字段不裁剪
  const costumeEntries = costumeData.prompts.map((entry) => ({
    id: entry.id,
    slug: entry.slug,
    era: entry.era,
    years: entry.years,
    gender: entry.gender,
    group: entry.group,
    scene: entry.scene,
    style: entry.style,
    form: entry.form,
    promptZh: entry.promptZh,
    promptEn: entry.promptEn,
    negativeZh: entry.negativeZh,
    negativeEn: entry.negativeEn,
    anchors: entry.anchors,
    avoid: entry.avoid,
    seasonal: entry.seasonal ? 1 : 0,
    season: entry.season,
  }))

  // 4) 风格词条（148）：字段不裁剪
  const styleEntries = styleData.styles.map((entry) => ({ ...entry }))

  write('prompt-lexicons.json', lexicons)
  write('lexicon-entries.json', lexiconEntries)
  write('costume-entries.json', costumeEntries)
  write('style-entries.json', styleEntries)

  // 校验报告：条数须与源 meta 一致
  const report = {
    generatedAt: new Date().toISOString(),
    source: {
      libraryTotal: libraryData.meta.total,
      costumeTotal: costumeData.meta.total,
      styleTotal: styleData.meta.total,
    },
    imported: {
      lexicons: lexicons.length,
      lexiconEntries: lexiconEntries.length,
      costumeEntries: costumeEntries.length,
      styleEntries: styleEntries.length,
    },
    checks: {
      lexiconEntriesMatch: lexiconEntries.length === libraryData.meta.total,
      costumeEntriesMatch: costumeEntries.length === costumeData.meta.total,
      styleEntriesMatch: styleEntries.length === styleData.meta.total,
      uniqueCostumeIds: new Set(costumeEntries.map((e) => e.id)).size === costumeEntries.length,
      uniqueStyleIds: new Set(styleEntries.map((e) => e.id)).size === styleEntries.length,
      lexiconLibraryIdsValid: lexiconEntries.every((e) => lexicons.some((l) => l.id === e.libraryId)),
    },
  }
  write('import-report.json', report)

  const failed = Object.entries(report.checks).filter(([, ok]) => !ok)
  if (failed.length) {
    console.error('IMPORT_CHECK_FAILED', failed.map(([k]) => k).join(','))
    process.exitCode = 1
  } else {
    console.log('IMPORT_OK all checks passed')
  }
}

main().catch((err) => {
  console.error('IMPORT_ERROR', err.message)
  process.exitCode = 1
})
