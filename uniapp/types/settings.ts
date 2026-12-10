export type SearchSource = "all" | "plugin" | "tg";

export interface UserSettings {
  enabledPlugins: string[];
  enabledTgChannels: string[];
  concurrency: number;
  pluginTimeoutMs: number;
  source: SearchSource;
  refresh: boolean;
}

export interface RuntimeInfo {
  availablePlugins: string[];
  availableTgChannels: string[];
}

