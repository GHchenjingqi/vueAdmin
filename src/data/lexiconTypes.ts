/**
 * 词条类型聚合（P5）
 * 纯 type 重导出，编译时会擦除，不会把三个静态数据包打进引用方的 bundle。
 */
export type { CostumePromptEntry, CostumeData, CostumeFormRow } from './costumes'
export type { StyleEntry, StyleData } from './styles'
export type { PromptLibraryEntry, PromptLibrary, PromptLibraryData } from './promptLibrary'
