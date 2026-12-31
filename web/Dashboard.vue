<script setup lang="ts">
import { ref, computed, watch } from "vue";
const props = defineProps<{ sessions: any[] }>();
const emit = defineEmits(["close", "go"]);
const days = ref(0),
  project = ref(""),
  rates = ref(JSON.parse(localStorage.getItem("monitor-rates") || "{}"));
watch(rates, (r) => localStorage.setItem("monitor-rates", JSON.stringify(r)), {
  deep: true,
});
const selected = computed(() =>
  props.sessions.filter(
    (s) =>
      (!project.value || s.cwd === project.value) &&
      (!days.value ||
        +new Date(s.time) >=
          new Date().setHours(0, 0, 0, 0) - (days.value - 1) * 86400000),
  ),
);
const fmt = (n) => (n == null ? "—" : n.toLocaleString("en-US"));
function sum(a, k) {
  return a.some((x) => x[k] != null)
    ? a.reduce((n, x) => n + (x[k] || 0), 0)
    : null;
}
const models = computed(() =>
  Object.entries(
    Object.groupBy(
      selected.value.flatMap((s) => s.usage?.models || []),
      (m) => m.model || "未知",
    ),
  )
    .map(([name, a]) => ({
      name,
      input: sum(a, "inputTokens"),
      output: sum(a, "outputTokens"),
      read: sum(a, "cachedReadTokens"),
      total: sum(a, "totalTokens"),
    }))
    .sort((a, b) => b.total - a.total),
);
function cost(m) {
  const p = ["输入", "输出", "缓存读取"].map(
    (k) => rates.value[m.name + " " + k],
  );
  if (
    p.slice(0, m.read ? 3 : 2).some((v) => v == null || v === "" || v < 0) ||
    m.input == null ||
    m.output == null
  )
    return "未定价";
  return (
    "$" +
    (
      ((m.input - (m.read || 0)) * p[0] +
        m.output * p[1] +
        (m.read || 0) * (p[2] || 0)) /
      1e6
    ).toFixed(4)
  );
}
</script>
<template>
  <div class="overlay" @click.self="emit('close')">
    <section class="dashboard" role="dialog" aria-label="用量统计">
      <header>
        <b>用量统计</b
        ><button class="right" @click="emit('close')">关闭 ×</button>
      </header>
      <div class="filters">
        <select v-model="days">
          <option v-for="n in [0, 1, 7, 30]" :value="n">
            {{ n === 0 ? "全部日期" : n === 1 ? "今天" : "近 " + n + " 天" }}
          </option>
        </select>
        <select v-model="project">
          <option value="">所有项目</option>
          <option v-for="p in new Set(sessions.map((s) => s.cwd))" :value="p">
            {{ p }}
          </option>
        </select>
      </div>
      <div class="totals">
        <div
          v-for="[k, v] in [
            [
              '累计 Tokens',
              sum(
                selected.map((s) => s.usage || {}),
                'totalTokens',
              ),
            ],
            ['会话', selected.length],
            ['工具调用', sum(selected, 'tools')],
            ['异常事件', sum(selected, 'failures')],
          ]"
        >
          <small>{{ k }}</small>{{ fmt(v) }}
        </div>
      </div>
      <small
        >按会话最后活动日筛选，统计整场用量。{{
          selected.filter((s) => s.usage?.totalTokens == null).length
        }}
        个会话缺少用量，已从 Token 汇总排除。</small
      >
      <div class="wide">
        <table>
          <thead>
            <tr>
              <th>模型</th>
              <th>输入</th>
              <th>输出</th>
              <th>缓存读</th>
              <th>总 Token</th>
              <th>费用估算</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in models">
              <td>{{ m.name }}</td>
              <td>{{ fmt(m.input) }}</td>
              <td>{{ fmt(m.output) }}</td>
              <td>{{ fmt(m.read) }}</td>
              <td>{{ fmt(m.total) }}</td>
              <td>{{ cost(m) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details>
        <summary>设置单价 · 美元 / 百万 Token</summary>
        <small
          >缓存读取从输入中扣除后单独计价，其他输入按普通单价。未提供缓存量时按全部输入计价。仅作估算。</small
        >
        <div v-for="m in models" class="prices">
          {{ m.name
          }}<input
            v-for="k in ['输入', '输出', '缓存读取']"
            :placeholder="k"
            type="number"
            min="0"
            step="any"
            v-model.number="rates[m.name + ' ' + k]"
          />
        </div>
      </details>
      <h4>会话用量排行</h4>
      <button
        class="rank"
        v-for="s in [...selected].sort(
          (a, b) => (b.usage?.totalTokens || 0) - (a.usage?.totalTokens || 0),
        )"
        @click="emit('go', s.id)"
      >
        <span>{{ s.cwd.split(/[\\/]/).pop() }} · {{ s.title }}</span
        ><b class="right">{{ fmt(s.usage?.totalTokens) }}</b>
      </button>
    </section>
  </div>
</template>
<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  background: #0009;
}
.dashboard {
  background: #1d1e21;
  border: 1px solid #404047;
  border-radius: 14px;
  padding: 0 22px 20px;
  width: min(850px, 96vw);
  max-height: 90dvh;
  overflow: auto;
  font-variant-numeric: tabular-nums;
}
.filters,
.totals,
.prices {
  display: flex;
  gap: 12px;
  margin: 14px 0;
}
.totals {
  flex-wrap: wrap;
}
.totals div {
  flex: 1;
  font-size: 21px;
  color: #d4c7ff;
}
.wide {
  overflow: auto;
}
table {
  width: 100%;
  text-align: right;
  white-space: nowrap;
  margin: 14px 0;
  border-collapse: collapse;
}
th,
td {
  padding: 8px;
  border-bottom: 1px solid #38393d;
}
th {
  color: #aaa;
  font-weight: 400;
}
td:first-child,
th:first-child {
  text-align: left;
}
.prices input,
select {
  background: #303138;
  padding: 6px;
  border-radius: 6px;
  max-width: 100%;
}
.prices input {
  width: 20%;
}
.rank {
  width: 100%;
}
.rank span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.rank b {
  color: #c8baf7;
}
</style>
