import * as vscode from 'vscode';
import * as path from 'node:path';
import { BloodFormEditorProvider } from './editorProvider';
import { createDefaultForm, toKebabCase, toSnakeCase } from '../shared/schema';
import {
  generateHandlerBlood,
  generatePackageBlood,
  generateTestsBlood,
  generateViewBlood,
} from '../shared/codegen';

async function resolveTargetFolder(targetUri?: vscode.Uri): Promise<string | undefined> {
  if (targetUri) {
    const stat = await vscode.workspace.fs.stat(targetUri);
    return stat.type === vscode.FileType.Directory
      ? targetUri.fsPath
      : path.dirname(targetUri.fsPath);
  }
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(BloodFormEditorProvider.register(context));

  context.subscriptions.push(
    vscode.commands.registerCommand('bloodform.newForm', async (targetUri?: vscode.Uri) => {
      const nameInput = await vscode.window.showInputBox({
        prompt: 'Form name (snake_case)',
        value: 'main_menu',
        placeHolder: 'main_menu',
      });
      if (!nameInput) return;

      const formName = toSnakeCase(nameInput);
      const nsInput = await vscode.window.showInputBox({
        prompt: 'Blood namespace',
        value: 'app',
        placeHolder: 'app',
      });
      if (!nsInput) return;

      const folderPath = await resolveTargetFolder(targetUri);
      if (!folderPath) {
        vscode.window.showErrorMessage('Open a folder first to create a BloodForm.');
        return;
      }

      const doc = createDefaultForm(formName, nsInput.trim() || 'app');
      const formUri = vscode.Uri.file(path.join(folderPath, `${formName}.bform.json`));
      const viewUri = vscode.Uri.file(path.join(folderPath, `${formName}_view.blood`));
      const handlerUri = vscode.Uri.file(path.join(folderPath, `${formName}.blood`));

      await vscode.workspace.fs.writeFile(
        formUri,
        Buffer.from(JSON.stringify(doc, null, 2) + '\n', 'utf8'),
      );
      await vscode.workspace.fs.writeFile(
        viewUri,
        Buffer.from(generateViewBlood(doc), 'utf8'),
      );

      try {
        await vscode.workspace.fs.stat(handlerUri);
      } catch {
        await vscode.workspace.fs.writeFile(
          handlerUri,
          Buffer.from(generateHandlerBlood(doc), 'utf8'),
        );
      }

      await vscode.commands.executeCommand('vscode.openWith', formUri, BloodFormEditorProvider.viewType);
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('bloodform.newApp', async (targetUri?: vscode.Uri) => {
      const appInput = await vscode.window.showInputBox({
        prompt: 'Blood App folder / package name (kebab-case)',
        value: 'my-blood-app',
        placeHolder: 'my-blood-app',
      });
      if (!appInput) return;

      const baseFolder = await resolveTargetFolder(targetUri);
      if (!baseFolder) {
        vscode.window.showErrorMessage('Open a folder first to create a BloodForm App.');
        return;
      }

      const appName = toKebabCase(appInput);
      const appDir = path.join(baseFolder, appName);
      const srcDir = path.join(appDir, 'src');
      await vscode.workspace.fs.createDirectory(vscode.Uri.file(srcDir));

      const doc = createDefaultForm('main_menu', 'app');
      doc.window.title = appInput.trim();

      const pkgUri = vscode.Uri.file(path.join(appDir, 'package.blood'));
      const formUri = vscode.Uri.file(path.join(srcDir, 'main_menu.bform.json'));
      const viewUri = vscode.Uri.file(path.join(srcDir, 'main_menu_view.blood'));
      const handlerUri = vscode.Uri.file(path.join(srcDir, 'main_menu.blood'));
      const testsUri = vscode.Uri.file(path.join(srcDir, 'main_menu_tests.blood'));

      await vscode.workspace.fs.writeFile(pkgUri, Buffer.from(generatePackageBlood(appName, 'app'), 'utf8'));
      await vscode.workspace.fs.writeFile(formUri, Buffer.from(JSON.stringify(doc, null, 2) + '\n', 'utf8'));
      await vscode.workspace.fs.writeFile(viewUri, Buffer.from(generateViewBlood(doc), 'utf8'));
      await vscode.workspace.fs.writeFile(handlerUri, Buffer.from(generateHandlerBlood(doc), 'utf8'));
      await vscode.workspace.fs.writeFile(testsUri, Buffer.from(generateTestsBlood(doc), 'utf8'));

      const term = vscode.window.createTerminal({ name: 'BloodForm Setup', cwd: appDir });
      term.show(true);
      term.sendText('blood pkg lock && blood check');

      await vscode.commands.executeCommand('vscode.openWith', formUri, BloodFormEditorProvider.viewType);
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('bloodform.generateCode', async () => {
      const active = vscode.window.activeTextEditor?.document;
      if (!active || !active.uri.fsPath.endsWith('.bform.json')) {
        vscode.window.showInformationMessage('Open a *.bform.json file to generate Blood code.');
        return;
      }
      const parsed = JSON.parse(active.getText());
      const dir = path.dirname(active.uri.fsPath);
      const base = toSnakeCase(parsed.formName || 'form');
      const viewUri = vscode.Uri.file(path.join(dir, `${base}_view.blood`));
      await vscode.workspace.fs.writeFile(
        viewUri,
        Buffer.from(generateViewBlood(parsed), 'utf8'),
      );
      vscode.window.showInformationMessage(`Generated ${base}_view.blood`);
    }),
  );
}

export function deactivate(): void {}
