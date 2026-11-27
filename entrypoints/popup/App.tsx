import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useLayoutEffect,
  useMemo,
} from 'react';
import {
  getLastFolderId,
  getRecentBookmarkFolders,
  folderExists,
  type RecentFolder,
} from '@/lib/bookmark-storage';
import {
  createBookmark,
  getBookmarkInsertIndex,
} from '@/lib/bookmark-api';
import { saveBookmarkChanges } from '@/lib/bookmark-form';
import { focusBookmarkTitle } from '@/lib/bookmark-form-focus';
import { buildFolderTree, findFolderNode } from '@/lib/folder-tree';
import { toast, Toaster } from '@/components/ui/toast';
import { FolderPickerPanel } from '@/components/FolderPicker/FolderPickerPanel';
import { useFolderPicker } from '@/hooks/useFolderPicker';
import { ScrollableTextarea } from '@/components/ScrollableTextarea';
import { BookmarkFormFields } from '@/components/BookmarkFormFields';
import { Button } from '@/components/ui/button';
import { useSettings, type InsertPosition } from '@/hooks/useSettings';
import { cn } from '@/lib/utils';
import { BookmarkFolderField } from '@/components/BookmarkFolderField';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { InsertPositionField } from '@/components/InsertPositionField';
type View = 'compact' | 'tree';

const ROOT_NAMES: Record<string, string> = {
  '1': '书签栏',
  '2': '其他书签',
  '3': '移动设备书签',
};

