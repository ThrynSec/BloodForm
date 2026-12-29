import * as vscode from 'vscode';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { execFile } from 'node:child_process';
import {
  type BFormDocument,
  type CustomComponentDef,
  createDefaultForm,
  toSnakeCase,
} from '../shared/schema';
import {
  generateHandlerBlood,
  generateTestsBlood,
  generateViewBlood,
  getMsgTypeName,
} from '../shared/codegen';
import {
  mergeCustomComponents,
  parseBloodComponentsFromSource,
  parseComponentManifest,
} from '../shared/componentDiscovery';
import { ensureMessageHandlerArm } from '../shared/handlerPatch';
import type {
  ExtensionToWebviewMessage,
  WebviewToExtensionMessage,
} from '../shared/protocol';

function findBloodPackageRoot(startDir: string): string | null {
  let cur = startDir;
  while (true) {
    if (fs.existsSync(path.join(cur, 'package.blood'))) {
      return cur;
    }
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

function runBloodCli(args: string[], cwd: string): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile('blood', args, { cwd, windowsHide: true }, (err, stdout, stderr) => {
      const combined = [stdout, stderr].filter(Boolean).join('\n').trim();
      resolve({
        ok: !err,
        output: combined || (err ? err.message : 'ok'),
      });
    });
  });
}

let sharedTerminal: vscode.Terminal | null = null;

function getBloodTerminal(cwd: string): vscode.Terminal {
  if (sharedTerminal && sharedTerminal.exitStatus === undefined) {
    return sharedTerminal;
  }
  sharedTerminal = vscode.window.createTerminal({ name: 'BloodForm', cwd });
  return sharedTerminal;
}

