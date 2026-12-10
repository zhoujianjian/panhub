<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";
import { useClientConfig } from "./composables/useClientConfig";
import { usePanhubSettings } from "./composables/usePanhubSettings";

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
});
</script>

<style lang="scss">
@import "./uni.scss";
</style>
