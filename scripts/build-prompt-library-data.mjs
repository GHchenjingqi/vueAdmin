#!/usr/bin/env node
/**
 * 把 output/prompt-library.json 转换为前端静态数据模块 src/data/promptLibrary.ts。
 * 源文件由 ttt 目录 5 个「AI文生图提示词大全」xlsx 导出，构建脚本只读不写源。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const SOURCE = path.join(ROOT, 'output', 'prompt-library.json')
const TARGET = path.join(ROOT, 'src', 'data', 'promptLibrary.ts')

const raw = JSON.parse(fs.readFileSync(SOURCE, 'utf8'))
if (!Array.isArray(raw.libraries) || !raw.libraries.length) throw new Error('源文件缺少 libraries 数据')

const required = ['item', 'feature', 'promptZh', 'promptEn', 'negative']
for (const lib of raw.libraries) {
  for (const item of lib.entries) {
    for (const field of required) {
      if (!item[field]) throw new Error(`${lib.id} 序号 ${item.no} 缺少 ${field}`)
    }
  }
}

const libraries = raw.libraries.map((lib) => ({
  id: lib.id,
  name: lib.name,
  file: lib.file,
  dimensions: lib.dimensions,
  entries: lib.entries.map((item) => ({
    no: item.no,
    dimension: item.dimension,
    item: item.item,
    feature: item.feature,
    promptZh: item.promptZh,
    promptEn: item.promptEn,
    pairing: item.pairing,
    negative: item.negative,
    fix: item.fix ?? '',
    videoOnly: Boolean(item.videoOnly),
  })),
  usage: lib.usage,
}))

const content = `// 本文件由 scripts/build-prompt-library-data.mjs 从 output/prompt-library.json 自动生成，请勿手动修改。
export interface PromptLibraryEntry {
  no: number
  dimension: string
  item: string
  feature: string
  promptZh: string
  promptEn: string
  pairing: string
  negative: string
  fix: string
  videoOnly: boolean
}

export interface PromptLibrary {
  id: string
  name: string
  file: string
  dimensions: string[]
  entries: PromptLibraryEntry[]
  usage: string[]
}

export interface PromptLibraryData {
  meta: { title: string; source: string; total: number; libraries: number; librariesMeta: { id: string; name: string; total: number }[] }
  libraries: PromptLibrary[]
}

export const promptLibraryData: PromptLibraryData = ${JSON.stringify({ meta: raw.meta, libraries }, null, 2)}
`

fs.mkdirSync(path.dirname(TARGET), { recursive: true })
fs.writeFileSync(TARGET, content, 'utf8')
const total = libraries.reduce((sum, l) => sum + l.entries.length, 0)
console.log(`[build-prompt-library-data] 已生成 ${path.relative(ROOT, TARGET)}：${libraries.length} 个素材库 / ${total} 条`)
