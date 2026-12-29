import * as vscode from 'vscode';
import * as path from 'node:path';
import { hasBloodUiDrawFunction } from '../shared/bloodImporter';
import { BloodFormEditorProvider } from './editorProvider';

export type FormTreeItemKind = 'group' | 'bform' | 'blood_ui' | 'empty';

export class FormTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly itemKind: FormTreeItemKind,
    collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly resourceUri?: vscode.Uri,
  ) {
    super(label, collapsibleState);
    this.contextValue = itemKind;

    if (itemKind === 'bform' && resourceUri) {
      this.description = vscode.workspace.asRelativePath(path.dirname(resourceUri.fsPath), false);
      this.iconPath = new vscode.ThemeIcon('window');
      this.tooltip = `Open ${label} in BloodForm Designer`;
      this.command = {
        command: 'vscode.openWith',
        title: 'Open in BloodForm',
        arguments: [resourceUri, BloodFormEditorProvider.viewType],
      };
    } else if (itemKind === 'blood_ui' && resourceUri) {
      this.description = 'Import to BloodForm';
      this.iconPath = new vscode.ThemeIcon('file-code');
      this.tooltip = `Click to import ${label} into a *.bform.json visual form`;
      this.command = {
        command: 'bloodform.importFromBlood',
        title: 'Import from .blood',
        arguments: [resourceUri],
      };
    } else if (itemKind === 'group') {
      this.iconPath = new vscode.ThemeIcon('folder');
    }
  }
}

export class BloodFormsTreeProvider implements vscode.TreeDataProvider<FormTreeItem> {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<FormTreeItem | undefined | void>();
  public readonly onDidChangeTreeData = this.onDidChangeEmitter.event;

  private bformUris: vscode.Uri[] = [];
  private bloodUiUris: vscode.Uri[] = [];
  private loaded = false;

  public refresh(): void {
    this.loaded = false;
    this.onDidChangeEmitter.fire();
  }

  private async scanWorkspace(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;

    const exclude = '{**/node_modules/**,**/dist/**,**/target/**,**/.git/**}';
    const bforms = await vscode.workspace.findFiles('**/*.bform.json', exclude, 100);
    bforms.sort((a, b) => a.fsPath.localeCompare(b.fsPath));
    this.bformUris = bforms;

    const existingBases = new Set(
      bforms.map((u) => path.join(path.dirname(u.fsPath), path.basename(u.fsPath, '.bform.json')).toLowerCase()),
    );

    const bloodFiles = await vscode.workspace.findFiles('**/*.blood', exclude, 200);
    const detected: vscode.Uri[] = [];
    for (const uri of bloodFiles) {
      const baseName = path.basename(uri.fsPath);
      if (baseName.endsWith('_tests.blood') || baseName === 'package.blood' || baseName === 'workspace.blood') {
        continue;
      }
      // Skip auto-generated *_view.blood if its matching *.bform.json already exists
      if (baseName.endsWith('_view.blood')) {
        const stem = path.join(path.dirname(uri.fsPath), baseName.replace(/_view\.blood$/i, '')).toLowerCase();
        if (existingBases.has(stem)) continue;
      }
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const text = Buffer.from(bytes).toString('utf8');
        if (hasBloodUiDrawFunction(text)) {
          detected.push(uri);
        }
      } catch {
        // Ignore unreadable files
      }
    }
    detected.sort((a, b) => a.fsPath.localeCompare(b.fsPath));
    this.bloodUiUris = detected;
  }

  public getTreeItem(element: FormTreeItem): vscode.TreeItem {
    return element;
  }

  public async getChildren(element?: FormTreeItem): Promise<FormTreeItem[]> {
    await this.scanWorkspace();

    if (!element) {
      return [
        new FormTreeItem(
          `Forms (${this.bformUris.length})`,
          'group',
          vscode.TreeItemCollapsibleState.Expanded,
        ),
        new FormTreeItem(
          `Premade Blood UI (${this.bloodUiUris.length})`,
          'group',
          vscode.TreeItemCollapsibleState.Expanded,
        ),
      ];
    }

    if (element.label.startsWith('Forms (')) {
      if (this.bformUris.length === 0) {
        return [new FormTreeItem('No *.bform.json files yet', 'empty', vscode.TreeItemCollapsibleState.None)];
      }
      return this.bformUris.map(
        (uri) => new FormTreeItem(path.basename(uri.fsPath), 'bform', vscode.TreeItemCollapsibleState.None, uri),
      );
    }

    if (element.label.startsWith('Premade Blood UI (')) {
      if (this.bloodUiUris.length === 0) {
        return [new FormTreeItem('No premade UI *.blood files found', 'empty', vscode.TreeItemCollapsibleState.None)];
      }
      return this.bloodUiUris.map(
        (uri) => new FormTreeItem(path.basename(uri.fsPath), 'blood_ui', vscode.TreeItemCollapsibleState.None, uri),
      );
    }

    return [];
  }
}
