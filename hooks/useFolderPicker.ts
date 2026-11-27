import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createBookmark, getBookmarkTree, removeBookmarkTree, updateBookmark } from '@/lib/bookmark-api';
import { buildFolderTree, collectAllIds, filterFolderTree, findFolderNode, getAncestorIds, getFolderPickerConstraints } from '@/lib/folder-tree';
import { useSettings, type InsertPosition } from '@/hooks/useSettings';
import { toast } from '@/components/ui/toast';

const EMPTY_IDS: readonly string[] = [];

interface FolderPickerOptions {
  active: boolean;
  initialFolderId: string;
  sourceIds?: readonly string[];
  onTreeChange?: (tree: chrome.bookmarks.BookmarkTreeNode[]) => void;
}

export function useFolderPicker({
  active,
  initialFolderId,
  sourceIds = EMPTY_IDS,
  onTreeChange,
}: FolderPickerOptions) {
  const [tree, setTree] = useState<chrome.bookmarks.BookmarkTreeNode[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState(new Set<string>());
  const [search, setSearch] = useState('');
  const [revealId, setRevealId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [contextMenuId, setContextMenuId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [createTitle, setCreateTitle] = useState('');
  const [createPosition, setCreatePosition] = useState<InsertPosition>('bottom');
  const [creating, setCreating] = useState(false);
  const session = useRef(0);
  const activeRef = useRef(active);
  const onTreeChangeRef = useRef(onTreeChange);
  onTreeChangeRef.current = onTreeChange;

  // 仅打开时初始化；刷新目录树时保留选择、展开和搜索状态。
  useLayoutEffect(() => {
    activeRef.current = active;
    const revision = ++session.current;
    if (!active) return;
    setReady(false);
    setFailed(false);
    setSelected(null);
    setSearch('');
    setRevealId(null);
    setEditingId(null);
    setEditingTitle('');
    setContextMenuId(null);
    setCreateOpen(false);
    setCreating(false);
    void getBookmarkTree().then(data => {
      if (revision !== session.current) return;
      const folders = data[0] ? buildFolderTree(data[0]) : [];
      const target = findFolderNode(folders, initialFolderId) ? initialFolderId : null;
      setTree(data);
      setSelected(target);
      setExpandedIds(target ? new Set([...getAncestorIds(folders, target), target]) : new Set());
      setRevealId(target);
      setReady(true);
    }).catch(error => {
      if (revision !== session.current) return;
      console.error('[Bookmark Pro] load folder picker error:', error);
      setFailed(true);
      setReady(true);
      setTree([]);
      toast.add({ title: '无法加载文件夹', timeout: 3000 });
    });
    return () => { ++session.current; activeRef.current = false; };
  }, [active, initialFolderId]);

  const folderTree = useMemo(() => tree[0] ? buildFolderTree(tree[0]) : [], [tree]);
  const sourceSet = useMemo(() => new Set(sourceIds), [sourceIds]);
  const { disabledIds, deleteDisabledIds } = useMemo(
    () => getFolderPickerConstraints(tree, sourceSet, initialFolderId),
    [tree, sourceSet, initialFolderId],
  );
  const selectedFolder = ready && selected && !disabledIds.has(selected)
    ? findFolderNode(folderTree, selected)
    : null;
  const selectedId = selectedFolder?.id ?? null;

  const { displayTree, displayExpandedIds } = useMemo(() => {
    const query = search.trim();
    if (!query) return { displayTree: folderTree, displayExpandedIds: expandedIds };
    const filtered = filterFolderTree(folderTree, query);
    return { displayTree: filtered, displayExpandedIds: collectAllIds(filtered) };
  }, [folderTree, expandedIds, search]);

  const refreshTree = useCallback(async () => {
    const revision = session.current;
    const data = await getBookmarkTree();
    onTreeChangeRef.current?.(data);
    if (revision !== session.current || !activeRef.current) return null;
    setTree(data);
    return data[0] ? buildFolderTree(data[0]) : [];
  }, []);

  const selectFolder = (id: string) => {
    if (!disabledIds.has(id) && findFolderNode(folderTree, id)) setSelected(id);
  };
  const toggleFolder = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startCreate = (parentId: string) => {
    setCreateParentId(parentId);
    setCreateTitle('新建文件夹');
    setCreatePosition(useSettings.getState().folderInsertPosition);
    setCreateOpen(true);
  };
  const confirmCreate = async () => {
    if (!createParentId || !createTitle.trim() || creating) return;
    const revision = session.current;
    setCreating(true);
    try {
      const children = await chrome.bookmarks.getChildren(createParentId);
      const index = createPosition === 'top' ? 0 : children.filter(c => !c.url).length;
      const result = await createBookmark(createParentId, createTitle.trim(), undefined, index);
      const folders = await refreshTree();
      if (revision !== session.current || !folders) return;
      setCreateOpen(false);
      setSearch('');
      setExpandedIds(prev => new Set([...prev, ...getAncestorIds(folders, result.id)]));
      setSelected(result.id);
      setRevealId(result.id);
    } catch (error) {
      console.error('[Bookmark Pro] create folder error:', error);
      toast.add({ title: '新建文件夹失败', timeout: 3000 });
    } finally {
      if (revision === session.current) setCreating(false);
    }
  };

  const startRename = (id: string, title: string) => {
    setEditingId(id);
    setEditingTitle(title);
  };
  const cancelRename = () => {
    setEditingId(null);
    setEditingTitle('');
  };
  const commitRename = async () => {
    if (!editingId) return;
    const id = editingId;
    const title = editingTitle.trim();
    cancelRename();
    if (!title || title === findFolderNode(folderTree, id)?.title) return;
    try {
      await updateBookmark(id, { title });
      await refreshTree();
    } catch (error) {
      console.error('[Bookmark Pro] rename folder error:', error);
      toast.add({ title: '重命名失败', timeout: 3000 });
    }
  };

  const deleteFolder = async (id: string) => {
    if (deleteDisabledIds.has(id)) return;
    try {
      const [saved] = await chrome.bookmarks.getSubTree(id);
      if (!saved) return;
      // 以实际子树再次校验，防止目录变化后误删待处理项目。
      if (getFolderPickerConstraints([saved], sourceSet, initialFolderId).deleteDisabledIds.has(id)) return;
      await removeBookmarkTree(id);
      await refreshTree();
      const undoToastId = toast.add({
        title: '已删除文件夹',
        description: saved.title || '(无标题)',
        actionProps: {
          children: '撤销',
          onClick: async () => {
            toast.close(undoToastId);
            try {
              const restore = async (parentId: string, node: chrome.bookmarks.BookmarkTreeNode, index?: number) => {
                const restored = await createBookmark(parentId, node.title, node.url, index);
                for (const child of node.children ?? []) await restore(restored.id, child);
              };
              await restore(saved.parentId ?? '1', saved, saved.index);
              await refreshTree();
            } catch (error) {
              console.error('[Bookmark Pro] restore folder error:', error);
              toast.add({ title: '撤销删除失败', timeout: 3000 });
            }
          },
        },
        timeout: 5000,
      });
    } catch (error) {
      console.error('[Bookmark Pro] delete folder error:', error);
      toast.add({ title: '删除文件夹失败', timeout: 3000 });
    }
  };

  return {
    ready, failed, selectedId, selectedFolder, selectFolder,
    displayTree, displayExpandedIds, disabledIds, deleteDisabledIds,
    search, setSearch, revealId, finishReveal: () => setRevealId(null), toggleFolder,
    editingId, editingTitle, setEditingTitle, startRename, commitRename, cancelRename,
    contextMenuId, setContextMenuId,
    createOpen, setCreateOpen, createTitle, setCreateTitle, createPosition, setCreatePosition,
    creating, startCreate, confirmCreate, deleteFolder,
  };
}

export type FolderPicker = ReturnType<typeof useFolderPicker>;
