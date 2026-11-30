#!/usr/bin/env node
/**
 * 把 output/ai-style-prompts.json 转换为前端静态数据模块 src/data/styles.ts。
 * 源文件由 AI文生图风格提示词合并与分析.xlsx 的「合并明细」导出，构建脚本只读不写源。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const SOURCE = path.join(ROOT, 'output', 'ai-style-prompts.json')
const TARGET = path.join(ROOT, 'src', 'data', 'styles.ts')

const raw = JSON.parse(fs.readFileSync(SOURCE, 'utf8'))
if (!Array.isArray(raw.styles) || !raw.styles.length) throw new Error('源文件缺少 styles 数据')
const required = ['promptZh', 'promptEn', 'composition', 'negative']
for (const item of raw.styles) {
  for (const field of required) {
    if (!item[field]) throw new Error(`${item.id} 缺少 ${field}`)
  }
}

const categories = raw.categories ?? [...new Set(raw.styles.map((s) => s.category))]
const sources = raw.sources ?? [...new Set(raw.styles.map((s) => s.source))]

const styles = raw.styles.map((item) => ({
  id: item.id,
  source: item.source,
  category: item.category,
  styleName: item.styleName,
  feature: item.feature,
  promptZh: item.promptZh,
  promptEn: item.promptEn,
  composition: item.composition,
  negative: item.negative,
  feasibility: item.feasibility,
  issue: item.issue,
  optimization: item.optimization,
}))

const content = `// 本文件由 scripts/build-style-data.mjs 从 output/ai-style-prompts.json 自动生成，请勿手动修改。
export interface StyleEntry {
  id: string
  source: string
  category: string
  styleName: string
  feature: string
  promptZh: string
  promptEn: string
  composition: string
  negative: string
  feasibility: string
  issue: string
  optimization: string
}

export interface StyleData {
  meta: { title: string; source: string; total: number; categories: number; note: string }
  categories: string[]
  sources: string[]
  styles: StyleEntry[]
}

export const styleData: StyleData = ${JSON.stringify(
  {
    meta: raw.meta,
    categories,
    sources,
    styles,
  },
  null,
  2,
)}
`

fs.mkdirSync(path.dirname(TARGET), { recursive: true })
fs.writeFileSync(TARGET, content, 'utf8')
console.log(`[build-style-data] 已生成 ${path.relative(ROOT, TARGET)}：${styles.length} 条风格 / ${categories.length} 个分类`)
