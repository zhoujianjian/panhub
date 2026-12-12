<template>
  <div class="admin">
    <!-- 登录 -->
    <div v-if="!token" class="login-wrap">
      <form class="login-card" @submit.prevent="login">
        <div class="login-mark">5i</div>
        <h1>课程后台</h1>
        <p class="login-sub">输入管理令牌后可以维护「技能学习」页的课程</p>
        <input
          v-model="tokenInput"
          class="input"
          type="password"
          placeholder="管理令牌"
          autocomplete="current-password"
        />
        <button class="btn primary block" type="submit" :disabled="busy">
          {{ busy ? "验证中…" : "进入后台" }}
        </button>
        <p v-if="err" class="err">{{ err }}</p>
      </form>
    </div>

    <!-- 主界面 -->
    <template v-else>
      <header class="bar">
        <div class="bar-left">
          <strong class="bar-title">课程后台</strong>
          <span class="chip">{{ items.length }} 条</span>
          <span class="chip" :class="dirty ? 'chip-warn' : 'chip-ok'">
            {{ dirty ? "有未保存修改" : "已同步" }}
          </span>
        </div>
        <div class="bar-right">
          <input v-model="q" class="input search" placeholder="搜索标题 / 分类" />
          <button class="btn" :disabled="busy" @click="reload">重新加载</button>
          <button class="btn" @click="openCreate">＋ 新增</button>
          <button class="btn primary" :disabled="!dirty || busy" @click="saveAll">
            {{ busy ? "保存中…" : "保存全部" }}
          </button>
          <button class="btn ghost" @click="logout">退出</button>
        </div>
      </header>

      <!-- 分类 -->
      <div class="cats-bar">
        <span class="cats-label">分类：</span>
        <span v-for="(c, i) in categories" :key="c" class="cat-chip">
          {{ c }}
          <b class="cat-del" title="删除分类" @click="removeCategory(i)">×</b>
        </span>
        <input
          v-model="newCategory"
          class="input cat-input"
          placeholder="新增分类后回车"
          @keyup.enter="addCategory"
        />
        <span class="cats-hint">删除分类后，该分类下的课程会自动归到第一个分类</span>
      </div>

      <!-- 表格 -->
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th style="width: 56px">封面</th>
              <th>标题</th>
              <th style="width: 104px">分类</th>
              <th style="width: 92px">解锁方式</th>
              <th style="width: 108px">网盘</th>
              <th style="width: 72px">领取</th>
              <th style="width: 68px">推荐</th>
              <th style="width: 76px">状态</th>
              <th style="width: 170px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(it, idx) in filtered" :key="it.id">
              <td>
                <img v-if="it.coverUrl" class="swatch-img" :src="it.coverUrl" alt="" />
                <span v-else class="swatch" :style="gradientCss(it.cover)">{{ it.title.slice(0, 1) }}</span>
              </td>
              <td>
                <div class="cell-title">{{ it.title }}</div>
                <div class="cell-sub">{{ it.tags.join(" · ") || "无标签" }}</div>
              </td>
              <td>{{ it.category }}</td>
              <td>
                <span class="unlock-tag" :class="'u-' + it.unlockType">
                  {{ unlockText(it.unlockType) }}
                </span>
              </td>
              <td>
                <span class="disk">{{ netdiskText(it.netdiskType) }}</span>
                <div class="cell-sub">
                  {{ it.netdiskUrl ? (it.netdiskCode ? "含提取码" : "无提取码") : "未填链接" }}
                </div>
              </td>
              <td>{{ it.views }}</td>
              <td>
                <input
                  type="checkbox"
                  :checked="!!it.featured"
                  @change="toggleFeatured(it)"
                />
              </td>
              <td>
                <span class="status" :class="it.status === 1 ? 'on' : 'off'">
                  {{ it.status === 1 ? "上架" : "下架" }}
                </span>
              </td>
              <td class="ops">
                <button class="link" @click="openEdit(it, idx)">编辑</button>
                <button class="link" @click="toggleStatus(it)">
                  {{ it.status === 1 ? "下架" : "上架" }}
                </button>
                <button class="link danger" @click="removeItem(idx)">删除</button>
              </td>
            </tr>
            <tr v-if="!filtered.length">
              <td colspan="9" class="empty">没有匹配的课程</td>
            </tr>
          </tbody>
        </table>
      </div>

      <footer class="foot">
        数据存于服务器 <code>data/courses.json</code>，保存后小程序刷新即可生效（接口缓存 60 秒）。
        <span v-if="savedAt">上次保存：{{ savedAt }}</span>
      </footer>
    </template>

    <!-- 编辑弹窗 -->
    <div v-if="editing" class="modal-mask" @click.self="editing = null">
      <div class="modal">
        <h2 class="modal-title">{{ form.id ? "编辑课程" : "新增课程" }}</h2>

        <label class="field">
          <span>标题 <i>*</i></span>
          <input v-model="form.title" class="input" maxlength="60" placeholder="课程标题，尽量具体" />
        </label>

        <div class="field-row">
          <label class="field">
            <span>分类</span>
            <select v-model="form.category" class="input">
              <option v-for="c in categories" :key="c" :value="c">{{ c }}</option>
            </select>
          </label>
          <label class="field">
            <span>解锁方式</span>
            <select v-model="form.unlockType" class="input">
              <option v-for="o in UNLOCK_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
          </label>
          <label class="field">
            <span>封面配色</span>
            <select v-model.number="form.cover" class="input">
              <option v-for="n in 8" :key="n" :value="n">{{ n }} 号</option>
            </select>
          </label>
        </div>

        <label class="field">
          <span>封面图地址（留空则用上面的渐变配色）</span>
          <input v-model="form.coverUrl" class="input" placeholder="https://… 建议 3:4 竖图" />
        </label>

        <div class="field-row">
          <label class="field">
            <span>网盘类型</span>
            <select v-model="form.netdiskType" class="input">
              <option v-for="o in NETDISK_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
          </label>
          <label class="field">
            <span>提取码（可留空）</span>
            <input v-model="form.netdiskCode" class="input" placeholder="如 5i28" maxlength="20" />
          </label>
        </div>

        <label class="field">
          <span>网盘链接 <i>*</i></span>
          <input v-model="form.netdiskUrl" class="input" placeholder="https://pan.quark.cn/s/xxxx" />
        </label>

        <label class="field">
          <span>标签（逗号分隔，最多 4 个）</span>
          <input v-model="form.tagsText" class="input" placeholder="实操, 含模板, PDF" />
        </label>

        <label class="field">
          <span>一句话简介（卡片和详情页顶部）</span>
          <textarea v-model="form.desc" class="input textarea" rows="2" maxlength="200"></textarea>
        </label>

        <label class="field">
          <span>详情页正文（换行分段，小标题用【】包住）</span>
          <textarea
            v-model="form.content"
            class="input textarea content-area"
            rows="10"
            maxlength="4000"
            placeholder="【第一部分：账号定位】&#10;这里写正文…&#10;&#10;【第二部分：选题库】&#10;继续写…"
          ></textarea>
        </label>
        <div class="field-hint">当前 {{ form.content.length }} 字 / 上限 4000 字</div>

        <div class="field-row">
          <label class="field">
            <span>领取人数（展示用）</span>
            <input v-model.number="form.views" class="input" type="number" min="0" />
          </label>
          <label class="field inline">
            <input v-model="form.featured" type="checkbox" />
            <span>推荐位</span>
          </label>
          <label class="field">
            <span>状态</span>
            <select v-model.number="form.status" class="input">
              <option :value="1">上架</option>
              <option :value="0">下架</option>
            </select>
          </label>
        </div>

        <div class="modal-actions">
          <button class="btn ghost" @click="editing = null">取消</button>
          <button class="btn primary" @click="applyEdit">确定</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

