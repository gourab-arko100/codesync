import { describe, expect, test } from 'vitest';
import * as Y from 'yjs';
import { canWrite, documentKey, filePath, messageInput, projectInput } from '@codesync/shared';

describe('shared contracts', () => {
  test('viewers cannot write project content', () => {
    expect(canWrite('viewer')).toBe(false);
    expect(canWrite('editor')).toBe(true);
    expect(canWrite('owner')).toBe(true);
  });
  test.each(['../README.md', 'src/../../x', 'C:/secret', '/README.md', 'src\\main.ts', 'src//main.ts'])('rejects invalid file path %s', path => {
    expect(filePath.safeParse(path).success).toBe(false);
  });
  test('supports nested project-relative source paths', () => {
    expect(filePath.parse('src/components/app.tsx')).toBe('src/components/app.tsx');
  });
  test('validates message identifiers and body', () => {
    const project = crypto.randomUUID();
    expect(messageInput.parse({project, nonce: crypto.randomUUID(), body:' hello '}).body).toBe('hello');
    expect(messageInput.safeParse({project, nonce:'invalid', body:' '}).success).toBe(false);
  });
  test('validates project names and stable collaboration keys', () => {
    expect(projectInput.safeParse({name:'  ', description:''}).success).toBe(false);
    expect(documentKey.safeParse([crypto.randomUUID(), crypto.randomUUID()]).success).toBe(true);
    expect(documentKey.safeParse(['a', 'main.ts']).success).toBe(false);
  });
});

test('concurrent updates survive a round trip through merged persistence', () => {
  const left = new Y.Doc();
  const right = new Y.Doc();
  const restored = new Y.Doc();
  try {
    left.getText('content').insert(0, 'left');
    right.getText('content').insert(0, 'right');
    const snapshot = Y.mergeUpdates([Y.encodeStateAsUpdate(left), Y.encodeStateAsUpdate(right)]);
    Y.applyUpdate(left, snapshot);
    Y.applyUpdate(right, snapshot);
    Y.applyUpdate(restored, snapshot);
    expect(restored.getText('content').toString()).toContain('left');
    expect(restored.getText('content').toString()).toContain('right');
    expect(left.getText('content').toString()).toBe(right.getText('content').toString());
  } finally { left.destroy(); right.destroy(); restored.destroy(); }
});
