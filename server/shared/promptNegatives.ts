/**
 * 提示词基底负向词的单一来源（C-1）
 *
 * 前端编排器（src/utils/promptComposer.ts）与服务端编译器（compilerV2）都从这里取，
 * 避免切到服务端编译后手部、光影等通用保护丢失，也避免现代元素负向词单边新增。
 *
 * 词条口径：前端原有 15 条 + 服务端原有 6 条独有项，去重后取并集。
 */

export const GENERIC_NEGATIVE_ZH: string[] = [
  // 通用畸形与画质
  '多余肢体',
  '手部畸形',
  '手指错乱',
  '面部崩坏',
  '五官扭曲',
  '穿模',
  '物体悬浮',
  '透视变形',
  '主体出框',
  '边缘扭曲',
  '画面杂乱',
  '重复错位',
  '低清晰度',
  '模糊噪点',
  '比例失调',
  // 服务端原有独有项
  '低画质',
  '模糊',
  '变形手部',
  '文字水印',
  '文本水印',
  '现代元素乱入',
]

export const GENERIC_NEGATIVE_EN: string[] = [
  'extra limbs',
  'deformed hands',
  'messed fingers',
  'broken face',
  'distorted features',
  'clipping',
  'floating objects',
  'perspective distortion',
  'subject out of frame',
  'warped edges',
  'cluttered frame',
  'misaligned repetition',
  'low resolution',
  'blur and noise',
  'disproportionate proportions',
  // 服务端原有独有项
  'low quality',
  'blurry',
  'watermark',
  'text',
  'modern elements',
]

/** 古风题材针对性负向词：已选朝代服饰且未出现现代词时追加 */
export const ANCIENT_NEGATIVE_ZH: string[] = ['现代服饰', '电子产品', '现代建筑', '塑料质感']
export const ANCIENT_NEGATIVE_EN: string[] = ['modern clothing', 'electronic devices', 'modern architecture', 'plastic texture']

/** 现代词启发式：主体 / 特殊要求 / 动作里出现这些词时视为现代题材 */
export const MODERN_HINTS: string[] = ['现代', '都市', '手机', '电脑', '汽车', '电子', '霓虹', '科幻', '机甲']

export const hasModernHint = (text: string): boolean => MODERN_HINTS.some((hint) => text.includes(hint))