useHead({
  title: "课程后台",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
});

type UnlockType = "free" | "ad" | "share" | "vip";

interface CourseItem {
  id: string;
  title: string;
  category: string;
  coverUrl: string;
  cover: number;
  unlockType: UnlockType;
  desc: string;
  content: string;
  netdiskType: string;
  hasNetdisk: boolean;
  netdiskUrl: string;
  netdiskCode: string;
  views: number;
  tags: string[];
  featured?: boolean;
  status: number;
  sort?: number;
}

/** 解锁方式：与小程序端 UNLOCK_TABS 保持一致 */
const UNLOCK_OPTIONS: { value: UnlockType; label: string }[] = [
  { value: "free", label: "限时免费" },
  { value: "ad", label: "解锁有奖" },
  { value: "share", label: "分享有奖" },
  { value: "vip", label: "VIP专享" },
];

const NETDISK_OPTIONS = [
  { value: "quark", label: "夸克网盘" },
  { value: "baidu", label: "百度网盘" },
  { value: "aliyun", label: "阿里云盘" },
  { value: "uc", label: "UC 网盘" },
  { value: "xunlei", label: "迅雷云盘" },
  { value: "115", label: "115 网盘" },
  { value: "other", label: "其他网盘" },
];

function unlockText(t: string): string {
  return UNLOCK_OPTIONS.find((x) => x.value === t)?.label || "限时免费";
}

