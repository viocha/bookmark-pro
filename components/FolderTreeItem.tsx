import { useEffect, useCallback, useRef, useState } from 'react';
import { isProtectedNode } from '@/lib/bookmark-api';
import type { FolderNode } from '@/lib/folder-tree';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  ChevronRight,
  FolderPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getTruncatedTitleProps } from '@/lib/truncated-title';

export function FolderTreeItem({
  node,
  depth,
  selectedId,
  expandedIds,
  disabledIds,
  deleteDisabledIds,
  editingId,
  editingTitle,
  contextMenuId,
  onSelect,
  onToggle,
  onCreateFolder,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onEditingTitleChange,
  onDelete,
  onContextMenuChange,
}: {
  node: FolderNode;
  depth: number;
  selectedId: string | null;
  expandedIds: Set<string>;
  disabledIds: Set<string>;
  deleteDisabledIds: Set<string>;
  editingId: string | null;
  editingTitle: string;
  contextMenuId: string | null;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onCreateFolder: (parentId: string) => void;
  onStartRename: (id: string, title: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onEditingTitleChange: (v: string) => void;
  onDelete: (id: string) => void;
  onContextMenuChange: (id: string | null) => void;
}) {
  const expanded = expandedIds.has(node.id);
  const isSelected = selectedId === node.id;
  const isDisabled = disabledIds.has(node.id);
  const hasChildren = node.children.length > 0;
  const isEditing = editingId === node.id;
  const isProtected = isProtectedNode(node);
  const [isContextActive, setContextActive] = useState(false);
  const contextOpenRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasFocusedRef = useRef(false);
  const cancelingRef = useRef(false);
  const suppressCloseAutoFocusRef = useRef(false);
  const pendingRenameRef = useRef(false);
  const [instantClose, setInstantClose] = useState(false);

  useEffect(() => {
    if (isEditing) {
      hasFocusedRef.current = false;
      cancelingRef.current = false;
      const frame = requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
        hasFocusedRef.current = true;
        suppressCloseAutoFocusRef.current = false;
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [isEditing]);

  const handleBlur = useCallback(() => {
    if (hasFocusedRef.current && !cancelingRef.current) {
      onCommitRename();
    }
  }, [onCommitRename]);

  const handleStartRenameFromMenu = useCallback(() => {
    suppressCloseAutoFocusRef.current = true;
    pendingRenameRef.current = true;
    setInstantClose(true);
  }, []);

  const rowContent = (
    <div
      data-folder-id={node.id}
      tabIndex={isDisabled ? undefined : 0}
      className={cn(
        'flex items-center h-7 pr-3 cursor-pointer select-none text-xs gap-0.5 min-w-0 rounded-md outline-none transition-colors',
        'hover:bg-accent/60',
        isSelected && 'bg-primary/10 hover:bg-primary/15',
        isContextActive && !isSelected && 'bg-accent/60',
        isContextActive && isSelected && 'bg-primary/15',
        isDisabled && 'opacity-40 cursor-not-allowed'
      )}
      style={{ paddingLeft: `${depth * 14 + 4}px` }}
      onClick={() => {
        if (isDisabled || isEditing) return;
        onSelect(node.id);
        if (hasChildren) onToggle(node.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'F2' && isSelected && !isEditing && !isProtected) {
          e.preventDefault();
          onStartRename(node.id, node.title);
        }
      }}
    >
      <span className="flex items-center justify-center size-6 shrink-0">
        {hasChildren ? (
          <Button
            variant="tree"
            size="tree"
            aria-label={`${expanded ? '折叠' : '展开'} ${node.title}`}
            aria-expanded={expanded}
            disabled={isDisabled || isEditing}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(node.id);
            }}
          >
            <ChevronRight
              className={cn(
                'text-muted-foreground',
                expanded && 'rotate-90'
              )}
            />
          </Button>
        ) : null}
      </span>
      {isEditing ? (
        <Input
          ref={inputRef}
          value={editingTitle}
          onChange={(e) => onEditingTitleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.stopPropagation();
              onCommitRename();
            }
            if (e.key === 'Escape') {
              e.stopPropagation();
              e.preventDefault();
              cancelingRef.current = true;
              onCancelRename();
            }
          }}
          onBlur={handleBlur}
          className="h-5 rounded-[4px] text-xs px-1 py-0 ml-0.5 flex-1 min-w-0"
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <>
          <span className="w-fit max-w-full truncate min-w-0 ml-0.5" {...getTruncatedTitleProps(node.title)}>{node.title}</span>
          {node.childCount > 0 && (
            <span className="ml-auto shrink-0 text-muted-foreground">
              {node.childCount}
            </span>
          )}
        </>
      )}
    </div>
  );

  return (
    <>
      {isEditing ? (
        rowContent
      ) : (
        <ContextMenu
          onOpenChange={(open) => {
            contextOpenRef.current = open;
            if (open) {
              suppressCloseAutoFocusRef.current = false;
              setInstantClose(false);
              setContextActive(true);
              onContextMenuChange(node.id);
            }
          }}
          onOpenChangeComplete={(open) => {
            if (!open && !contextOpenRef.current) {
              setContextActive(false);
              if (contextMenuId === node.id) onContextMenuChange(null);
            }
            if (!open && pendingRenameRef.current) {
              pendingRenameRef.current = false;
              onStartRename(node.id, node.title);
            }
          }}
        >
          <ContextMenuTrigger render={rowContent} />
          <ContextMenuContent
            className="w-40"
            style={instantClose ? { animation: 'none', transition: 'none' } : undefined}
            finalFocus={() => !suppressCloseAutoFocusRef.current}
          >
            <ContextMenuGroup>
              <ContextMenuItem disabled={!!node.unmodifiable || node.folderType === 'managed'} onClick={() => {
                suppressCloseAutoFocusRef.current = true;
                onCreateFolder(node.id);
              }}>
                <FolderPlus />
                新建文件夹
              </ContextMenuItem>
              {!isProtected && (
                <>
                  <ContextMenuSeparator />
                  <ContextMenuItem onClick={handleStartRenameFromMenu}>
                    <Pencil />
                    重命名
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={deleteDisabledIds.has(node.id)}
                    onClick={() => onDelete(node.id)}
                    variant="destructive"
                  >
                    <Trash2 />
                    删除
                  </ContextMenuItem>
                </>
              )}
            </ContextMenuGroup>
          </ContextMenuContent>
        </ContextMenu>
      )}
      {expanded &&
        node.children.map((child) => (
          <FolderTreeItem
            key={child.id}
            node={child}
            depth={depth + 1}
            selectedId={selectedId}
            expandedIds={expandedIds}
            disabledIds={disabledIds}
            deleteDisabledIds={deleteDisabledIds}
            editingId={editingId}
            editingTitle={editingTitle}
            contextMenuId={contextMenuId}
            onSelect={onSelect}
            onToggle={onToggle}
            onCreateFolder={onCreateFolder}
            onStartRename={onStartRename}
            onCommitRename={onCommitRename}
            onCancelRename={onCancelRename}
            onEditingTitleChange={onEditingTitleChange}
            onDelete={onDelete}
            onContextMenuChange={onContextMenuChange}
          />
        ))}
    </>
  );
}
