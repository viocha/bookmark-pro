import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area';
import type { FolderPicker } from '@/hooks/useFolderPicker';
import { FolderTreeItem } from '@/components/FolderTreeItem';
import { InsertPositionField } from '@/components/InsertPositionField';
import { ScrollArea } from '@/components/ui/scroll-area';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export function FolderPickerPanel({
  picker,
  className,
  autoFocusSearch = false,
}: {
  picker: FolderPicker;
  className?: string;
  autoFocusSearch?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const createInputRef = useRef<HTMLInputElement>(null);
  const createInputId = useId();
  const [showSpinner, setShowSpinner] = useState(false);
  const { ready, revealId, displayTree, displayExpandedIds } = picker;

  useEffect(() => {
    if (autoFocusSearch && ready) searchRef.current?.focus();
  }, [autoFocusSearch, ready]);

  useEffect(() => {
    if (ready) {
      setShowSpinner(false);
      return;
    }
    const timer = setTimeout(() => setShowSpinner(true), 500);
    return () => clearTimeout(timer);
  }, [ready]);

  // 首次显示和新建文件夹时在绘制前定位；普通选中不改变滚动位置。
  useLayoutEffect(() => {
    if (!ready || !revealId) return;
    const viewport = scrollRef.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]');
    const target = scrollRef.current?.querySelector<HTMLElement>(`[data-folder-id="${CSS.escape(revealId)}"]`);
    if (viewport && target) {
      const viewportRect = viewport.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      viewport.scrollTop = Math.max(0, viewport.scrollTop + targetRect.top - viewportRect.top - (viewport.clientHeight - targetRect.height) / 2);
    }
    picker.finishReveal();
  }, [ready, revealId, displayTree, displayExpandedIds]);

  return (
    <div className={cn('flex min-h-0 min-w-0 flex-col gap-1.5', className)}>
      <InputGroup className="shrink-0">
        <InputGroupAddon><Search /></InputGroupAddon>
        <InputGroupInput
          ref={searchRef}
          value={picker.search}
          onChange={e => picker.setSearch(e.target.value)}
          aria-label="搜索文件夹"
          placeholder="搜索文件夹…"
          disabled={!ready}
        />
      </InputGroup>
      <ScrollArea ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-hidden rounded-md border" aria-busy={!ready}>
        <ScrollAreaPrimitive.Content className="min-h-full min-w-0 flex flex-col">
          {!ready || picker.failed || displayTree.length === 0 ? (
            <div className="flex flex-1 min-h-20 items-center justify-center px-2 text-xs text-muted-foreground">
              {!ready ? (showSpinner && <Spinner />) : picker.failed ? '无法加载文件夹' : '未找到文件夹'}
            </div>
          ) : (
            <div className={cn('min-h-full', revealId && 'opacity-0 pointer-events-none')}>
              {displayTree.map(node => (
                <FolderTreeItem
                  key={node.id}
                  node={node}
                  depth={0}
                  selectedId={picker.selectedId}
                  expandedIds={displayExpandedIds}
                  disabledIds={picker.disabledIds}
                  deleteDisabledIds={picker.deleteDisabledIds}
                  editingId={picker.editingId}
                  editingTitle={picker.editingTitle}
                  contextMenuId={picker.contextMenuId}
                  onSelect={picker.selectFolder}
                  onToggle={picker.toggleFolder}
                  onCreateFolder={picker.startCreate}
                  onStartRename={picker.startRename}
                  onCommitRename={picker.commitRename}
                  onCancelRename={picker.cancelRename}
                  onEditingTitleChange={picker.setEditingTitle}
                  onDelete={picker.deleteFolder}
                  onContextMenuChange={picker.setContextMenuId}
                />
              ))}
            </div>
          )}
        </ScrollAreaPrimitive.Content>
      </ScrollArea>
      <Dialog open={picker.createOpen} onOpenChange={open => {
        if (!picker.creating) picker.setCreateOpen(open);
      }}>
        <DialogContent initialFocus={() => {
          createInputRef.current?.focus({ preventScroll: true });
          createInputRef.current?.select();
          return false;
        }}>
          <DialogHeader>
            <DialogTitle>新建文件夹</DialogTitle>
            <DialogDescription className="sr-only">在选中文件夹下创建文件夹</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={createInputId}>名称</FieldLabel>
              <Input id={createInputId} ref={createInputRef} value={picker.createTitle}
                onChange={e => picker.setCreateTitle(e.target.value)}
                onKeyDown={e => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  e.stopPropagation();
                  void picker.confirmCreate();
                }} />
            </Field>
            <InsertPositionField value={picker.createPosition} onChange={picker.setCreatePosition} />
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => picker.setCreateOpen(false)} disabled={picker.creating}>取消</Button>
            <Button size="sm" onClick={picker.confirmCreate} disabled={!picker.createTitle.trim() || picker.creating}>创建</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
