<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { Monitor } from "lucide-vue-next";
const enabled = ref(false),
  partial = ref(false),
  busy = ref(false),
  ready = ref(false),
  msg = ref(""),
  failed = ref(false);
async function update(action = "status") {
  if (busy.value) return;
  busy.value = true;
  try {
    const r = await fetch(
      "/api/ide/" + action,
      action === "status"
        ? {}
        : { method: "POST", headers: { "X-Cursor-Monitor": "settings" } },
    );
    if (!r.ok) throw Error();
    const state = await r.json();
    enabled.value = state.enabled;
    partial.value = state.partial;
    ready.value = true;
    if (failed.value) msg.value = "";
    failed.value = false;
    if (action !== "status")
      msg.value = state.enabled
        ? "已开启。请重启 Cursor，创建一个新对话即可开始采集。"
        : "已关闭。请重启 Cursor。已有记录仍保留在本机。";
  } catch {
    failed.value = true;
    ready.value = false;
    msg.value = "无法读取或更新 ~/.cursor/hooks.json，请检查格式和权限。";
  } finally {
    busy.value = false;
  }
}
function sync() {
  update();
}
onMounted(() => {
  sync();
  window.addEventListener("focus", sync);
});
onUnmounted(() => window.removeEventListener("focus", sync));
</script>
<template>
  <div class="ide">
    <button
      role="switch"
      aria-label="Cursor IDE 采集"
      :aria-checked="enabled"
      :disabled="busy || !ready"
      @click="update(enabled ? 'remove' : 'install')"
    >
      <Monitor />Cursor IDE 采集<i :class="{ on: enabled }"></i>
    </button>
    <small v-if="partial">配置不完整，打开可补齐。</small>
    <small v-if="msg" role="status" :class="{ red: failed }">{{ msg }}</small>
    <small v-else>开启后，各项目新对话与工具输出将保存在本机。</small>
    <button v-if="failed" @click="sync">重试</button>
  </div>
</template>
<style scoped>
.ide {
  border-top: 1px solid #303134;
  padding: 12px 16px;
}
.ide button {
  width: 100%;
  font-size: 13px;
  padding: 5px 0;
}
.ide small {
  margin-top: 5px;
  line-height: 1.55;
}
.ide i {
  margin-left: auto;
  width: 30px;
  height: 17px;
  background: #505158;
  border-radius: 16px;
  padding: 3px;
}
.ide i:after {
  content: "";
  display: block;
  width: 11px;
  height: 11px;
  border-radius: 100%;
  background: white;
  transition: transform 0.15s;
}
.ide i.on {
  background: #876dc8;
}
.on:after {
  transform: translateX(13px);
}
</style>
