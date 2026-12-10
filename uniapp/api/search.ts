import { apiRequest, apiRequestWithHandle, type ApiRequestHandle } from "../utils/request";
import type { GenericResponse, SearchResponse } from "../types/api";
import type { SearchSource } from "../types/settings";

export interface SearchOptions {
  kw: string;
  src?: SearchSource;
  conc?: number;
  pluginTimeoutMs?: number;
  refresh?: boolean;
  plugins?: string[];
  channels?: string[];
  cloudTypes?: string[];
  miniappSafe?: boolean;
}

export async function searchMergedByType(
  apiBase: string,
  options: SearchOptions
): Promise<GenericResponse<SearchResponse>> {
  const q = buildSearchQuery(options);
  const res = await apiRequest<GenericResponse<SearchResponse>>({
    apiBase,
    path: `search?${q}`,
    method: "GET",
  });
  return normalizeSearchResponse(res.data);
}

export function searchMergedByTypeWithHandle(
  apiBase: string,
  options: SearchOptions
): ApiRequestHandle<GenericResponse<SearchResponse>> {
  const q = buildSearchQuery(options);
  const raw = apiRequestWithHandle<any>({
    apiBase,
    path: `search?${q}`,
    method: "GET",
  });

  return {
    abort: raw.abort,
    promise: raw.promise.then((result) => ({
      ...result,
      data: normalizeSearchResponse(result.data),
    })),
  };
}

function buildSearchQuery(options: SearchOptions): string {
  const ext: Record<string, any> = {};
  if (typeof options.pluginTimeoutMs === "number") {
    ext.__plugin_timeout_ms = options.pluginTimeoutMs;
  }

  const pairs: Array<[string, string]> = [];
  const push = (k: string, v: string | number | boolean | undefined | null) => {
    if (v === undefined || v === null) return;
    pairs.push([k, String(v)]);
  };

  push("kw", (options.kw || "").trim());
  push("res", "merged_by_type");
  push("src", options.src || "all");
  if (typeof options.conc === "number") push("conc", options.conc);
  if (options.refresh) push("refresh", "true");
  if (Array.isArray(options.plugins) && options.plugins.length > 0) {
    push("plugins", options.plugins.join(","));
  }
  if (Array.isArray(options.channels) && options.channels.length > 0) {
    push("channels", options.channels.join(","));
  }
  if (Array.isArray(options.cloudTypes) && options.cloudTypes.length > 0) {
    push("cloud_types", options.cloudTypes.join(","));
  }
  if (options.miniappSafe) push("miniapp_safe", "true");
  push("ext", JSON.stringify(ext));

  return pairs
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

function normalizeSearchResponse(payload: any): GenericResponse<SearchResponse> {
  let body = payload;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      // fallback to keep caller-side error handling
    }
  }

  const codeNum =
    typeof body?.code === "number"
      ? body.code
      : typeof body?.code === "string"
        ? Number(body.code)
        : NaN;

  return {
    code: Number.isFinite(codeNum) ? codeNum : -1,
    message: String(body?.message || ""),
    data: (body?.data || { total: 0, merged_by_type: {} }) as SearchResponse,
  };
}
