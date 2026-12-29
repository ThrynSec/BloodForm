import type { BFormDocument, CustomComponentDef } from './schema';

export type ExtensionToWebviewMessage =
  | { type: 'documentLoaded'; document: BFormDocument; fileName: string }
  | { type: 'codeGenerated'; viewFile: string; previewCode: string }
  | { type: 'componentsLoaded'; components: CustomComponentDef[] }
  | { type: 'checkResult'; ok: boolean; output: string }
  | { type: 'error'; message: string };

export type WebviewToExtensionMessage =
  | { type: 'ready' }
  | { type: 'refreshComponents' }
  | { type: 'createManifest' }
  | { type: 'importManifest' }
  | { type: 'updateDocument'; document: BFormDocument }
  | { type: 'generateNow'; document: BFormDocument }
  | { type: 'generateTests'; document: BFormDocument }
  | { type: 'openGeneratedFile' }
  | { type: 'openHandlerFile' }
  | { type: 'goToHandler'; document: BFormDocument; msgName: string; payload?: 'bool' | 'u64' | 'str' }
  | { type: 'runBloodCheck'; document: BFormDocument }
  | { type: 'runBloodApp'; document: BFormDocument };
