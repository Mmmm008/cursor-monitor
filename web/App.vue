<script setup lang="ts">
import { ref, computed, nextTick, watch } from "vue";
import {
  Box,
  PanelLeft,
  Folder,
  Search,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  ArrowDown,
  Terminal,
  FileCode2,
  FilePenLine,
  ChevronRight,
  Check,
  X,
  LoaderCircle,
  MessageSquare,
  Copy,
  Radio,
} from "lucide-vue-next";
import Dashboard from "./Dashboard.vue";
import Trace from "./Trace.vue";
import IdeSwitch from "./IdeSwitch.vue";
import Usage from "./Usage.vue";
import { marked } from "marked";
import DOMPurify from "dompurify";
const info = ref<any>(),
  dashboard = ref(false),
  tags = ref(JSON.parse(localStorage.getItem("monitor-tags") || "{}"));
function saveTags(e) {
  tags.value[id.value] = e.target.value.trim();
  localStorage.setItem("monitor-tags", JSON.stringify(tags.value));
}
function download() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            session: current.value,
            tags: tags.value[id.value],
            rows: rows.value,
            info: info.value,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  link.download = id.value + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
const usage = ref<any>();
const sessions = ref<any[]>([]),
  id = ref(location.hash.slice(1)),
  rows = ref<any[]>([]),
  transcript = ref(false),
  online = ref(false),
  query = ref(""),
  side = ref(innerWidth > 760),
  view = ref("对话"),
  limit = ref(-1),
  playing = ref(false),
  speed = ref(1),
  pane = ref(),
  bottom = ref(true),
  error = ref(""),
  copied = ref("");
const base = (s = "") => s.split(/[\\/]/).pop();
const clock = (s: string) => new Date(s).toTimeString().slice(0, 8);
const date = (s: string) =>
  new Date(s).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });
const current = computed(() => sessions.value.find((x) => x.id === id.value));
const groups = computed(() =>
  Object.groupBy(
    sessions.value.filter((s) =>
      (s.title + s.cwd + s.id + (tags.value[s.id] || ""))
        .toLowerCase()
        .includes(query.value.toLowerCase()),
    ),
    (s) => s.cwd,
  ),
);
const byTurn = computed(
  () => new Map((usage.value?.turns ?? []).map((r: any) => [r.turnNumber, r])),
);
const shown = computed(() =>
  rows.value
    .slice(0, limit.value < 0 ? undefined : limit.value)
    .filter(
      (r) =>
        view.value === "对话" ||
        (view.value === "变更" ? r.changes : r.kind === "tool" && isShell(r)),
    ),
);
const isShell = (r) => !!r.input?.command;
const path = (r) =>
  r.input?.path ||
  r.input?.file_path ||
  r.input?.target_file ||
  r.input?.glob_pattern ||
  r.input?.pattern ||
  r.input?.command ||
  r.name;
const icon = (r) =>
  r.changes
    ? FilePenLine
    : isShell(r)
      ? Terminal
      : r.input?.pattern || r.input?.glob_pattern
        ? Search
        : FileCode2;
const count = (r, t) =>
  r.changes.filter((d) => d.type === t).reduce((s, d) => s + d.count, 0);
const md = (s: string) =>
  DOMPurify.sanitize(marked.parse(s, { async: false }), {
    ALLOWED_TAGS: [
      "p",
      "em",
      "strong",
      "ul",
      "ol",
      "li",
      "br",
      "code",
      "pre",
      "h1",
      "h2",
      "h3",
      "h4",
      "blockquote",
      "table",
      "tr",
      "th",
      "td",
      "thead",
      "tbody",
      "hr",
      "del",
    ],
    ALLOWED_ATTR: [],
  });
async function copy(s) {
  await navigator.clipboard.writeText(s);
  copied.value = s;
  setTimeout(() => (copied.value = ""), 1300);
}
function end() {
  pane.value?.scrollTo(0, pane.value.scrollHeight);
}
function scroll() {
  const el = pane.value;
  bottom.value = el.scrollHeight - el.clientHeight - el.scrollTop < 48;
}
let serial = 0,
  timer;
