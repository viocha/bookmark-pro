import { useId, useMemo, useRef, useState } from 'react';
import { Folder } from 'lucide-react';
import { getBookmarkTree } from '@/lib/bookmark-api';
import { getRecentBookmarkFolders, folderExists, MAX_FOLDER_OPTIONS, type RecentFolder } from '@/lib/bookmark-storage';
import { buildFolderTree, findFolderNode, type FolderNode } from '@/lib/folder-tree';
import { getTruncatedTitleProps } from '@/lib/truncated-title';
import { Field, FieldLabel } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FolderPickerDialog } from '@/components/FolderPicker/FolderPickerDialog';
import {
  Combobox,
  ComboboxTrigger,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from '@/components/ui/combobox';

export function BookmarkFolderField({
  folderId,
  folderName: suppliedFolderName,
  bookmarkTree,
  recentFolders,
  onChange,
  onOpenChange,
  onExpandedChange,
  browse = false,
  sourceIds,
  onTreeChange,
}: {
  folderId: string;
  folderName?: string;
  bookmarkTree?: chrome.bookmarks.BookmarkTreeNode[];
  recentFolders?: RecentFolder[];
  onChange: (folder: RecentFolder) => void;
  onOpenChange?: (open: boolean) => void;
  onExpandedChange?: (expanded: boolean) => void;
  browse?: boolean;
  sourceIds?: readonly string[];
  onTreeChange?: (tree: chrome.bookmarks.BookmarkTreeNode[]) => void;
}) {
  const id = useId();
  const [browseOpen, setBrowseOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownOpenRef = useRef(false);
  const [dropdownSearch, setDropdownSearch] = useState('');
  const [loadedRecentFolders, setLoadedRecentFolders] = useState<RecentFolder[]>([]);
  const [loadedFolderTree, setFolderTree] = useState<FolderNode[]>([]);
  const folderTree = useMemo(
    () => bookmarkTree?.[0] ? buildFolderTree(bookmarkTree[0]) : loadedFolderTree,
    [bookmarkTree, loadedFolderTree],
  );
  const folderName = suppliedFolderName ?? findFolderNode(folderTree, folderId)?.title ?? '未知文件夹';

  const setOpen = (open: boolean) => {
    dropdownOpenRef.current = open;
    setDropdownOpen(open);
    onOpenChange?.(open);
  };

  const dropdownOptions = useMemo(() => {
    const query = dropdownSearch.trim().toLocaleLowerCase();
    if (!query) {
      const recent = (recentFolders ?? loadedRecentFolders).filter(folder => folder.id !== '0');
      const ids = new Set(recent.map(folder => folder.id));
      return [
        ...recent,
        ...folderTree.filter(node => !ids.has(node.id)).map(node => ({
          id: node.id, title: node.title, path: '',
        })),
      ].slice(0, MAX_FOLDER_OPTIONS);
    }
    const options: RecentFolder[] = [];
    const visit = (nodes: FolderNode[], parentPath: string) => {
      for (const node of nodes) {
        const title = node.title;
        if (title.toLocaleLowerCase().includes(query)) {
          options.push({ id: node.id, title, path: parentPath });
        }
        visit(node.children, [parentPath, title].filter(Boolean).join(' / '));
      }
    };
    visit(folderTree, '');
    return options.slice(0, MAX_FOLDER_OPTIONS);
  }, [dropdownSearch, recentFolders, loadedRecentFolders, folderTree]);

  const handleSelectFolder = async (folder: RecentFolder) => {
    if (!(await folderExists(folder.id))) return;
    onChange(folder);
    setOpen(false);
  };

  return (
    <Field>
      <FieldLabel htmlFor={id}>文件夹</FieldLabel>
      <div className="flex min-w-0 items-center gap-2">
        <Combobox<RecentFolder>
          items={dropdownOptions}
          value={{ id: folderId, title: folderName, path: '' }}
          isItemEqualToValue={(item, value) => item.id === value.id}
          itemToStringLabel={(item) => item.title}
          itemToStringValue={(item) => item.id}
          filter={null}
          autoHighlight
          open={dropdownOpen}
          inputValue={dropdownSearch}
          onInputValueChange={(value, details) => {
            if (details.reason === 'input-change') setDropdownSearch(value);
          }}
          onOpenChange={(open, details) => {
            // label 会转发一次按钮点击，由触发按钮统一处理开关，避免先关闭再打开。
            if (
              details.reason === 'outside-press' &&
              details.event.target instanceof Element &&
              details.event.target.closest<HTMLLabelElement>('label')?.htmlFor === id
            ) {
              details.cancel();
              return;
            }
            setOpen(open);
            if (open) {
              if (!recentFolders) void getRecentBookmarkFolders().then(setLoadedRecentFolders);
              onExpandedChange?.(true);
              if (!bookmarkTree?.[0]) {
                getBookmarkTree()
                  .then(([root]) => {
                    if (root) setFolderTree(buildFolderTree(root));
                  })
                  .catch(console.error);
              }
            }
          }}
          onOpenChangeComplete={(open) => {
            if (!open && !dropdownOpenRef.current) {
              setDropdownSearch('');
              onExpandedChange?.(false);
            }
          }}
          onValueChange={(folder) => {
            if (folder) void handleSelectFolder(folder);
          }}
        >
          <ComboboxTrigger
            id={id}
            render={
              <Button
                variant="outline"
                className="min-w-0 flex-1 justify-between"
              />
            }
          >
            <Folder data-icon="inline-start" />
            <span className="min-w-0 flex-1 text-left">
              <span className="block w-fit max-w-full truncate" {...getTruncatedTitleProps(folderName)}>{folderName}</span>
            </span>
          </ComboboxTrigger>
          <ComboboxContent className="flex h-72 min-w-0 flex-col">
            <ComboboxInput
              className="shrink-0"
              aria-label="搜索文件夹"
              placeholder="搜索文件夹…"
              showTrigger={false}
            />
            <ComboboxEmpty className="shrink-0">
              {dropdownSearch.trim()
                ? '未找到匹配的文件夹'
                : '暂无最近文件夹'}
            </ComboboxEmpty>
            <ScrollArea className="min-h-0 flex-1 [&>[data-slot=scroll-area-viewport]]:overscroll-contain">
              <ComboboxList className="max-h-none overflow-visible">
                {(folder: RecentFolder) => (
                  <ComboboxItem key={folder.id} value={folder}>
                    <Folder />
                    <div className="min-w-0 flex-1">
                      <div className="w-fit max-w-full truncate" {...getTruncatedTitleProps(folder.title)}>{folder.title}</div>
                      {folder.path && (
                        <div className="w-fit max-w-full truncate text-xs text-muted-foreground" {...getTruncatedTitleProps(folder.path)}>
                          {folder.path}
                        </div>
                      )}
                    </div>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ScrollArea>
          </ComboboxContent>
        </Combobox>
        {browse && (
          <FolderPickerDialog
            open={browseOpen}
            onOpenChange={setBrowseOpen}
            initialFolderId={folderId}
            sourceIds={sourceIds}
            onSelect={onChange}
            onTreeChange={onTreeChange}
          />
        )}
      </div>
    </Field>
  );
}
