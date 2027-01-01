import { useState, useLayoutEffect, useMemo } from 'react';
import { useBookmarkStore } from '@/hooks/useBookmarkStore';
import { isFolder, moveBookmark as apiMoveBookmark } from '@/lib/bookmark-api';
import { useSettings, type InsertPosition } from '@/hooks/useSettings';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { InsertPositionField } from '@/components/InsertPositionField';
import { FolderPickerPanel } from '@/components/FolderPicker/FolderPickerPanel';
import { useFolderPicker } from '@/hooks/useFolderPicker';
import { getTruncatedTitleProps } from '@/lib/truncated-title';

export function MoveDialog() {
  const {
    moveDialogOpen,
    moveTargetNode,
    moveTargetNodes,
    closeMoveDialog,
    finishCloseMoveDialog,
    loadTree,
    clearSelection,
  } = useBookmarkStore();
  const settingsFolderPos = useSettings((s) => s.folderInsertPosition);
  const settingsBookmarkPos = useSettings((s) => s.bookmarkInsertPosition);
  const [folderPosition, setFolderPosition] = useState<InsertPosition>(settingsFolderPos);
  const [bookmarkPosition, setBookmarkPosition] = useState<InsertPosition>(settingsBookmarkPos);
  const isBatchMode = moveTargetNodes.length > 1;
  const hasFolders = moveTargetNodes.some(isFolder);
  const hasBookmarks = moveTargetNodes.some(node => !isFolder(node));
  const sourceIds = useMemo(() => moveTargetNodes.map(node => node.id), [moveTargetNodes]);
  const picker = useFolderPicker({
    active: moveDialogOpen && moveTargetNodes.length > 0,
    initialFolderId: moveTargetNodes[0]?.parentId ?? '1',
    sourceIds,
    onTreeChange: tree => useBookmarkStore.setState({ tree }),
  });
  const { selectedId, disabledIds } = picker;

  useLayoutEffect(() => {
    if (moveDialogOpen) {
      setFolderPosition(useSettings.getState().folderInsertPosition);
      setBookmarkPosition(useSettings.getState().bookmarkInsertPosition);
    }
  }, [moveDialogOpen, moveTargetNodes]);

  const handleMove = async () => {
    if (moveTargetNodes.length === 0 || !selectedId || disabledIds.has(selectedId)) return;

    try {
      useBookmarkStore.setState({ _suppressReload: true });
      for (const targetNode of moveTargetNodes) {
        const currentParentId = targetNode.parentId;
        const isTargetFolder = isFolder(targetNode);
        // In batch mode with both types, use separate positions; otherwise use the applicable one
        const position =
          isBatchMode && hasFolders && hasBookmarks
            ? isTargetFolder
              ? folderPosition
              : bookmarkPosition
            : hasFolders
              ? folderPosition
              : bookmarkPosition;

        if (position === 'top') {
          // Get children of target folder
          const children = await chrome.bookmarks.getChildren(selectedId);
          if (isTargetFolder) {
            // Move folder to top (index 0)
            await apiMoveBookmark(targetNode.id, {
              parentId: selectedId,
              index: 0,
            });
          } else {
            // Move bookmark to right after last folder
            const folders = children.filter((c) => !c.url);
            const idx = folders.length;
            if (currentParentId === selectedId) {
              const currentIdx = targetNode.index ?? 0;
              await apiMoveBookmark(targetNode.id, {
                parentId: selectedId,
                index: currentIdx < idx ? idx - 1 : idx,
              });
            } else {
              await apiMoveBookmark(targetNode.id, {
                parentId: selectedId,
                index: idx,
              });
            }
          }
        } else {
          // Bottom: just move without index (appends to end)
          await apiMoveBookmark(targetNode.id, { parentId: selectedId });
        }
      }
      useBookmarkStore.setState({ _suppressReload: false });
      await loadTree();
      if (isBatchMode) clearSelection();
      closeMoveDialog();
    } catch (err) {
      useBookmarkStore.setState({ _suppressReload: false });
      await loadTree();
      console.error('[Bookmark Pro] move error:', err);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) closeMoveDialog();
  };

  const isSameLocation =
    !isBatchMode && moveTargetNode?.parentId === selectedId;

  const dialogTitle = isBatchMode
    ? `移动：${moveTargetNodes.length} 个项目`
    : `移动：${moveTargetNode?.title || '(无标题)'}`;

  return (
    <Dialog
      open={moveDialogOpen}
      onOpenChange={(open, details) => {
        if (!open && details.reason === 'escape-key' && picker.editingId) {
          details.cancel();
          picker.cancelRename();
          return;
        }
        handleOpenChange(open);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) finishCloseMoveDialog();
      }}
    >
      <DialogContent initialFocus={false} className="max-h-[calc(100vh-1rem)] overflow-y-auto">
        <DialogHeader className="pb-0 pr-6 overflow-hidden">
          <DialogTitle className="w-fit max-w-full truncate min-w-0" {...getTruncatedTitleProps(dialogTitle)}>
            {dialogTitle}
          </DialogTitle>
          <DialogDescription className="sr-only">
            选择目标文件夹，并决定移动后项目插入到顶部还是底部。
          </DialogDescription>
        </DialogHeader>
        <FolderPickerPanel picker={picker} className="h-[min(400px,calc(100dvh-320px))] min-h-24" autoFocusSearch />
        <FieldGroup>
          {isBatchMode && hasFolders && hasBookmarks ? (
            <>
              <InsertPositionField
                label="文件夹插入位置"
                value={folderPosition}
                onChange={setFolderPosition}
              />
              <InsertPositionField
                label="书签插入位置"
                value={bookmarkPosition}
                onChange={setBookmarkPosition}
              />
            </>
          ) : (
            <InsertPositionField
              value={hasFolders ? folderPosition : bookmarkPosition}
              onChange={(value) => {
                setFolderPosition(value);
                setBookmarkPosition(value);
              }}
            />
          )}
        </FieldGroup>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
          >
            取消
          </Button>
          <Button
            size="sm"
            onClick={handleMove}
            disabled={!selectedId || disabledIds.has(selectedId)}
          >
            {isSameLocation ? '移动' : '移动到此'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
