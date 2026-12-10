/**
 * 词条接口（P5 词条上云）
 *
 * 服务端路由见 server/modules/lexicon/routes/index.ts，挂载于 /api/v1 根级：
 * GET /lexicons、/lexicons/:key/entries、/costumes、/styles。
 * 当前线上 prompt-cloud 未实现这些接口，前端加载器会静默回退到静态数据包。
 */
import request from '@/utils/request'
import type { ApiResponse } from '@/types/response'
import type { CostumePromptEntry, StyleEntry, PromptLibraryEntry } from '@/data/lexiconTypes'

export interface LexiconMeta {
  id: string
  name: string
  file: string | null
  dimensions: string[]
  usage: string[]
  entryCount: number
  sourceType: 'library' | 'style' | 'costume'
}

export interface EntryPage<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

export async function fetchLexicons(): Promise<LexiconMeta[]> {
  const res = await request.get<LexiconMeta[]>('/lexicons')
  return res.data
}

export async function fetchEntries(
  key: string,
  params: { dimension?: string; keyword?: string; page?: number; pageSize?: number } = {},
): Promise<EntryPage<PromptLibraryEntry> & { library: LexiconMeta }> {
  const res = await request.get<any>(`/lexicons/${encodeURIComponent(key)}/entries`, { params })
  return res.data
}

export async function fetchCostumes(
  params: { era?: string; gender?: string; scene?: string; season?: string; keyword?: string; pageSize?: number } = {},
): Promise<EntryPage<CostumePromptEntry>> {
  const res = await request.get<EntryPage<CostumePromptEntry>>('/costumes', { params })
  return res.data
}

export async function fetchStyles(params: { category?: string; keyword?: string; pageSize?: number } = {}): Promise<EntryPage<StyleEntry>> {
  const res = await request.get<EntryPage<StyleEntry>>('/styles', { params })
  return res.data
}

/** 把 ApiResponse 类型导出，便于加载器做类型收窄 */
export type { ApiResponse }
