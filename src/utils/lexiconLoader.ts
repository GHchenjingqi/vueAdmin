/**
 * 词条数据加载器（P5）：接口优先 + 本地缓存 + 静态兜底。
 *
 * 设计取舍：
 * - 线上当前仍是 prompt-cloud（无 /lexicons 等接口），直接删静态包会导致三个词条库页面崩溃。
 * - 因此 REMOTE_ENABLED 默认 false，页面数据行为完全不变；P6 切换到 MySQL 版后把它改为 true，
 *   再删除 src/data 三个静态包的运行时引用，即可兑现首屏减约 400KB 的目标。
 * - 远程失败（404/网络错误）静默回退静态数据，不弹错误提示，保证线上体验。
 *
 * 缓存：localStorage + TTL 24h，key 带版本号，避免旧数据结构污染。
 */
import { costumeData, type CostumePromptEntry } from '@/data/costumes'
import { styleData, type StyleEntry } from '@/data/styles'
import { promptLibraryData, type PromptLibraryEntry } from '@/data/promptLibrary'
import { fetchCostumes, fetchStyles, fetchEntries } from '@/api/lexicon'

/** P6 切换后改为 true，前端才走服务端接口；当前保持 false 确保线上不崩 */
export const REMOTE_ENABLED = false

const CACHE_PREFIX = 'portal-lexicon-v1-'
const TTL_MS = 24 * 60 * 60 * 1000

interface CacheEnvelope<T> {
  cachedAt: number
  data: T
}

function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return null
    const env = JSON.parse(raw) as CacheEnvelope<T>
    if (Date.now() - env.cachedAt > TTL_MS) {
      localStorage.removeItem(CACHE_PREFIX + key)
      return null
    }
    return env.data
  } catch {
    return null
  }
}

function writeCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ cachedAt: Date.now(), data }))
  } catch {
    // 存储不可用（隐私模式/超额）忽略，不影响主流程
  }
}

/** 服饰词条：远程优先，缓存次之，静态兜底 */
export async function loadCostumes(): Promise<CostumePromptEntry[]> {
  if (REMOTE_ENABLED) {
    const cached = readCache<CostumePromptEntry[]>('costumes')
    if (cached) return cached
    try {
      const page = await fetchCostumes({ pageSize: 500 })
      writeCache('costumes', page.list)
      return page.list
    } catch {
      // 静默回退
    }
  }
  return costumeData.prompts
}

/** 风格词条：远程优先，缓存次之，静态兜底 */
export async function loadStyles(): Promise<StyleEntry[]> {
  if (REMOTE_ENABLED) {
    const cached = readCache<StyleEntry[]>('styles')
    if (cached) return cached
    try {
      const page = await fetchStyles({ pageSize: 500 })
      writeCache('styles', page.list)
      return page.list
    } catch {
      // 静默回退
    }
  }
  return styleData.styles
}

/** 素材库词条：远程优先，缓存次之，静态兜底 */
export async function loadLibraryEntries(libraryId: string): Promise<PromptLibraryEntry[]> {
  if (REMOTE_ENABLED) {
    const cached = readCache<PromptLibraryEntry[]>('lib-' + libraryId)
    if (cached) return cached
    try {
      const page = await fetchEntries(libraryId, { pageSize: 500 })
      writeCache('lib-' + libraryId, page.list)
      return page.list
    } catch {
      // 静默回退
    }
  }
  return promptLibraryData.libraries.find((lib) => lib.id === libraryId)?.entries ?? []
}

/** 清除词条缓存（P6 切换或数据更新时手动调用） */
export function clearLexiconCache(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(CACHE_PREFIX)) keys.push(key)
    }
    keys.forEach((key) => localStorage.removeItem(key))
  } catch {
    // 忽略
  }
}

/** 静态包字节数（用于验证 P6 后删除收益），仅诊断用 */
export const STATIC_PACK_BYTES = {
  costumes: 522 * 1024,
  styles: 103 * 1024,
  promptLibrary: 170 * 1024,
  total: (522 + 103 + 170) * 1024,
}
