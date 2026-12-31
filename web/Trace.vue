<script setup lang="ts">
import { computed } from "vue";
const props = defineProps<{ info: any }>();
const tree = computed(() => {
  const rest = new Set<any>(props.info.agents),
    result: any[] = [];
  function visit(parent, depth) {
    for (const a of [...rest])
      if (rest.has(a) && a.parent === parent) {
        rest.delete(a);
        result.push({ ...a, depth });
        visit(a.id, depth + 1);
      }
  }
  visit(undefined, 0);
  for (const a of rest) visit(a.parent, 0);
  return result;
});
</script>
<template>
  <details v-if="info" class="trace">
    <summary>
      执行详情 ›　{{ info.effort ? "推理强度 " + info.effort + " · " : ""
      }}{{ info.tools }} 次工具调用 · {{ info.skills.length }} 个技能 ·
      {{ info.agents.length }} 个子 Agent · {{ info.events.length }} 条事件
    </summary>
    <div class="body">
      <small>识别到的技能文件 / 脚本</small
      >{{ info.skills.join(" · ") || "无记录" }}
      <h4>子 Agent 调用树</h4>
      <small v-if="!tree.length">无子 Agent 记录</small>
      <details
        v-for="a in tree"
        :style="{ marginLeft: Math.min(a.depth, 8) * 16 + 'px' }"
      >
        <summary>└ {{ a.name }} · 第 {{ a.turn }} 轮 · {{ a.status }}</summary>
        <pre
          >{{ a.task }}
{{ a.summary }}
{{ a.call }}</pre>
      </details>
      <h4>压缩与异常</h4>
      <small v-if="!info.events.length">无记录</small>
      <div v-for="e in info.events">
        <small
          >{{ new Date(e.time).toLocaleTimeString() }} · 第 {{ e.turn }} 轮
          <span :class="{ red: e.fail }">{{ e.label }}</span> {{ e.detail }}
          {{ e.tokens != null ? e.tokens + " Tokens" : "" }}</small
        >
      </div>
    </div>
  </details>
</template>
<style scoped>
.trace {
  margin-bottom: 12px;
}
.trace summary {
  font-size: 12px;
  white-space: normal;
  color: #b7b8c0;
}
</style>
