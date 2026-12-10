import { apiRequest } from "../utils/request";

export async function fetchAuthStatus(apiBase: string): Promise<{ locked: boolean }> {
  const res = await apiRequest<{ locked: boolean }>({
    apiBase,
    path: "auth/status",
    method: "GET"
  });
  return res.data;
}

export async function unlockSearch(apiBase: string, password: string): Promise<{ ok: boolean }> {
  const res = await apiRequest<{ ok: boolean }>({
    apiBase,
    path: "auth/unlock",
    method: "POST",
    data: { password: (password || "").trim() }
  });
  return res.data;
}