export default function App() {
  // Current bookmark info
  const [bookmarkId, setBookmarkId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [folderId, setFolderId] = useState('1');
  const [initialFolderId, setInitialFolderId] = useState('1');
  const [folderName, setFolderName] = useState('书签栏');
  const [loading, setLoading] = useState(true);
  const [isNewBookmark, setIsNewBookmark] = useState(false);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const [position, setPosition] = useState<InsertPosition>('bottom');

  // Recent folders dropdown
  const [recentFolders, setRecentFolders] = useState<RecentFolder[]>([]);
  const [dropdownExpanded, setDropdownExpanded] = useState(false);
  const dropdownOpenRef = useRef(false);

  // Tree view (expanded "更多")
  const [view, setView] = useState<View>('compact');
  useLayoutEffect(() => {
    if (loading || view !== 'compact') return;
    focusBookmarkTitle(titleInputRef.current, null);
  }, [loading, view]);
  const sourceIds = useMemo(() => bookmarkId ? [bookmarkId] : [], [bookmarkId]);
  const picker = useFolderPicker({
    active: view === 'tree',
    initialFolderId: folderId,
    sourceIds,
    onTreeChange: tree => {
      const folder = tree[0] && findFolderNode(buildFolderTree(tree[0]), folderId);
      if (folder) setFolderName(folder.title);
      void getRecentBookmarkFolders().then(setRecentFolders);
    },
  });
  const { selectedId } = picker;

  // ─── Init: load current tab bookmark ───
  useEffect(() => {
    (async () => {
      try {
        // 创建书签前读取持久化的插入位置设置。
        await useSettings.getState().load();
        const defaultPosition = useSettings.getState().bookmarkInsertPosition;
        setPosition(defaultPosition);

        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (
          !tab?.url ||
          tab.url.startsWith('chrome://') ||
          tab.url.startsWith('chrome-extension://') ||
          tab.url === 'about:blank'
        ) {
          closingRef.current = true;
          window.close();
          return;
        }

        const [existingBookmark] = await chrome.bookmarks.search({ url: tab.url });

        let bm: chrome.bookmarks.BookmarkTreeNode;

        if (!existingBookmark) {
          // Not bookmarked → quick-add to last-used folder
          let targetFolderId = '1';
          try {
            const lastId = await getLastFolderId();
            if (await folderExists(lastId)) targetFolderId = lastId;
          } catch {
            /* fallback to 书签栏 */
          }

          const index = await getBookmarkInsertIndex(
            targetFolderId,
            defaultPosition
          );
          bm = await createBookmark(
            targetFolderId,
            tab.title || '',
            tab.url,
            index
          );
          setIsNewBookmark(true);
        } else {
          bm = existingBookmark;
        }

        setBookmarkId(bm.id);
        setTitle(bm.title);
        setUrl(bm.url || tab.url);
        setFolderId(bm.parentId || '1');
        setInitialFolderId(bm.parentId || '1');

        // Resolve folder name
        const parentId = bm.parentId || '1';
        if (ROOT_NAMES[parentId]) {
          setFolderName(ROOT_NAMES[parentId]);
        } else {
          try {
            const [parent] = await chrome.bookmarks.get(parentId);
            setFolderName(parent?.title || '未知文件夹');
          } catch {
            setFolderName('未知文件夹');
          }
        }

        // Load recent folders from actual Chrome bookmarks data
        const recent = await getRecentBookmarkFolders();
        setRecentFolders(recent);
      } catch (err) {
        console.error('[Bookmark Pro Popup] init error:', err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // ─── Handlers ───
  const handleSelectFolder = useCallback((folder: RecentFolder) => {
    setFolderId(folder.id);
    setFolderName(folder.title);
  }, []);

  const persistBookmarkChanges = useCallback(
    async (nextFolderId?: string) => {
      if (!bookmarkId) return;
      const targetFolderId = nextFolderId ?? folderId;
      try {
        await saveBookmarkChanges({
          id: bookmarkId,
          title,
          url,
          parentId: targetFolderId,
          position,
          reposition: isNewBookmark,
        });
      } catch (err) {
        console.error('[Bookmark Pro Popup] save error:', err);
      }
    },
    [bookmarkId, title, url, folderId, position, isNewBookmark]
  );

  const saveChanges = useCallback(async () => {
    await persistBookmarkChanges(view === 'tree' ? selectedId ?? folderId : folderId);
  }, [persistBookmarkChanges, view, selectedId, folderId]);

  const handleDone = useCallback(async () => {
    closingRef.current = true;
    await saveChanges();
    window.close();
  }, [saveChanges]);

  const handleLocateInSidepanel = useCallback(
    async (nextFolderId?: string) => {
      if (!bookmarkId) return;

      try {
        const currentWindow = await chrome.windows.getCurrent();
        if (typeof currentWindow.id !== 'number') {
          throw new Error('Unable to resolve current window ID.');
        }

        closingRef.current = true;
        await chrome.runtime.sendMessage({
          type: 'PREPARE_LOCATE_BOOKMARK_FROM_POPUP',
          windowId: currentWindow.id,
        });
        await persistBookmarkChanges(nextFolderId);
        await chrome.runtime.sendMessage({
          type: 'LOCATE_BOOKMARK_FROM_POPUP',
          nodeId: bookmarkId,
        });
        window.close();
      } catch (err) {
        closingRef.current = false;
        console.error('[Bookmark Pro Popup] locate in sidepanel error:', err);
        toast.add({
          title: '无法在侧栏中定位该书签',
          description: '请稍后重试。',
          timeout: 3000,
        });
      }
    },
    [bookmarkId, persistBookmarkChanges]
  );

  // Auto-save when popup loses focus / closes (matches browser native behavior)
  const saveRef = useRef(saveChanges);
  saveRef.current = saveChanges;
  const closingRef = useRef(false);
  useEffect(() => {
    const handleUnload = () => {
      if (!closingRef.current) saveRef.current();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && !closingRef.current)
        saveRef.current();
    };
    window.addEventListener('beforeunload', handleUnload);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Enter key confirms and closes (skip when renaming a tree node)
  const handleDoneRef = useRef(handleDone);
  handleDoneRef.current = handleDone;
  const handleTreeDoneRef = useRef<(() => Promise<void>) | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const editingIdRef = useRef(picker.editingId);
  editingIdRef.current = picker.editingId;
  const createFolderDialogOpenRef = useRef(picker.createOpen);
  createFolderDialogOpenRef.current = picker.createOpen;
  const contextMenuIdRef = useRef(picker.contextMenuId);
  contextMenuIdRef.current = picker.contextMenuId;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (
        e.key !== 'Enter' ||
        (viewRef.current === 'tree' && (editingIdRef.current || createFolderDialogOpenRef.current || contextMenuIdRef.current)) ||
        e.isComposing ||
        dropdownOpenRef.current ||
        target?.closest('[data-slot="toggle-group"]') ||
        target?.closest('[data-slot="dialog-content"]')
      ) {
        return;
      }
      e.preventDefault();
      if (viewRef.current === 'tree') handleTreeDoneRef.current?.();
      else handleDoneRef.current();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleRemove = useCallback(async () => {
    if (!bookmarkId) return;
    closingRef.current = true;
    try {
      await chrome.bookmarks.remove(bookmarkId);
    } catch (err) {
      console.error('[Bookmark Pro Popup] remove error:', err);
    }
    window.close();
  }, [bookmarkId]);

  const handleShowTree = () => {
    setDropdownExpanded(false);
    dropdownOpenRef.current = false;
    setView('tree');
  };

  const handleTreeDone = useCallback(async () => {
    if (!selectedId || !bookmarkId) return;
    closingRef.current = true;
    try {
      await persistBookmarkChanges(selectedId);
    } catch (err) {
      console.error('[Bookmark Pro Popup] tree-move error:', err);
    }
    window.close();
  }, [selectedId, bookmarkId, persistBookmarkChanges]);
  handleTreeDoneRef.current = handleTreeDone;

  // ─── Render ───
  if (loading) {
    return <div className="w-[400px] min-h-[188px] bg-background" />;
  }

  // ─── Tree view ───
  if (view === 'tree') {
    return (
      <div className="w-[400px] h-[600px] flex flex-col overflow-hidden">
        <div className="shrink-0 px-3 pt-3 pb-2">
          <h2 className="text-sm font-medium">
            {isNewBookmark ? '已添加书签' : '编辑书签'} — 更多
          </h2>
        </div>
        <FieldGroup className="shrink-0 gap-2 px-3">
          <BookmarkFormFields
            idPrefix="popup-tree"
            title={title}
            url={url}
            onTitleChange={setTitle}
            onUrlChange={setUrl}
          />
        </FieldGroup>
        <FolderPickerPanel picker={picker} className="flex-1 px-3 pt-2" autoFocusSearch />
        {(isNewBookmark || (selectedId !== null && selectedId !== initialFolderId)) && (
          <FieldGroup className="shrink-0 px-3 pt-2">
            <InsertPositionField value={position} onChange={setPosition} />
          </FieldGroup>
        )}
        <div className="shrink-0 flex items-center gap-2 px-3 py-2">
          <Button
            variant="outline"
            size="sm"

            onClick={() => setView('compact')}
          >
            返回
          </Button>
          <Button
            variant="outline"
            size="sm"

            onClick={() => void handleLocateInSidepanel(selectedId ?? folderId)}
            disabled={!bookmarkId || !selectedId}
          >
            侧栏定位
          </Button>
          <div className="flex-1" />
          <Button variant="destructive" size="sm" onClick={handleRemove}>
            删除
          </Button>
          <Button
            size="sm"

            onClick={handleTreeDone}
            disabled={!selectedId}
          >
            完成
          </Button>
        </div>
        <Toaster />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'w-[400px] flex flex-col gap-4 p-4',
        dropdownExpanded && 'min-h-[520px]'
      )}
    >
      <h2 className="text-sm font-medium">
        {isNewBookmark ? '已添加书签' : '编辑书签'}
      </h2>
      <FieldGroup className="gap-3">
        <Field>
          <FieldLabel htmlFor="popup-title">名称</FieldLabel>
          <ScrollableTextarea
            id="popup-title"
            ref={titleInputRef}
            rows={2}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <BookmarkFolderField
          folderId={folderId}
          folderName={folderName}
          recentFolders={recentFolders}
          onChange={handleSelectFolder}
          onOpenChange={(open) => { dropdownOpenRef.current = open; }}
          onExpandedChange={setDropdownExpanded}
        />
        {(isNewBookmark || folderId !== initialFolderId) && (
          <InsertPositionField value={position} onChange={setPosition} />
        )}
      </FieldGroup>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={handleShowTree}>
          更多
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleLocateInSidepanel()}
          disabled={!bookmarkId}
        >
          侧栏定位
        </Button>
        <div className="flex-1" />
        <Button variant="destructive" size="sm" onClick={handleRemove}>
          删除
        </Button>
        <Button size="sm" onClick={handleDone}>
          完成
        </Button>
      </div>
      <Toaster />
    </div>
  );
}
