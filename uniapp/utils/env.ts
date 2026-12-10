export function isDevMode(): boolean {
  try {
    // Vite / uni-app(vue3) 环境通常可用
    return !!(import.meta as any)?.env?.DEV;
  } catch {
    return false;
  }
}

