<template>
  <section class="composer-card">
    <button type="button" class="composer-head" @click="toggle">
      <div class="composer-head-copy">
        <h2>{{ t('portal.composerTitle') }}</h2>
        <p>{{ t('portal.composerSubtitle') }}</p>
      </div>
      <span class="composer-toggle">{{ expanded ? t('portal.composerCollapse') : t('portal.composerExpand') }}</span>
    </button>

    <!-- 主体含 costumes / styles / promptLibrary 三份大数据，首次展开才异步加载；折叠后保留已填内容 -->
    <ComposerBody v-if="mountedOnce" v-show="expanded" />
  </section>
</template>

<script setup lang="ts">
/**
 * 编排器外壳。
 *
 * 性能约束：costumes（约 436KB）、styles（约 100KB）、promptLibrary（约 170KB）
 * 只在用户展开编排器时才加载，避免随门户首页进入首屏。
 * 因此这里只保留折叠区与标题，主体交由 PromptComposerBody.vue 异步提供。
 */
import { defineAsyncComponent, ref } from 'vue'
import { useI18n } from '@/i18n'

const { t } = useI18n()

const ComposerBody = defineAsyncComponent(() => import('./PromptComposerBody.vue'))

const expanded = ref(false)
const mountedOnce = ref(false)

const toggle = (): void => {
  expanded.value = !expanded.value
  if (expanded.value) mountedOnce.value = true
}
</script>

<style scoped>
.composer-card {
  margin-bottom: 16px;
  background: var(--card-bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
}
.composer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 16px 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
}
.composer-head-copy h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}
.composer-head-copy p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.composer-toggle {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--brand);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-pill);
  padding: 5px 14px;
  background: var(--card-bg);
}
</style>