async function refresh() {
  const token = ++serial;
  try {
    const list = await (await fetch("/sessions")).json();
    if (token !== serial) return;
    sessions.value = list;
    if (!current.value) id.value = list[0]?.id || "";
    if (!id.value) return;
    const data = await (await fetch("/session/" + id.value)).json();
    if (token !== serial) return;
    const follow =
      bottom.value &&
      limit.value < 0 &&
      (current.value.state === "进行中" || rows.value.length > 0);
    info.value = data.info;
    usage.value = data.usage;
    rows.value = data.rows;
    transcript.value = data.transcript;
    error.value = "";
    await nextTick();
    if (follow) end();
    scroll();
  } catch {
    error.value = "会话加载失败，请检查本地服务";
  }
}
function select(s) {
  pause();
  id.value = s;
  history.replaceState(null, "", "#" + s);
  info.value = undefined;
  usage.value = undefined;
  rows.value = [];
  view.value = "对话";
  limit.value = -1;
  if (innerWidth <= 760) side.value = false;
  pane.value?.scrollTo(0, 0);
  refresh();
}
const stream = new EventSource("/events");
stream.onmessage = () => {
  online.value = true;
  refresh();
};
stream.onerror = () => (online.value = false);
function pause() {
  clearTimeout(timer);
  playing.value = false;
}
function step(n) {
  if (view.value !== "对话") view.value = "对话";
  limit.value = Math.max(1, Math.min(rows.value.length, n));
  nextTick(end);
}
function play() {
  if (playing.value) return pause();
  if (limit.value < 0 || limit.value >= rows.value.length) step(1);
  playing.value = true;
  function tick() {
    if (limit.value >= rows.value.length) return pause();
    timer = setTimeout(() => {
      step(limit.value + 1);
      tick();
    }, 1500 / speed.value);
  }
  tick();
}
watch(view, () => {
  nextTick(() => {
    pane.value.scrollTop = 0;
    scroll();
  });
});
</script>
<template>
  <Dashboard
    v-if="dashboard"
    :sessions="sessions"
    @close="dashboard = false"
    @go="
      (s) => {
        dashboard = false;
        select(s);
      }
    "
  />
  <aside v-if="side">
    <header>
      <Box :size="21" /><b>Cursor Monitor</b
      ><button class="right" title="收起会话" @click="side = false">
        <PanelLeft />
      </button>
    </header>
    <button
      style="margin: 10px 12px 0; color: #cbbcff"
      @click="
        pause();
        dashboard = true;
      "
    >
      ▥　用量统计</button
    ><label
      ><Search /><input v-model="query" placeholder="搜索项目、指令、标签或 ID"
    /></label>
    <div class="tree">
      <section v-for="(items, cwd) in groups" :key="cwd">
        <h4 :title="String(cwd)">
          <Folder />{{ base(String(cwd)) || "未命名项目" }}
        </h4>
        <button
          class="session"
          v-for="s in items"
          :key="s.id"
          :class="{ active: id === s.id }"
          @click="select(s.id)"
          :title="s.title"
        >
          <span>{{ s.title }}</span><small
            ><i :class="{ live: s.state === '进行中' }" />{{ s.source }} ·
            {{ tags[s.id] || "" }} {{ s.state }} · {{ date(s.time) }}
            {{ clock(s.time).slice(0, 5) }}</small
          >
        </button>
      </section>
      <p v-if="!Object.keys(groups).length">
        {{ query ? "没有匹配会话" : "等待 CLI 会话" }}
      </p>
    </div>
    <IdeSwitch />
    <footer>
      <Radio :class="{ green: online }" />{{ online ? "实时连接" : "正在重连"
      }}<span class="right">{{ sessions.length }} 个会话</span>
    </footer>
  </aside>
  <div v-if="side" class="shade" @click="side = false"></div>
  <main>
    <header>
      <button v-if="!side" title="显示会话" @click="side = true">
        <PanelLeft /></button
      ><Folder /><b :title="current?.cwd">{{ base(current?.cwd) }}</b>
      <button v-if="current" class="id" @click="copy(id)" title="复制会话 ID">
        {{ copied === id ? "已复制" : id.slice(0, 8) }} <Copy />
      </button>
      <nav class="right">
        <button
          v-for="v in ['对话', '变更', '终端']"
          :class="{ chosen: view === v }"
          @click="
            pause();
            view = v;
          "
        >
          {{ v }}
        </button>
      </nav>
    </header>
    <div class="pane" ref="pane" @scroll="scroll">
      <article :key="id + view">
        <div class="meta" v-if="current">
          {{ new Date(current.start).toLocaleString("zh-CN") }} ·
          {{ current.state }} ·
          {{ transcript ? "Transcript + Hooks" : "仅 Hooks" }} ·
          {{ current.count }} 条事件
        </div>
        <Usage v-if="current" :key="id" :usage="usage" />
        <div v-if="current" class="actions">
          <input
            :key="id"
            :value="tags[id]"
            @change="saveTags"
            @keydown.enter="$event.target.blur()"
            maxlength="70"
            placeholder="添加标签，回车保存"
          /><button @click="download" title="包含会话内容、源码与命令输出">
            导出 JSON
          </button>
        </div>
        <Trace :info="info" />
        <p v-if="error">{{ error }}</p>
        <p v-else-if="!shown.length">
          {{ current ? "暂无" + view + "记录" : "等待 Cursor CLI 发送事件…" }}
        </p>
        <template v-for="(r, i) in shown" :key="r.id || i">
          <small v-if="r.kind === 'user' && view === '对话'" class="round"
            >第 {{ r.turn }} 轮</small
          >
          <details v-if="r.kind === 'tool'" :open="view !== '对话'">
            <summary>
              <ChevronRight class="chev" /><component :is="icon(r)" /><span
                class="name"
                >{{ r.name }}</span
              ><code :title="path(r)">{{
                isShell(r) ? path(r) : base(path(r))
              }}</code>
              <template v-if="r.changes"
                ><span class="green">+{{ count(r, "add") }}</span
                ><span class="red">−{{ count(r, "del") }}</span></template
              >
              <small class="right">{{
                r.failed
                  ? r.failure || "Exit " + (r.exit ?? "失败")
                  : r.ms != null
                    ? r.ms + " ms"
                    : ""
              }}</small>
              <X v-if="r.failed" class="red" /><Check
                v-else-if="r.done"
                class="green"
              /><LoaderCircle v-else />
            </summary>
            <div class="body">
              <small
                >{{ r.time && clock(r.time) }}　{{ path(r) }}　{{
                  r.exit != null ? `Exit ${r.exit} · ${r.ms} ms` : ""
                }}</small
              >
              <pre
                v-if="r.changes"
                class="diff"
              ><span v-for="d in r.changes" :class="d.type">{{d.text.replace(/\n$/,'').split('\n').map(l=>(d.type==='add'?'+ ':d.type==='del'?'- ':'  ')+l).join('\n')+'\n'}}</span></pre>
              <pre v-else>{{
                r.output || (r.done ? "无输出" : "尚未收到执行结果")
              }}</pre>
              <details>
                <summary><ChevronRight class="chev" />调用参数</summary>
                <pre>{{ JSON.stringify(r.input, null, 2) }}</pre>
              </details>
            </div>
          </details>
          <div v-else :class="r.kind">
            <div class="sender">
              <component :is="r.kind === 'user' ? MessageSquare : Box" />{{
                r.kind === "user" ? "你" : "Cursor"
              }}
              <small v-if="r.time">{{ clock(r.time) }}</small><button
                title="复制内容"
                class="right"
                @click="copy(r.text)"
              >
                <Check v-if="copied === r.text" /><Copy v-else />
              </button>
            </div>
            <div v-if="r.kind === 'user'" class="prompt">{{ r.text }}</div>
            <div v-else class="markdown" v-html="md(r.text)"></div>
          </div>
          <Usage
            v-if="view === '对话' && r.turn && rows[i + 1]?.turn !== r.turn"
            :turn="r.turn"
            :usage="byTurn.get(r.turn)"
          />
        </template>
      </article>
    </div>
    <button v-if="!bottom" class="jump" @click="end" title="滚动到底部">
      <ArrowDown />
    </button>
    <footer v-if="rows.length">
      <button
        title="从头回放"
        @click="
          pause();
          step(1);
        "
      >
        <RotateCcw />
      </button>
      <button
        title="上一步"
        @click="
          pause();
          step((limit < 0 ? rows.length : limit) - 1);
        "
      >
        <SkipBack />
      </button>
      <button class="primary" @click="play">
        <Pause v-if="playing" /><Play v-else />{{ playing ? "暂停" : "回放" }}
      </button>
      <button
        title="下一步"
        @click="
          pause();
          step(limit < 0 ? rows.length : limit + 1);
        "
      >
        <SkipForward />
      </button>
      <input
        aria-label="回放进度"
        type="range"
        min="1"
        :max="rows.length"
        :value="limit < 0 ? rows.length : limit"
        @input="
          pause();
          step(+$event.target.value);
        "
      />
      <small>{{ limit < 0 ? rows.length : limit }} / {{ rows.length }}</small>
      <select v-model="speed" aria-label="回放速度">
        <option v-for="n in [0.5, 1, 2, 4]" :value="n">{{ n }}×</option>
      </select>
      <button
        @click="
          pause();
          limit = -1;
          nextTick(end);
        "
        :class="{ green: limit < 0 && online }"
      >
        <Radio />最新
      </button>
    </footer>
  </main>
</template>
