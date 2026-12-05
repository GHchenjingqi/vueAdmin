#!/usr/bin/env node
/**
 * 把「四季合一」的日常服饰条目拆成春/夏/秋/冬四条独立提示词。
 * 只读 output/ 原文件，输出 *.new.csv / *.new.json，核对后再替换原文件。
 * 春季条目保留原始 id，确保线上已发布的 costumeKey 关联不失效。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'output')
const CSV_IN = path.join(OUT, 'chinese-costume-history.csv')
const JSON_IN = path.join(OUT, 'chinese-costume-prompts.json')
const CSV_OUT = path.join(OUT, 'chinese-costume-history.new.csv')
const JSON_OUT = path.join(OUT, 'chinese-costume-prompts.new.json')

const ZH_SEASONS = ['春季', '夏季', '秋季', '冬季']
const EN_SEASONS = ['spring', 'summer', 'autumn', 'winter']
const SEASON_KEYS = ['spring', 'summer', 'autumn', 'winter']
const SEASON_ZH = ['春', '夏', '秋', '冬']

function parseCsv(text) {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const header = lines[0].split(',')
  const rows = lines.slice(1).map((line) => {
    const cells = line.split(',')
    if (cells.length !== header.length) {
      throw new Error(`CSV 列数不一致：期望 ${header.length}，实际 ${cells.length} —— ${line}`)
    }
    return Object.fromEntries(header.map((key, i) => [key, cells[i].trim()]))
  })
  return { header, rows }
}

function splitZh(text, id) {
  const at = text.indexOf('，春季')
  if (at < 0) throw new Error(`${id} 中文提示词缺少「，春季」分界`)
  const parts = text.slice(at + 1).split('；')
  if (parts.length !== 4 || parts.some((part, i) => !part.startsWith(ZH_SEASONS[i]))) {
    throw new Error(`${id} 中文四季分段异常：${parts.join(' | ')}`)
  }
  const base = text
    .slice(0, at)
    .split('，')
    .filter((segment) => !ZH_SEASONS.some((season) => segment.startsWith(season)))
    .join('，')
  return { base, parts }
}

function splitEn(text, id) {
  const at = text.indexOf(', spring ')
  if (at < 0) throw new Error(`${id} 英文提示词缺少「, spring 」分界`)
  const parts = text.slice(at + 2).split('; ')
  if (parts.length !== 4 || parts.some((part, i) => !part.startsWith(EN_SEASONS[i]))) {
    throw new Error(`${id} 英文四季分段异常：${parts.join(' | ')}`)
  }
  const base = text
    .slice(0, at)
    .split(', ')
    .filter((segment) => !EN_SEASONS.some((season) => segment.startsWith(season)))
    .join(', ')
  return { base, parts }
}

function splitDetail(detail, id) {
  const at = detail.indexOf('【四季】')
  if (at < 0) throw new Error(`${id} 形制细节缺少【四季】标记`)
  const parts = detail.slice(at + '【四季】'.length).split('；')
  if (parts.length !== 4 || parts.some((part, i) => !part.startsWith(ZH_SEASONS[i]))) {
    throw new Error(`${id} 形制细节四季分段异常：${parts.join(' | ')}`)
  }
  const base = detail
    .slice(0, at)
    .split('，')
    .filter((segment) => !ZH_SEASONS.some((season) => segment.startsWith(season)))
    .join('，')
    .replace(/[，,]+$/, '')
  return { base: /[。；]$/.test(base) ? base : `${base}。`, parts }
}

const { header, rows } = parseCsv(fs.readFileSync(CSV_IN, 'utf8'))
const raw = JSON.parse(fs.readFileSync(JSON_IN, 'utf8'))
if (rows.length !== raw.entries.length) throw new Error('CSV 与 JSON 条目数不一致')

const expectedHeader = ['朝代', '年代', '性别', '场合', '代表形制', '形制细节', '配饰', '妆容发式']
if (header.join('|') !== expectedHeader.join('|')) throw new Error(`CSV 表头不符：${header.join(',')}`)

const newRows = []
const newEntries = []
let splitCount = 0

for (let i = 0; i < rows.length; i += 1) {
  const row = rows[i]
  const entry = raw.entries[i]
  if (!entry.seasonal) {
    newRows.push({ ...row, 季节: '' })
    newEntries.push({ ...entry, season: '' })
    continue
  }

  const zh = splitZh(entry.promptZh, entry.id)
  const en = splitEn(entry.promptEn, entry.id)
  const detail = splitDetail(row['形制细节'], entry.id)

  for (let k = 0; k < 4; k += 1) {
    newRows.push({
      ...row,
      形制细节: `${detail.base}【${ZH_SEASONS[k]}】${detail.parts[k].slice(ZH_SEASONS[k].length)}`,
      季节: SEASON_ZH[k],
    })
    newEntries.push({
      ...entry,
      id: k === 0 ? entry.id : `${entry.id}-${SEASON_KEYS[k]}`,
      season: SEASON_ZH[k],
      promptZh: `${zh.base}，${zh.parts[k]}`,
      promptEn: `${en.base}, ${en.parts[k]}`,
    })
  }
  splitCount += 1
}

const ids = newEntries.map((entry) => entry.id)
if (new Set(ids).size !== ids.length) throw new Error('拆分后出现重复 id')
const combos = (items) =>
  items.map((item) => `${item.era ?? item['朝代']}|${item.gender ?? item['性别']}|${item.scene ?? item['场合']}|${item.season ?? item['季节']}`).sort()
if (combos(newRows).join('\n') !== combos(newEntries).join('\n')) {
  throw new Error('CSV 与 JSON 的 朝代|性别|场合|季节 组合不一致')
}

const meta = {
  ...raw.meta,
  total: newEntries.length,
  dimensions: [...raw.meta.dimensions, '季节'],
  note: `每条含中英双语正向词、定向负面词（分中文/英文数组）、核心锚点、形制红线与年代区间。共 14 个时期；礼服/朝服/官服合并为「礼制服饰」，按祭祀/朝会/公务三场合分述形制差异。常服、平民装、闺阁装、侍女装、士绅便服等 ${splitCount} 组日常形制按春/夏/秋/冬拆成独立提示词，每条只描述一个季节，便于 AI 准确出图。共 ${newEntries.length} 条。`,
}
const next = { ...raw, meta, entries: newEntries }

const csvText = `\uFEFF${[...header, '季节'].join(',')}\n${newRows.map((row) => [...header, '季节'].map((key) => row[key] ?? '').join(',')).join('\n')}\n`
fs.writeFileSync(CSV_OUT, csvText, 'utf8')
fs.writeFileSync(JSON_OUT, `${JSON.stringify(next, null, 2)}\n`, 'utf8')

console.log(`[split-season-prompts] ${splitCount} 组四季条目拆为 ${splitCount * 4} 条，原 ${rows.length} 条 → ${newEntries.length} 条`)
console.log(`[split-season-prompts] 输出：${path.relative(ROOT, CSV_OUT)} / ${path.relative(ROOT, JSON_OUT)}`)
