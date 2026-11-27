import { useFolderPicker } from '@/hooks/useFolderPicker';
import { FolderPickerPanel } from '@/components/FolderPicker/FolderPickerPanel';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { RecentFolder } from '@/lib/bookmark-storage';

export function FolderPickerDialog({
  open,
  onOpenChange,
  initialFolderId,
  sourceIds,
  onSelect,
  onTreeChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFolderId: string;
  sourceIds?: readonly string[];
  onSelect: (folder: RecentFolder) => void;
  onTreeChange?: (tree: chrome.bookmarks.BookmarkTreeNode[]) => void;
}) {
  const picker = useFolderPicker({ active: open, initialFolderId, sourceIds, onTreeChange });
  return (
    <Dialog open={open} onOpenChange={(next, details) => {
      if (!next && details.reason === 'escape-key' && picker.editingId) {
        details.cancel();
        picker.cancelRename();
        return;
      }
      onOpenChange(next);
    }}>
      <DialogTrigger render={<Button variant="outline" className="shrink-0" />}>浏览</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-1rem)]">
        <DialogHeader>
          <DialogTitle>选择文件夹</DialogTitle>
          <DialogDescription className="sr-only">选择目标文件夹，确定后回填到书签表单</DialogDescription>
        </DialogHeader>
        <FolderPickerPanel picker={picker} className="h-[min(440px,calc(100dvh-220px))] min-h-24" autoFocusSearch />
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>取消</Button>
          <Button size="sm" disabled={!picker.selectedFolder} onClick={() => {
            if (!picker.selectedFolder) return;
            onSelect({ id: picker.selectedFolder.id, title: picker.selectedFolder.title, path: '' });
            onOpenChange(false);
          }}>确定</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