function netdiskText(t: string): string {
  return NETDISK_OPTIONS.find((x) => x.value === t)?.label || "网盘";
}

const GRADIENTS = [
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
  "linear-gradient(135deg, #30cfd0 0%, #330867 100%)",
  "linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)",
  "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)",
];

function gradientCss(cover: number): string {
  const idx = Math.min(GRADIENTS.length - 1, Math.max(0, (cover || 1) - 1));
  return `background:${GRADIENTS[idx]}`;
}

const TOKEN_KEY = "panhub_admin_token";

const token = ref("");
const tokenInput = ref("");
const err = ref("");
const busy = ref(false);
const dirty = ref(false);
const savedAt = ref("");
const q = ref("");

const items = ref<CourseItem[]>([]);
const categories = ref<string[]>([]);
const newCategory = ref("");

const editing = ref<CourseItem | null>(null);
const form = reactive({
  idx: -1,
  id: "",
  title: "",
  category: "",
  coverUrl: "",
  cover: 1,
  unlockType: "free" as UnlockType,
  desc: "",
  content: "",
  netdiskType: "quark",
  netdiskUrl: "",
  netdiskCode: "",
  views: 0,
  tagsText: "",
  featured: false,
  status: 1,
});

const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase();
  if (!kw) return items.value;
  return items.value.filter((x) =>
    `${x.title} ${x.category} ${x.tags.join(" ")}`.toLowerCase().includes(kw)
  );
});

function authHeaders() {
  return { "x-admin-token": token.value };
}

async function login() {
  const t = tokenInput.value.trim();
  if (!t) return;
  busy.value = true;
  err.value = "";
  try {
    await $fetch("/api/admin/courses", { query: { token: t } });
    token.value = t;
    if (import.meta.client) sessionStorage.setItem(TOKEN_KEY, t);
    await reload();
    tokenInput.value = "";
  } catch {
    err.value = "令牌不正确，或接口未部署";
  } finally {
    busy.value = false;
  }
}

function logout() {
  token.value = "";
  items.value = [];
  dirty.value = false;
  if (import.meta.client) sessionStorage.removeItem(TOKEN_KEY);
}

async function reload() {
  busy.value = true;
  try {
    const res: any = await $fetch("/api/admin/courses", { headers: authHeaders() });
    const data = res?.data || {};
    items.value = Array.isArray(data.items) ? data.items : [];
    categories.value = Array.isArray(data.categories) ? data.categories : [];
    dirty.value = false;
    savedAt.value = data.updatedAt
      ? new Date(data.updatedAt).toLocaleString("zh-CN")
      : "";
  } catch (e: any) {
    if (String(e?.statusCode || e?.status || "").includes("401")) {
      err.value = "令牌已失效，请重新登录";
      logout();
    }
  } finally {
    busy.value = false;
  }
}

async function saveAll() {
  busy.value = true;
  try {
    const res: any = await $fetch("/api/admin/courses", {
      method: "POST",
      headers: authHeaders(),
      body: {
        action: "save",
        items: items.value,
        categories: categories.value,
      },
    });
    const data = res?.data || {};
    items.value = Array.isArray(data.items) ? data.items : items.value;
    categories.value = Array.isArray(data.categories) ? data.categories : categories.value;
    dirty.value = false;
    savedAt.value = new Date().toLocaleString("zh-CN");
  } catch (e: any) {
    alert(`保存失败：${e?.data?.message || e?.message || "未知错误"}`);
  } finally {
    busy.value = false;
  }
}

function addCategory() {
  const c = newCategory.value.trim();
  if (!c) return;
  if (categories.value.includes(c)) {
    newCategory.value = "";
    return;
  }
  categories.value.push(c);
  newCategory.value = "";
  dirty.value = true;
}

function removeCategory(i: number) {
  const removed = categories.value[i];
  if (categories.value.length <= 1) {
    alert("至少保留一个分类");
    return;
  }
  categories.value.splice(i, 1);
  const fallback = categories.value[0];
  for (const it of items.value) {
    if (it.category === removed) it.category = fallback;
  }
  dirty.value = true;
}