export class BloodFormEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = 'bloodform.editor';

  constructor(private readonly context: vscode.ExtensionContext) {}

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    const provider = new BloodFormEditorProvider(context);
    return vscode.window.registerCustomEditorProvider(
      BloodFormEditorProvider.viewType,
      provider,
      {
        webviewOptions: {
          retainContextWhenHidden: true,
        },
        supportsMultipleEditorsPerDocument: false,
      },
    );
  }

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken,
  ): Promise<void> {
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview'),
      ],
    };

    webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview);

    let lastWrittenJson: string | null = null;
    let editQueue: Promise<void> = Promise.resolve();
    const importedManifestDefs: CustomComponentDef[] = [];

    const postDocument = () => {
      const parsed = this.parseDocument(document);
      const msg: ExtensionToWebviewMessage = {
        type: 'documentLoaded',
        document: parsed,
        fileName: path.basename(document.uri.fsPath),
      };
      webviewPanel.webview.postMessage(msg);
    };

    const collectLocalManifestFiles = (): string[] => {
      const found = new Set<string>();
      const dirsToScan = new Set<string>();
      const formDir = path.dirname(document.uri.fsPath);
      dirsToScan.add(formDir);
      dirsToScan.add(path.dirname(formDir));
      for (const wf of vscode.workspace.workspaceFolders ?? []) {
        dirsToScan.add(wf.uri.fsPath);
      }

      const scanDir = (dir: string, depth: number) => {
        if (!dir || !fs.existsSync(dir)) return;
        let entries: fs.Dirent[];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          if (entry.isFile() && entry.name.endsWith('bloodform.components.json')) {
            found.add(path.join(dir, entry.name));
          } else if (
            depth > 0 &&
            entry.isDirectory() &&
            !['node_modules', 'dist', 'target', '.git'].includes(entry.name)
          ) {
            scanDir(path.join(dir, entry.name), depth - 1);
          }
        }
      };

      for (const dir of dirsToScan) {
        scanDir(dir, 1);
      }
      return Array.from(found);
    };

    const discoverAndPostComponents = async () => {
      const manifestDefs: CustomComponentDef[] = [...importedManifestDefs];
      const workspaceDefs: CustomComponentDef[] = [];
      const seenManifestPaths = new Set<string>();

      // 1a. Direct filesystem scan (works even in single-file mode or right after writeFile)
      for (const filePath of collectLocalManifestFiles()) {
        seenManifestPaths.add(path.normalize(filePath).toLowerCase());
        try {
          const text = fs.readFileSync(filePath, 'utf8');
          manifestDefs.push(...parseComponentManifest(text));
        } catch {
          // Ignore malformed manifest files
        }
      }

      // 1b. Workspace-wide findFiles scan for deeper manifests
      const manifestUris = await vscode.workspace.findFiles(
        '**/*bloodform.components.json',
        '{**/node_modules/**,**/dist/**,**/target/**}',
        50,
      );
      for (const uri of manifestUris) {
        const norm = path.normalize(uri.fsPath).toLowerCase();
        if (seenManifestPaths.has(norm)) continue;
        seenManifestPaths.add(norm);
        try {
          const bytes = await vscode.workspace.fs.readFile(uri);
          manifestDefs.push(...parseComponentManifest(Buffer.from(bytes).toString('utf8')));
        } catch {
          // Ignore malformed manifest files
        }
      }

      // 2. Scan workspace *.blood files for functions taking `mut v: ui.View<...>`
      const bloodUris = await vscode.workspace.findFiles(
        '**/*.blood',
        '{**/node_modules/**,**/dist/**,**/target/**,**/*_view.blood,**/*_tests.blood}',
        150,
      );
      for (const uri of bloodUris) {
        try {
          const bytes = await vscode.workspace.fs.readFile(uri);
          workspaceDefs.push(...parseBloodComponentsFromSource(Buffer.from(bytes).toString('utf8')));
        } catch {
          // Ignore unreadable files
        }
      }

      const merged = mergeCustomComponents(manifestDefs, workspaceDefs);
      const msg: ExtensionToWebviewMessage = {
        type: 'componentsLoaded',
        components: merged,
      };
      webviewPanel.webview.postMessage(msg);
    };

    const generateFiles = async (formDoc: BFormDocument, showToast: boolean) => {
      const dir = path.dirname(document.uri.fsPath);
      const base = toSnakeCase(formDoc.formName);
      const viewPath = path.join(dir, `${base}_view.blood`);
      const handlerPath = path.join(dir, `${base}.blood`);

      const viewCode = generateViewBlood(formDoc);
      await vscode.workspace.fs.writeFile(
        vscode.Uri.file(viewPath),
        Buffer.from(viewCode, 'utf8'),
      );

      // Create user handler file only once if it does not exist yet
      try {
        await vscode.workspace.fs.stat(vscode.Uri.file(handlerPath));
      } catch {
        const handlerCode = generateHandlerBlood(formDoc);
        await vscode.workspace.fs.writeFile(
          vscode.Uri.file(handlerPath),
          Buffer.from(handlerCode, 'utf8'),
        );
      }

      const msg: ExtensionToWebviewMessage = {
        type: 'codeGenerated',
        viewFile: path.basename(viewPath),
        previewCode: viewCode,
      };
      webviewPanel.webview.postMessage(msg);

      if (showToast) {
        vscode.window.showInformationMessage(`BloodForm generated ${path.basename(viewPath)}`);
      }
      return { viewPath, handlerPath };
    };

    const changeSub = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() !== document.uri.toString()) return;
      if (lastWrittenJson !== null && e.document.getText() === lastWrittenJson) {
        return;
      }
      lastWrittenJson = null;
      postDocument();
    });

    const saveSub = vscode.workspace.onDidSaveTextDocument((saved) => {
      if (saved.uri.toString() === document.uri.toString()) {
        const parsed = this.parseDocument(saved);
        void generateFiles(parsed, false);
      } else if (
        saved.uri.fsPath.endsWith('bloodform.components.json') ||
        (saved.uri.fsPath.endsWith('.blood') && !saved.uri.fsPath.endsWith('_view.blood'))
      ) {
        void discoverAndPostComponents();
      }
    });

    const msgSub = webviewPanel.webview.onDidReceiveMessage(
      async (message: WebviewToExtensionMessage) => {
        switch (message.type) {
          case 'ready': {
            postDocument();
            const parsed = this.parseDocument(document);
            const previewMsg: ExtensionToWebviewMessage = {
              type: 'codeGenerated',
              viewFile: `${toSnakeCase(parsed.formName)}_view.blood`,
              previewCode: generateViewBlood(parsed),
            };
            webviewPanel.webview.postMessage(previewMsg);
            await discoverAndPostComponents();
            break;
          }
          case 'refreshComponents': {
            await discoverAndPostComponents();
            break;
          }
          case 'createManifest': {
            const libInput = await vscode.window.showInputBox({
              prompt: 'Custom UI library name',
              value: 'MyUI',
              placeHolder: 'MyUI',
            });
            if (!libInput) break;

            const targetRoot =
              vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ??
              path.dirname(document.uri.fsPath);
            const libSlug = toSnakeCase(libInput);
            const destName =
              libSlug && libSlug !== 'custom'
                ? `${libSlug}.bloodform.components.json`
                : 'bloodform.components.json';
            const destUri = vscode.Uri.file(path.join(targetRoot, destName));

            const template = JSON.stringify(
              {
                library: libInput.trim(),
                components: [
                  {
                    id: `${libSlug || 'custom'}.my_component`,
                    label: 'My Component',
                    call: `${libSlug || 'custom'}.my_component`,
                    description: 'Describe your custom Blood UI component here',
                    isContainer: false,
                    takesKey: true,
                    previewKind: 'box',
                    props: [
                      { name: 'label', type: 'str', default: 'Hello' },
                    ],
                  },
                ],
              },
              null,
              2,
            ) + '\n';

            await vscode.workspace.fs.writeFile(destUri, Buffer.from(template, 'utf8'));
            const manifestDoc = await vscode.workspace.openTextDocument(destUri);
            await vscode.window.showTextDocument(manifestDoc, vscode.ViewColumn.Beside);
            await discoverAndPostComponents();
            vscode.window.showInformationMessage(`Created ${destName}`);
            break;
          }
          case 'importManifest': {
            const picked = await vscode.window.showOpenDialog({
              canSelectMany: false,
              openLabel: 'Import Component Manifest',
              filters: { 'BloodForm Manifest JSON': ['json'] },
            });
            if (!picked || picked.length === 0) break;

            try {
              const rawBytes = await vscode.workspace.fs.readFile(picked[0]);
              const rawText = Buffer.from(rawBytes).toString('utf8');
              const parsed = parseComponentManifest(rawText);
              if (parsed.length === 0) {
                vscode.window.showWarningMessage(
                  'Selected JSON has no valid "components" array.',
                );
                break;
              }

              const targetRoot =
                vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ??
                path.dirname(document.uri.fsPath);
              const libSlug = toSnakeCase(parsed[0].category || 'custom');
              const destName =
                libSlug && libSlug !== 'custom'
                  ? `${libSlug}.bloodform.components.json`
                  : 'bloodform.components.json';
              const destPath = path.join(targetRoot, destName);

              await vscode.workspace.fs.writeFile(
                vscode.Uri.file(destPath),
                Buffer.from(rawText, 'utf8'),
              );
              importedManifestDefs.push(...parsed);
              await discoverAndPostComponents();
              vscode.window.showInformationMessage(
                `Imported ${parsed.length} component(s) into ${destName}`,
              );
            } catch (err) {
              vscode.window.showErrorMessage(
                `Failed to import manifest: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
            break;
          }
          case 'updateDocument': {
            const json = JSON.stringify(message.document, null, 2) + '\n';
            const previewMsg: ExtensionToWebviewMessage = {
              type: 'codeGenerated',
              viewFile: `${toSnakeCase(message.document.formName)}_view.blood`,
              previewCode: generateViewBlood(message.document),
            };
            webviewPanel.webview.postMessage(previewMsg);

            if (json === document.getText()) return;

            lastWrittenJson = json;
            editQueue = editQueue.then(async () => {
              if (json === document.getText()) return;
              const edit = new vscode.WorkspaceEdit();
              const fullRange = new vscode.Range(
                document.positionAt(0),
                document.positionAt(document.getText().length),
              );
              edit.replace(document.uri, fullRange, json);
              await vscode.workspace.applyEdit(edit);
            });
            await editQueue;
            break;
          }
          case 'generateNow': {
            await generateFiles(message.document, true);
            break;
          }
          case 'generateTests': {
            await generateFiles(message.document, false);
            const dir = path.dirname(document.uri.fsPath);
            const base = toSnakeCase(message.document.formName);
            const testPath = path.join(dir, `${base}_tests.blood`);
            await vscode.workspace.fs.writeFile(
              vscode.Uri.file(testPath),
              Buffer.from(generateTestsBlood(message.document), 'utf8'),
            );
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(testPath));
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
            vscode.window.showInformationMessage(`Generated ${base}_tests.blood`);
            break;
          }
          case 'openGeneratedFile': {
            const parsed = this.parseDocument(document);
            const { viewPath } = await generateFiles(parsed, false);
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(viewPath));
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
            break;
          }
          case 'openHandlerFile': {
            const parsed = this.parseDocument(document);
            const { handlerPath } = await generateFiles(parsed, false);
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(handlerPath));
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
            break;
          }
          case 'goToHandler': {
            const { handlerPath } = await generateFiles(message.document, false);
            const uri = vscode.Uri.file(handlerPath);
            const bytes = await vscode.workspace.fs.readFile(uri);
            const source = Buffer.from(bytes).toString('utf8');
            const msgType = getMsgTypeName(message.document);
            const patch = ensureMessageHandlerArm(source, msgType, message.msgName, message.payload);
            if (patch.inserted) {
              await vscode.workspace.fs.writeFile(uri, Buffer.from(patch.content, 'utf8'));
            }
            const doc = await vscode.workspace.openTextDocument(uri);
            const editor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
            const pos = new vscode.Position(patch.line, Math.max(0, doc.lineAt(patch.line).text.length - 1));
            editor.selection = new vscode.Selection(pos, pos);
            editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
            break;
          }
          case 'runBloodCheck': {
            await generateFiles(message.document, false);
            const dir = path.dirname(document.uri.fsPath);
            const pkgRoot = findBloodPackageRoot(dir);
            if (!pkgRoot) {
              const res: ExtensionToWebviewMessage = {
                type: 'checkResult',
                ok: false,
                output: 'No package.blood found above this form. Run "BloodForm: New App" to scaffold one.',
              };
              webviewPanel.webview.postMessage(res);
              return;
            }
            const res = await runBloodCli(['check'], pkgRoot);
            webviewPanel.webview.postMessage({
              type: 'checkResult',
              ok: res.ok,
              output: res.output,
            } satisfies ExtensionToWebviewMessage);
            break;
          }
          case 'runBloodApp': {
            await generateFiles(message.document, false);
            const dir = path.dirname(document.uri.fsPath);
            const pkgRoot = findBloodPackageRoot(dir);
            if (!pkgRoot) {
              vscode.window.showWarningMessage(
                'No package.blood found above this form. Run "BloodForm: New App" first.',
              );
              return;
            }
            const term = getBloodTerminal(pkgRoot);
            term.show(true);
            term.sendText('blood run');
            break;
          }
        }
      },
    );

    webviewPanel.onDidDispose(() => {
      changeSub.dispose();
      saveSub.dispose();
      msgSub.dispose();
    });
  }

  private parseDocument(document: vscode.TextDocument): BFormDocument {
    const raw = document.getText().trim();
    const baseName = toSnakeCase(
      path.basename(document.uri.fsPath).replace(/\.bform\.json$/i, ''),
    );
    if (!raw) {
      return createDefaultForm(baseName);
    }
    try {
      const parsed = JSON.parse(raw) as BFormDocument;
      if (parsed && parsed.schemaVersion === 1 && parsed.root) {
        return parsed;
      }
    } catch {
      // Fall through to default document
    }
    return createDefaultForm(baseName);
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'webview.js'),
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'webview.css'),
    );
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data:;" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link href="${styleUri}" rel="stylesheet" />
  <title>BloodForm</title>
</head>
<body>
  <div id="app"></div>
  <script type="module" nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
