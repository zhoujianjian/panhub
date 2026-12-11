<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";
import { useClientConfig } from "./composables/useClientConfig";
import { usePanhubSettings } from "./composables/usePanhubSettings";
import { fetchRemoteMyResources } from "./api/myResources";
import { applyRemoteMyResources } from "./utils/myResources";

onLaunch(() => {
  const { loadFromStorage, refreshFromServer, getEffectiveApiBase } = useClientConfig();
  const { loadAll, refreshRuntimeFromServer } = usePanhubSettings();

  loadFromStorage();
  loadAll();

  const base = getEffectiveApiBase();
  // 不阻塞启动；失败就用本地默认配置
  refreshRuntimeFromServer(base).catch(() => {});
  // 不阻塞启动；失败就用本地默认配置
  refreshFromServer().catch(() => {});
  // 资源清单由网页端管理员维护；拉取失败保留上一份缓存/内置清单
  fetchRemoteMyResources(base).then((remote) => {
    applyRemoteMyResources(remote);
  }).catch(() => {});
});
</script>

<style lang="scss">
@import "./uni.scss";
</style>
