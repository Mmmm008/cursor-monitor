<script setup lang="ts">
import { ref } from "vue";
import { Cpu, Coins } from "lucide-vue-next";
defineProps<{ usage: any; turn?: number }>();
const fmt = (n?: number) => (n == null ? "—" : n.toLocaleString("en-US"));
const open = ref(false),
  up = ref(false);
function show(e: Event) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  up.value = rect.top > innerHeight / 2;
  open.value = true;
}
</script>
<template>
  <div class="usage" :class="{ per: turn }">
    <div
      class="anchor"
      @mouseenter="show"
      @mouseleave="open = false"
      @focusout="open = false"
      @keydown.esc="open = false"
    >
      <button type="button" @focus="show" @click="show" :aria-expanded="open">
        <span>{{ turn ? "第 " + turn + " 轮" : "整个会话" }}</span>
        <Cpu /><strong
          >{{ usage?.model || "模型未记录"
          }}<template v-if="usage?.models?.length > 1">
            等 {{ usage.models.length }} 个模型</template
          ></strong
        >
        <Coins /><span>{{
          usage?.totalTokens == null
            ? "暂无用量"
            : fmt(usage.totalTokens) + " Tokens"
        }}</span>
      </button>
      <div v-if="open" class="popup" :class="{ up }" role="tooltip">
        <b>{{ turn ? "第 " + turn + " 轮用量" : "会话总用量" }}</b>
        <template v-if="usage?.totalTokens != null">
          <div class="metrics">
            <div
              v-for="[key, label] in [
                ['inputTokens', '输入'],
                ['outputTokens', '输出'],
                ['cachedReadTokens', '缓存读取'],
                ['cacheCreationTokens', '缓存写入'],
                ['reasoningTokens', '推理'],
                ['modelCalls', '模型调用'],
              ]"
            >
              <small>{{ label }}</small>{{ fmt(usage[key]) }}
            </div>
          </div>
          <table v-if="!turn">
            <thead>
              <tr>
                <th>模型 / 轮次</th>
                <th>输入</th>
                <th>输出</th>
                <th>总 Token</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in [...usage.models, ...usage.turns]">
                <td>
                  {{
                    r.turnNumber != null ? "第 " + r.turnNumber + " 轮 · " : ""
                  }}{{ r.model || "未知" }}
                </td>
                <td>{{ fmt(r.inputTokens) }}</td>
                <td>{{ fmt(r.outputTokens) }}</td>
                <td>{{ fmt(r.totalTokens) }}</td>
              </tr>
            </tbody>
          </table>
          <small
            >缓存与推理不重复累加。{{
              turn ? "" : "回放期间显示整个会话的累计用量。"
            }}</small
          > </template
        ><small v-else>CLI 暂未提供对应用量。</small>
      </div>
    </div>
  </div>
</template>
<style scoped>
.usage {
  display: flex;
  justify-content: center;
  margin: -12px 0 17px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #bcbec7;
}
.per {
  justify-content: flex-start;
  margin: 6px 0 22px;
  border-top: 1px solid #303136;
  padding-top: 6px;
}
.anchor {
  position: relative;
  max-width: 100%;
}
button {
  gap: 6px;
  flex-wrap: wrap;
  white-space: normal;
}
button span:first-child {
  color: #9ea1ab;
  margin-right: 4px;
}
strong {
  color: #cabdfa;
  font-weight: 500;
  margin-right: 7px;
}
svg {
  width: 13px;
  height: 13px;
}
.popup {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  width: min(490px, calc(100vw - 40px), calc(100vw - 365px));
  background: #242529;
  border: 1px solid #47484e;
  box-shadow: 0 12px 32px #0007;
  padding: 14px;
  border-radius: 10px;
  z-index: 5;
  max-height: calc(50dvh - 94px);
  overflow: auto;
  color: #ececf0;
}
.per .popup {
  left: 0;
  transform: none;
  max-width: 355px;
}
.up {
  top: auto;
  bottom: 100%;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  padding: 10px 0;
  font-size: 14px;
}
table {
  width: 100%;
  text-align: right;
  border-collapse: collapse;
  margin-bottom: 9px;
}
th,
td {
  padding: 5px;
  border-top: 1px solid #393a40;
}
th {
  color: #aaa;
  font-weight: 400;
}
td:first-child,
th:first-child {
  text-align: left;
}
@media (max-width: 760px) {
  .popup {
    width: calc(100vw - 32px);
  }
}
</style>