function openCreate() {
  editing.value = {} as CourseItem;
  Object.assign(form, {
    idx: -1,
    id: "",
    title: "",
    category: categories.value[0] || "技能进阶",
    coverUrl: "",
    cover: 1,
    unlockType: "free",
    desc: "",
    content: "",
    netdiskType: "quark",
    netdiskUrl: "",
    netdiskCode: "",
    views: 0,
    tagsText: "",
    featured: false,
    status: 1,
  });
}

function openEdit(it: CourseItem, idx: number) {
  editing.value = it;
  Object.assign(form, {
    idx,
    id: it.id,
    title: it.title,
    category: it.category,
    coverUrl: it.coverUrl || "",
    cover: it.cover || 1,
    unlockType: it.unlockType || "free",
    desc: it.desc || "",
    content: it.content || "",
    netdiskType: it.netdiskType || "quark",
    netdiskUrl: it.netdiskUrl || "",
    netdiskCode: it.netdiskCode || "",
    views: it.views || 0,
    tagsText: (it.tags || []).join(", "),
    featured: !!it.featured,
    status: it.status,
  });
}

function applyEdit() {
  if (!form.title.trim()) {
    alert("标题不能为空");
    return;
  }
  const tags = form.tagsText
    .split(/[,，、\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 4);

  const netdiskUrl = form.netdiskUrl.trim();
  const payload: CourseItem = {
    id: form.id || `c_${Date.now()}`,
    title: form.title.trim(),
    category: form.category || categories.value[0],
    coverUrl: form.coverUrl.trim(),
    cover: Number(form.cover) || 1,
    unlockType: form.unlockType,
    desc: form.desc.trim(),
    content: form.content.trim(),
    netdiskType: form.netdiskType,
    hasNetdisk: !!netdiskUrl,
    netdiskUrl,
    netdiskCode: form.netdiskCode.trim(),
    views: Math.max(0, Number(form.views) || 0),
    tags,
    featured: form.featured,
    status: Number(form.status) === 0 ? 0 : 1,
    sort: form.idx >= 0 ? items.value[form.idx]?.sort : 999,
  };

  if (form.idx >= 0) items.value[form.idx] = payload;
  else items.value.unshift(payload);

  dirty.value = true;
  editing.value = null;
}

function toggleStatus(it: CourseItem) {
  it.status = it.status === 1 ? 0 : 1;
  dirty.value = true;
}

function toggleFeatured(it: CourseItem) {
  it.featured = !it.featured;
  dirty.value = true;
}

function removeItem(idx: number) {
  const target = filtered.value[idx];
  if (!target) return;
  if (!confirm(`确定删除「${target.title}」？保存后生效。`)) return;
  const realIdx = items.value.findIndex((x) => x.id === target.id);
  if (realIdx >= 0) items.value.splice(realIdx, 1);
  dirty.value = true;
}

onMounted(() => {
  if (!import.meta.client) return;
  const saved = sessionStorage.getItem(TOKEN_KEY);
  if (saved) {
    token.value = saved;
    reload();
  }
});
</script>

<style scoped>
.admin {
  min-height: 100vh;
  background: #f5f6fa;
  color: #1f2937;
  font-size: 14px;
  padding-bottom: 40px;
}

/* 登录 */
.login-wrap {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.login-card {
  width: 100%;
  max-width: 340px;
  background: #ffffff;
  border-radius: 14px;
  padding: 28px 24px;
  box-shadow: 0 10px 40px rgba(20, 20, 40, 0.08);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.login-mark {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: linear-gradient(135deg, #c9a961, #8a6d2f);
  color: #fff;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}
.login-card h1 {
  margin: 4px 0 0;
  font-size: 18px;
}
.login-sub {
  margin: 0;
  color: #6b7280;
  font-size: 13px;
  line-height: 1.6;
}
.err {
  margin: 0;
  color: #dc2626;
  font-size: 13px;
}

/* 工具栏 */
.bar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 20px;
  background: #ffffff;
  border-bottom: 1px solid #e5e7eb;
}
.bar-left,
.bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bar-title {
  font-size: 15px;
}
.chip {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 10px;
  background: #f3f4f6;
  color: #4b5563;
}
.chip-ok {
  background: #e8f7ee;
  color: #067a3d;
}
.chip-warn {
  background: #fff4e5;
  color: #b45309;
}

/* 分类条 */
.cats-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 10px 20px;
  background: #ffffff;
  border-bottom: 1px solid #eef0f5;
  font-size: 13px;
}
.cats-label {
  color: #6b7280;
}
.cat-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 12px;
  background: #f3f4f6;
  color: #374151;
}
.cat-del {
  cursor: pointer;
  color: #9ca3af;
  font-weight: 400;
}
.cat-del:hover {
  color: #dc2626;
}
.cat-input {
  width: 140px;
}
.cats-hint {
  color: #9ca3af;
  font-size: 12px;
}

/* 表格 */
.table-wrap {
  padding: 16px 20px;
  overflow-x: auto;
}
.table {
  width: 100%;
  border-collapse: collapse;
  background: #ffffff;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 2px 12px rgba(20, 20, 40, 0.04);
}
.table th,
.table td {
  padding: 10px 12px;
  text-align: left;
  vertical-align: middle;
  border-bottom: 1px solid #f1f2f6;
}
.table th {
  font-size: 12px;
  font-weight: 600;
  color: #6b7280;
  background: #fafbfd;
  white-space: nowrap;
}
.table tbody tr:hover {
  background: #fcfcfe;
}
.swatch {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  color: #fff;
  font-weight: 700;
  font-size: 14px;
}
.swatch-img {
  display: block;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  object-fit: cover;
  background: #eef0f5;
}
.cell-title {
  font-weight: 600;
  color: #111827;
  line-height: 1.4;
}
.cell-sub {
  font-size: 12px;
  color: #9ca3af;
  margin-top: 2px;
}
.unlock-tag {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 10px;
  white-space: nowrap;
}
.unlock-tag.u-free {
  background: #e8f7ee;
  color: #067a3d;
}
.unlock-tag.u-ad {
  background: #eee9ff;
  color: #5b3fd6;
}
.unlock-tag.u-share {
  background: #e5f5fd;
  color: #0b7fb0;
}
.unlock-tag.u-vip {
  background: #ffe9f0;
  color: #c92a5e;
}
.disk {
  font-size: 12.5px;
  color: #374151;
}
.status {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 10px;
}
.status.on {
  background: #e8f7ee;
  color: #067a3d;
}
.status.off {
  background: #f3f4f6;
  color: #6b7280;
}
.ops {
  display: flex;
  gap: 10px;
}
.link {
  background: none;
  border: none;
  padding: 0;
  color: #2563eb;
  cursor: pointer;
  font-size: 13px;
}
.link.danger {
  color: #dc2626;
}
.empty {
  text-align: center;
  color: #9ca3af;
  padding: 30px 0;
}

.foot {
  padding: 0 20px;
  color: #9ca3af;
  font-size: 12px;
}
.foot code {
  background: #eef0f5;
  padding: 1px 5px;
  border-radius: 4px;
}

/* 通用控件 */
.input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  font-size: 13px;
  color: #1f2937;
  background: #fff;
  outline: none;
}
.input:focus {
  border-color: #c9a961;
}
.search {
  width: 180px;
}
.textarea {
  height: auto;
  padding: 8px 10px;
  line-height: 1.6;
  resize: vertical;
}
.content-area {
  min-height: 180px;
  font-family: inherit;
  line-height: 1.75;
}
.field-hint {
  margin: -6px 0 4px;
  font-size: 11.5px;
  color: #9ca3af;
  text-align: right;
}
.btn {
  height: 34px;
  padding: 0 14px;
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  background: #fff;
  color: #374151;
  font-size: 13px;
  cursor: pointer;
}
.btn:hover {
  border-color: #c9a961;
}
.btn.primary {
  background: #c9a961;
  border-color: #c9a961;
  color: #fff;
  font-weight: 600;
}
.btn.primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn.ghost {
  color: #6b7280;
}
.btn.block {
  width: 100%;
  height: 38px;
}

/* 弹窗 */
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(17, 24, 39, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  z-index: 50;
}
.modal {
  width: 100%;
  max-width: 680px;
  max-height: 90vh;
  overflow-y: auto;
  background: #fff;
  border-radius: 14px;
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.modal-title {
  margin: 0 0 4px;
  font-size: 16px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}
.field > span {
  font-size: 12.5px;
  color: #4b5563;
}
.field > span i {
  color: #dc2626;
  font-style: normal;
}
.field.inline {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.field-row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 6px;
}
</style>
