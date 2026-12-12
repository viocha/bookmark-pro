import type { RecentFolder } from '@/lib/bookmark-storage';
import type { FolderNode } from '@/lib/folder-tree';

export function buildBookmarkFolderOptions({
  currentFolder,
  recentFolders,
  folderTree,
  query,
  limit,
}: {
  currentFolder: RecentFolder;
  recentFolders: readonly RecentFolder[];
  folderTree: FolderNode[];
  query: string;
  limit: number;
}): RecentFolder[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();

  if (normalizedQuery) {
    const options: RecentFolder[] = [];
    const visit = (nodes: FolderNode[], parentPath: string) => {
      for (const node of nodes) {
        if (node.title.toLocaleLowerCase().includes(normalizedQuery)) {
          options.push({ id: node.id, title: node.title, path: parentPath });
        }
        visit(node.children, [parentPath, node.title].filter(Boolean).join(' / '));
      }
    };
    visit(folderTree, '');
    return options.slice(0, limit);
  }

  const recent = recentFolders.filter(folder => folder.id !== '0');
  const currentInRecent = recent.find(folder => folder.id === currentFolder.id);
  const currentInTree = findFolderPath(folderTree, currentFolder.id);
  const pinnedFolder: RecentFolder = {
    id: currentFolder.id,
    title: currentInTree?.folder.title ?? currentInRecent?.title ?? currentFolder.title,
    path: currentInRecent?.path ?? currentInTree?.parentPath ?? currentFolder.path,
  };

  const seen = new Set([pinnedFolder.id]);
  const options = [pinnedFolder];

  for (const folder of recent) {
    if (seen.has(folder.id)) continue;
    seen.add(folder.id);
    options.push(folder);
  }

  for (const node of folderTree) {
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    options.push({ id: node.id, title: node.title, path: '' });
  }

  return options.slice(0, limit);
}

function findFolderPath(
  nodes: FolderNode[],
  id: string,
  parentPath = '',
): { folder: FolderNode; parentPath: string } | null {
  for (const node of nodes) {
    if (node.id === id) return { folder: node, parentPath };
    const found = findFolderPath(
      node.children,
      id,
      [parentPath, node.title].filter(Boolean).join(' / '),
    );
    if (found) return found;
  }
  return null;
}
