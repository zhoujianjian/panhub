import { apiRequest } from "../utils/request";
import type { ClientConfig } from "../types/clientConfig";

export async function fetchClientConfig(apiBase: string): Promise<ClientConfig> {
  const res = await apiRequest<any>({
    apiBase,
    path: "client-config",
    method: "GET",
  });
  const body = res.data || {};
  if (body?.code !== 0) {
    throw new Error(body?.message || "client-config failed");
  }
  return body.data as ClientConfig;
}

