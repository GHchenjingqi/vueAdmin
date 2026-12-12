/**
 * 词条数据懒加载入口（复审 B-4）
 *
 * costumes / styles / promptLibrary 三份静态数据合计约 641KB，
 * 之前被 promptComposer 与 shotTable 静态引用，打开项目工作台就会整包加载。
 * 改为动态 import：项目页首屏不再包含这三份数据，页面挂载后再按需取。
 */
import { ref } from 'vue'

type LexiconModules = {
  costumes: typeof import('@/data/costumes')
  styles: typeof import('@/data/styles')
  library: typeof import('@/data/promptLibrary')
}

let modules: LexiconModules | null = null
let pending: Promise<void> | null = null

/** 就绪信号：级联选项等 computed 依赖它，数据到位后自动重建 */
export const lexiconReady = ref(false)

/** 载入词条数据；重复调用复用同一个 Promise，失败后允许重试 */
export const loadLexicons = async (): Promise<void> => {
  if (modules) return
  if (pending) return pending
  pending = Promise.all([import('@/data/costumes'), import('@/data/styles'), import('@/data/promptLibrary')])
    .then(([costumes, styles, library]) => {
      modules = { costumes, styles, library }
      lexiconReady.value = true
    })
    .finally(() => {
      pending = null
    })
  return pending
}

/** 同步读取；未就绪时返回 null，调用方按「无词条」降级而不是抛错 */
export const lexicons = (): LexiconModules | null => modules
