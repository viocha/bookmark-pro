import { useState, useLayoutEffect, useRef } from 'react';
import { useBookmarkStore } from '@/hooks/useBookmarkStore';
import { isFolder } from '@/lib/bookmark-api';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { BookmarkFormFields } from '@/components/BookmarkFormFields';
import { focusBookmarkTitle } from '@/lib/bookmark-form-focus';
import { BookmarkFolderField } from '@/components/BookmarkFolderField';
import { saveBookmarkChanges } from '@/lib/bookmark-form';
import { useSettings, type InsertPosition } from '@/hooks/useSettings';
import { InsertPositionField } from '@/components/InsertPositionField';

export function EditDialog() {
  const {
    editingNode,
    editDialogOpen,
    closeEditDialog,
    finishCloseEditDialog,
    editNode,
    deleteNode,
    tree,
    loadTree,
  } = useBookmarkStore();
  const [folderId, setFolderId] = useState('1');
  const [position, setPosition] = useState<InsertPosition>('bottom');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const urlRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (editDialogOpen && editingNode) {
      setTitle(editingNode.title || '');
      setUrl(editingNode.url || '');
      setFolderId(editingNode.parentId ?? '1');
      setPosition(useSettings.getState().bookmarkInsertPosition);
    }
  }, [editingNode, editDialogOpen]);

  const handleSave = async () => {
    if (!editingNode) return;
    if (isFolder(editingNode)) {
      await editNode(editingNode.id, { title });
    } else {
      await saveBookmarkChanges({
        id: editingNode.id,
        title,
        url,
        parentId: folderId,
        position,
        reposition: false,
      });
      await loadTree();
    }
    closeEditDialog();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSave();
    }
  };

  const handleDelete = async () => {
    if (!editingNode || isFolder(editingNode)) return;
    await deleteNode(editingNode);
    closeEditDialog();
  };

  const folder = editingNode ? isFolder(editingNode) : false;

  return (
    <Dialog
      open={editDialogOpen}
      onOpenChange={(open) => !open && closeEditDialog()}
      onOpenChangeComplete={(open) => {
        if (!open) finishCloseEditDialog();
      }}
    >
      <DialogContent
        initialFocus={folder ? undefined : () => {
          focusBookmarkTitle(titleRef.current, urlRef.current);
          return false;
        }}
      >
        <DialogHeader>
          <DialogTitle>{folder ? '编辑文件夹' : '编辑书签'}</DialogTitle>
          <DialogDescription className="sr-only">
            {folder ? '修改当前文件夹名称。' : '修改当前书签的名称、网址和位置。'}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {folder ? (
            <Field>
              <FieldLabel htmlFor="edit-title">名称</FieldLabel>
              <Input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={handleKeyDown}
                autoFocus
              />
            </Field>
          ) : (
            <>
              <BookmarkFormFields
                idPrefix="edit"
                title={title}
                url={url}
                onTitleChange={setTitle}
                onUrlChange={setUrl}
                titleRef={titleRef}
                urlRef={urlRef}
                onKeyDown={handleKeyDown}
              />
              <BookmarkFolderField
                folderId={folderId}
                bookmarkTree={tree}
                browse
                sourceIds={editingNode ? [editingNode.id] : []}
                onTreeChange={tree => useBookmarkStore.setState({ tree })}
                onChange={(folder) => setFolderId(folder.id)}
              />
              {editingNode && folderId !== (editingNode.parentId ?? '1') && (
                <InsertPositionField value={position} onChange={setPosition} />
              )}
            </>
          )}
        </FieldGroup>
        <DialogFooter>
          {!folder && (
            <Button variant="destructive" size="sm" onClick={handleDelete}>
              删除
            </Button>
          )}
          {folder && (
            <Button variant="outline" size="sm" onClick={closeEditDialog}>
              取消
            </Button>
          )}
          <Button size="sm" onClick={handleSave}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
