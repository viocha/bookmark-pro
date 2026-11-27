// 共享文件夹树类型和工具

import { isFolder, isProtectedNode } from '@/lib/bookmark-api';

export interface FolderNode {
  id: string;
  title: string;
  children: FolderNode[];
  parentId?: string;
  childCount: number;
  folderType?: chrome.bookmarks.BookmarkTreeNode['folderType'];
  unmodifiable?: chrome.bookmarks.BookmarkTreeNode['unmodifiable'];
}

export function buildFolderTree(node: chrome.bookmarks.BookmarkTreeNode, inheritedManaged = false): FolderNode[] {
  if (!node.children) return [];
  const managed = inheritedManaged || !!node.unmodifiable || node.folderType === 'managed';
  return node.children
    .filter((c) => isFolder(c))
    .map((c) => ({
      id: c.id,
      title: c.title || (isProtectedNode(c) ? ({ '1': '书签栏', '2': '其他书签', '3': '移动设备书签' }[c.id] ?? c.id) : '(无标题)'),
      children: buildFolderTree(c, managed),
      parentId: c.parentId,
      childCount: c.children?.length ?? 0,
      folderType: c.folderType,
      unmodifiable: managed ? 'managed' : c.unmodifiable,
    }));
}

export function getAncestorIds(folders: FolderNode[], targetId: string): Set<string> {
  const ids = new Set<string>();
  const find = (nodes: FolderNode[], path: string[]): boolean => {
    for (const node of nodes) {
      if (node.id === targetId) {
        path.forEach((id) => ids.add(id));
        return true;
      }
      if (find(node.children, [...path, node.id])) return true;
    }
    return false;
  };
  find(folders, []);
  return ids;
}

export function getDescendantIds(nodes: FolderNode[]): Set<string> {
  const ids = new Set<string>();
  const collect = (ns: FolderNode[]) => {
    for (const n of ns) {
      ids.add(n.id);
      collect(n.children);
    }
  };
  collect(nodes);
  return ids;
}

export function findFolderNode(nodes: FolderNode[], id: string): FolderNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findFolderNode(n.children, id);
    if (found) return found;
  }
  return null;
}

/** Filter folder tree by search query — keep matching nodes and their ancestors */
export function filterFolderTree(nodes: FolderNode[], query: string): FolderNode[] {
  const q = query.toLowerCase();
  const filter = (ns: FolderNode[]): FolderNode[] => {
    const result: FolderNode[] = [];
    for (const n of ns) {
      const filteredChildren = filter(n.children);
      if (n.title.toLowerCase().includes(q) || filteredChildren.length > 0) {
        result.push({ ...n, children: filteredChildren });
      }
    }
    return result;
  };
  return filter(nodes);
}

/** Collect all node IDs in a folder tree */
export function collectAllIds(nodes: FolderNode[]): Set<string> {
  const ids = new Set<string>();
  const walk = (ns: FolderNode[]) => {
    for (const n of ns) {
      ids.add(n.id);
      walk(n.children);
    }
  };
  walk(nodes);
  return ids;
}

/** 移动目标不能位于自身子树；删除不能影响待处理的书签或文件夹。 */
export function getFolderPickerConstraints(
  tree: chrome.bookmarks.BookmarkTreeNode[],
  sourceIds: ReadonlySet<string>,
  initialFolderId: string,
) {
  const disabledIds = new Set<string>();
  const deleteDisabledIds = new Set<string>();
  function visit(node: chrome.bookmarks.BookmarkTreeNode, excluded: boolean, readOnly: boolean): boolean {
    const source = sourceIds.has(node.id);
    const folder = isFolder(node);
    const blocked = excluded || (folder && source);
    const managed = readOnly || !!node.unmodifiable || node.folderType === 'managed';
    if (folder && (blocked || managed)) disabledIds.add(node.id);
    let containsSource = source || node.id === initialFolderId;
    for (const child of node.children ?? []) {
      if (visit(child, blocked, managed)) containsSource = true;
    }
    if (folder && (containsSource || managed || isProtectedNode(node))) {
      deleteDisabledIds.add(node.id);
    }
    return containsSource;
  }
  for (const node of tree) visit(node, false, false);
  return { disabledIds, deleteDisabledIds };
}
