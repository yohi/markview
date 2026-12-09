import { describe, expect, it, vi } from 'vitest';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { createDocumentStore } from './document-store';
import { documentBytes, normalizeTitle } from './document-validation';
import { acknowledgeSave, isDirty, temporarySession } from './document-session';
import { markdownBlob, markdownFilename } from './markdown-download';

describe('document storage', () => {
  it('round trips Unicode, lists summaries, saves as and renames', async () => {
    const store = createDocumentStore(new IDBFactory());
    const a = await store.create({ title: ' 日本語 ', markdown: '# 日本語\n- [ ] todo' });
    const b = await store.create({ title: 'Copy', markdown: a.markdown });
    expect(a.revision).toBe(1); expect(b.id).not.toBe(a.id);
    expect(await store.get(a.id)).toEqual(a);
    const renamed = await store.rename({ id: a.id, title: '設計', expectedRevision: 1 });
    expect(renamed.markdown).toBe(a.markdown);
    expect(renamed.revision).toBe(2);
    const list = await store.list();
    expect(list.documents).toHaveLength(2);
    expect(list.documents[0]).not.toHaveProperty('markdown');
    await store.delete({ id: b.id, expectedRevision: 1 });
    expect(await store.get(b.id)).toBeNull();
    expect(await store.get(a.id)).toEqual(renamed);
    store.close();
  });
  it('rejects simultaneous duplicate normalized titles', async () => {
    const factory = new IDBFactory();
    const a = createDocumentStore(factory); const b = createDocumentStore(factory);
    const results = await Promise.allSettled([a.create({title:'é',markdown:'one'}), b.create({title:'e\u0301',markdown:'two'})]);
    expect(results.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find(x => x.status === 'rejected');
    expect(rejected).toMatchObject({reason:{code:'DUPLICATE_TITLE'}});
    expect((await a.list()).documents).toHaveLength(1);
    a.close(); b.close();
  });
  it('rejects stale revisions and never recreates a deleted document', async () => {
    const factory = new IDBFactory(); const a = createDocumentStore(factory); const b = createDocumentStore(factory);
    const d = await a.create({ title:'doc', markdown:'original' });
    const latest = await a.update({ id:d.id, markdown:'winner', expectedRevision:1 });
    await expect(b.update({ id:d.id, markdown:'loser', expectedRevision:1 })).rejects.toMatchObject({code:'DOCUMENT_CONFLICT'});
    await expect(b.delete({ id:d.id, expectedRevision:1 })).rejects.toMatchObject({code:'DOCUMENT_CONFLICT'});
    await expect(b.rename({id:d.id,title:'stale',expectedRevision:1})).rejects.toMatchObject({code:'DOCUMENT_CONFLICT'});
    expect(await b.get(d.id)).toEqual(latest);
    await a.delete({ id:d.id, expectedRevision:2 });
    await expect(b.update({ id:d.id, markdown:'resurrect', expectedRevision:2 })).rejects.toMatchObject({code:'DOCUMENT_NOT_FOUND'});
    expect(await b.get(d.id)).toBeNull();
    a.close(); b.close();
  });
  it('waits for transaction completion and rejects an aborted successful request', async () => {
    const store = createDocumentStore(new IDBFactory());
    const originalAdd = IDBObjectStore.prototype.add;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function(this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      const req = originalAdd.call(this, value, key);
      req.addEventListener('success', () => this.transaction.abort());
      return req;
    });
    try {
      await expect(store.create({title:'abort',markdown:'keep'})).rejects.toMatchObject({code:'TRANSACTION_FAILED'});
      expect((await store.list()).documents).toHaveLength(0);
    } finally { spy.mockRestore(); store.close(); }
  });
  it('classifies quota failure and preserves the previous revision', async () => {
    const store = createDocumentStore(new IDBFactory());
    const doc = await store.create({title:'quota',markdown:'original'});
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('Full','QuotaExceededError'); });
    try {
      await expect(store.update({id:doc.id,markdown:'changed',expectedRevision:1})).rejects.toMatchObject({code:'QUOTA_EXCEEDED'});
      expect(await store.get(doc.id)).toEqual(doc);
    } finally { spy.mockRestore(); store.close(); }
  });
  it('validates names and UTF-8 boundaries', () => {
    expect(normalizeTitle(' e\u0301 ')).toBe('é');
    expect(() => normalizeTitle(' ')).toThrow();
    expect(() => normalizeTitle('x'.repeat(256))).toThrow();
    expect(() => normalizeTitle('x\ny')).toThrow();
    expect(documentBytes('a'.repeat(5*1024*1024))).toBe(5*1024*1024);
    expect(() => documentBytes('あ'.repeat(2*1024*1024))).toThrow();
  });
  it('retains edits made during save and ignores stale completions', async () => {
    const store = createDocumentStore(new IDBFactory());
    const initial = temporarySession('before');
    const saved = await store.create({title:'doc',markdown:initial.markdown});
    const updated = acknowledgeSave({...initial,markdown:'after'},initial,saved);
    expect(updated.markdown).toBe('after'); expect(updated.savedMarkdown).toBe('before'); expect(isDirty(updated)).toBe(true);
    expect(isDirty({...updated,markdown:'before'})).toBe(false);
    const other = temporarySession('other');
    expect(acknowledgeSave(other,initial,saved)).toBe(other);
    store.close();
  });
  it('downloads UTF-8 without changing source', async () => {
    const text = '# 日本語\n~~~mermaid\nA-->B\n~~~\n';
    expect(await markdownBlob(text).text()).toBe(text);
    expect(markdownFilename('日本語.markdown')).toBe('日本語.md');
    expect(markdownFilename('a/b')).toBe('a_b.md');
  });
});
