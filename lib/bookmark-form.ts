import { getBookmarkInsertIndex, moveBookmark, updateBookmark } from './bookmark-api';
import type { InsertPosition } from '@/hooks/useSettings';

/** 保存书签修改；仅新增书签或跨文件夹移动时应用插入位置。 */
export async function saveBookmarkChanges({
  id,
  title,
  url,
  parentId,
  position,
  reposition,
}: {
  id: string;
  title: string;
  url: string;
  parentId: string;
  position: InsertPosition;
  reposition: boolean;
}) {
  const [existing] = await chrome.bookmarks.get(id).catch(() => []);
  if (!existing) return;

  const changes: { title?: string; url?: string } = {};
  if (title !== existing.title) changes.title = title;
  if (url !== existing.url) changes.url = url;
  if (Object.keys(changes).length > 0) await updateBookmark(id, changes);

  if (parentId !== existing.parentId || reposition) {
    const index = await getBookmarkInsertIndex(parentId, position);
    await moveBookmark(id, { parentId, index });
  }
}
