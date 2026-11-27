import { useLayoutEffect, useRef, useState } from 'react';
import { useBookmarkStore } from '@/hooks/useBookmarkStore';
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
import { BookmarkFormFields } from '@/components/BookmarkFormFields';
import { focusBookmarkTitle } from '@/lib/bookmark-form-focus';
import { InsertPositionField } from '@/components/InsertPositionField';
import { BookmarkFolderField } from '@/components/BookmarkFolderField';
import { saveBookmarkChanges } from '@/lib/bookmark-form';

export function AddBookmarkDialog() {
  const {
    addBookmarkDialogOpen,
    addBookmarkNode,
    addBookmarkTitle,
    addBookmarkUrl,
    closeAddBookmarkDialog,
    finishCloseAddBookmarkDialog,
    tree,
    loadTree,
    deleteNode,
  } = useBookmarkStore();
  const bookmarkInsertPosition = useSettings((s) => s.bookmarkInsertPosition);

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [folderId, setFolderId] = useState('1');
  const [position, setPosition] = useState<InsertPosition>('bottom');
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const urlInputRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (addBookmarkDialogOpen) {
      setTitle(addBookmarkTitle);
      setUrl(addBookmarkUrl);
      setFolderId(addBookmarkNode?.parentId ?? '1');
      setPosition(bookmarkInsertPosition);
    }
  }, [
    addBookmarkDialogOpen,
    addBookmarkNode,
    addBookmarkTitle,
    addBookmarkUrl,
    bookmarkInsertPosition,
  ]);

  const handleDone = async () => {
    if (!addBookmarkNode) return;
    await saveBookmarkChanges({
      id: addBookmarkNode.id,
      title,
      url,
      parentId: folderId,
      position,
      reposition: true,
    });
    await loadTree();
    closeAddBookmarkDialog();
  };

  const handleRemove = async () => {
    if (!addBookmarkNode) return;
    await deleteNode(addBookmarkNode);
    closeAddBookmarkDialog();
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      // Closing the dialog means "done" (keep the bookmark)
      handleDone();
    }
  };

  return (
    <Dialog
      open={addBookmarkDialogOpen}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(open) => {
        if (!open) finishCloseAddBookmarkDialog();
      }}
    >
      <DialogContent
        initialFocus={() => focusBookmarkTitle(titleInputRef.current, urlInputRef.current)}
      >
        <DialogHeader>
          <DialogTitle>已添加书签</DialogTitle>
          <DialogDescription className="sr-only">
            编辑名称、网址、文件夹和插入位置
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <BookmarkFormFields
            idPrefix="add-bookmark"
            title={title}
            url={url}
            onTitleChange={setTitle}
            onUrlChange={setUrl}
            titleRef={titleInputRef}
            urlRef={urlInputRef}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleDone();
              }
            }}
          />
          <BookmarkFolderField
            folderId={folderId}
            bookmarkTree={tree}
            browse
            sourceIds={addBookmarkNode ? [addBookmarkNode.id] : []}
            onTreeChange={tree => useBookmarkStore.setState({ tree })}
            onChange={(folder) => setFolderId(folder.id)}
          />
          <InsertPositionField value={position} onChange={setPosition} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="destructive" size="sm" onClick={handleRemove}>
            删除
          </Button>
          <Button size="sm" onClick={handleDone}>
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
