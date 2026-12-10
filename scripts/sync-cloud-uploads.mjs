#!/usr/bin/env node
/**
 * P6：补齐 prompt-cloud/uploads 的实体文件缺口。
 *
 * sync:cloud-data 只同步 db.json，不同步 uploads 实体文件。线上静态资源带
 * sharecode 可访问，本脚本按 uploads 清单逐项检查本地文件：
 *   - 已存在且大小一致：跳过
 *   - 缺失或大小不一致：下载到 .tmp 后校验，校验通过才原子替换
 *   - 绝不删除本地已有文件，也不修改 db.json
 *
 * 用法：
 *   node scripts/sync-cloud-uploads.mjs [--dry-run] [--concurrency 4]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DB_FILE = path.join(ROOT, 'prompt-cloud', 'data', 'db.json')
const UPLOADS_DIR = path.join(ROOT, 'prompt-cloud', 'uploads')
const BASE = (process.env.PROMPT_CLOUD_BASE || 'https://wbapp-uhw9k2iknkfd9ig4eowrnu.app.workbuddy.host').replace(/\/$/, '')
const SHARECODE = 'RZIJYISE44'

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const concurrencyArg = argv.indexOf('--concurrency')
const concurrency = Math.max(1, Math.min(16, Number(concurrencyArg > -1 ? argv[concurrencyArg + 1] : 4) || 4))

function fail(message) {
  console.error(`[sync-uploads] ${message}`)
  process.exit(1)
}

async function downloadOne(item) {
  const fileName = path.basename(String(item.filePath || ''))
  if (!fileName || fileName !== String(item.filePath || '')) {
    return { item, status: 'skip', reason: 'filePath 含目录或不合法' }
  }
  const target = path.join(UPLOADS_DIR, fileName)
  const expectedSize = Number(item.size) || 0
  if (fs.existsSync(target)) {
    const actualSize = fs.statSync(target).size
    if (expectedSize && actualSize === expectedSize) return { item, status: 'exists' }
    if (!dryRun) fs.renameSync(target, `${target}.mismatch-${Date.now()}`)
  }
  if (dryRun) return { item, status: 'missing' }

  const url = `${BASE}${String(item.url || `/uploads/${fileName}`)}?sharecode=${SHARECODE}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`)
  const buffer = Buffer.from(await res.arrayBuffer())
  if (expectedSize && buffer.length !== expectedSize) {
    throw new Error(`文件大小不符：期望 ${expectedSize}，实际 ${buffer.length}（${fileName}）`)
  }
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}`
  fs.writeFileSync(tmp, buffer)
  fs.renameSync(tmp, target)
  return { item, status: 'downloaded', size: buffer.length }
}

async function main() {
  if (!fs.existsSync(DB_FILE)) fail(`找不到 ${DB_FILE}，请先执行 npm run sync:cloud-data`)
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
  if (!Array.isArray(db.uploads)) fail('db.json 缺少 uploads 数组')
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })

  const queue = db.uploads.slice()
  const results = []
  let cursor = 0
  const worker = async () => {
    while (cursor < queue.length) {
      const item = queue[cursor++]
      try {
        results.push(await downloadOne(item))
      } catch (err) {
        results.push({ item, status: 'failed', reason: err.message })
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))

  const summary = results.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1
    return acc
  }, {})
  console.log(`[sync-uploads] 清单=${db.uploads.length}，结果=${JSON.stringify(summary)}`)
  const failed = results.filter((item) => item.status === 'failed')
  for (const item of failed.slice(0, 20)) console.error(`  FAILED ${item.item.filePath}: ${item.reason}`)
  if (dryRun) console.log('[sync-uploads] DRY-RUN 完成，未写入文件')
  if (failed.length) process.exitCode = 1
}

main().catch((err) => fail(err.stack || err.message))
