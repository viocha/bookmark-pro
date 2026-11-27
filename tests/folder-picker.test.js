import { expect, test } from 'bun:test';
import { buildFolderTree, getFolderPickerConstraints } from '../lib/folder-tree';

const bookmark = { id: 'bookmark', parentId: 'source', title: '书签', url: 'https://example.com' };
const child = { id: 'child', parentId: 'source', title: '子文件夹', children: [] };
const source = { id: 'source', parentId: '1', title: '源文件夹', children: [bookmark, child] };
const target = { id: 'target', parentId: '1', title: '目标文件夹', children: [] };
const other = { id: 'other', parentId: '1', title: '其他文件夹', children: [] };
const fixed = { id: '1', parentId: '0', title: '书签栏', folderType: 'bookmarks-bar', children: [source, target, other] };
const managed = { id: 'managed', parentId: '0', title: '受管理目录', folderType: 'managed', children: [
  { id: 'managed-child', parentId: 'managed', title: '只读子目录', children: [] },
] };
const tree = [{ id: '0', title: '', children: [fixed, managed] }];

test('移动文件夹时禁用自身和全部后代，固定可写目录仍可作为目标', () => {
  const { disabledIds, deleteDisabledIds } = getFolderPickerConstraints(tree, new Set(['source']), '1');
  expect(disabledIds).toEqual(new Set(['source', 'child', 'managed', 'managed-child']));
  expect(deleteDisabledIds.has('source')).toBe(true);
  expect(disabledIds.has('1')).toBe(false);
  expect(disabledIds.has('target')).toBe(false);
});

test('编辑书签时保护原书签及浏览前所选目录，其他文件夹可以删除', () => {
  const { disabledIds, deleteDisabledIds } = getFolderPickerConstraints(tree, new Set(['bookmark']), 'target');
  expect(disabledIds.has('source')).toBe(false);
  expect(deleteDisabledIds.has('source')).toBe(true);
  expect(deleteDisabledIds.has('target')).toBe(true);
  expect(deleteDisabledIds.has('other')).toBe(false);
  expect(deleteDisabledIds.has('child')).toBe(false);
});

test('对单个实际子树再次检查时仍能发现待处理书签', () => {
  const result = getFolderPickerConstraints([source], new Set(['bookmark']), 'target');
  expect(result.deleteDisabledIds.has('source')).toBe(true);
});

test('目录树保留固定目录与继承的受管理属性', () => {
  const folders = buildFolderTree(tree[0]);
  expect(folders[0].folderType).toBe('bookmarks-bar');
  expect(folders[1].children[0].unmodifiable).toBe('managed');
});
