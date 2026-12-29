import type { WebviewToExtensionMessage } from '@shared/protocol';

interface VsCodeApi {
  postMessage(message: WebviewToExtensionMessage): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

let cachedApi: VsCodeApi | null = null;

export function getVsCodeApi(): VsCodeApi {
  if (cachedApi) return cachedApi;
  if (typeof acquireVsCodeApi === 'function') {
    cachedApi = acquireVsCodeApi();
    return cachedApi;
  }
  cachedApi = {
    postMessage: (msg) => {
      console.log('[BloodForm dev postMessage]', msg);
    },
    getState: () => null,
    setState: () => {},
  };
  return cachedApi;
}
