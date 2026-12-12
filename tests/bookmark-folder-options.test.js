import { expect, test } from 'bun:test';
import { buildBookmarkFolderOptions } from '../lib/bookmark-folder-options';

const tree = [
  {
    id: 'parent',
    title: '父文件夹',
    children: [
      { id: 'current', title: '当前文件夹', children: [], childCount: 0 },
      { id: 'nested', title: '嵌套文件夹', children: [], childCount: 0 },
    ],
    childCount: 2,
  },
  { id: 'other', title: '其他文件夹', children: [], childCount: 0 },
];

test('未搜索时将当前文件夹置顶，并从最近列表和目录树中去重', () => {
  const options = buildBookmarkFolderOptions({
    currentFolder: { id: 'current', title: '当前文件夹', path: '' },
    recentFolders: [
      { id: 'recent', title: '最近文件夹', path: '父文件夹' },
      { id: 'current', title: '旧名称', path: '父文件夹' },
    ],
    folderTree: tree,
    query: '',
    limit: 50,
  });

  expect(options.map(folder => folder.id)).toEqual(['current', 'recent', 'parent', 'other']);
  expect(options[0]).toEqual({
    id: 'current',
    title: '当前文件夹',
    path: '父文件夹',
  });
});

test('搜索时仅显示匹配项，不强制插入不匹配的当前文件夹', () => {
  const options = buildBookmarkFolderOptions({
    currentFolder: { id: 'current', title: '当前文件夹', path: '' },
    recentFolders: [{ id: 'recent', title: '最近文件夹', path: '' }],
    folderTree: tree,
    query: '嵌套',
    limit: 50,
  });

  expect(options.map(folder => folder.id)).toEqual(['nested']);
});

test('当前文件夹不在目录树和最近列表时仍然置顶', () => {
  const options = buildBookmarkFolderOptions({
    currentFolder: { id: 'missing', title: '当前目录', path: '' },
    recentFolders: [{ id: 'recent', title: '最近文件夹', path: '' }],
    folderTree: tree,
    query: '',
    limit: 50,
  });

  expect(options[0].id).toBe('missing');
});
