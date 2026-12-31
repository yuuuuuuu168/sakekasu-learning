import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildQuestions } from '../scripts/questions/build';
import { readLabs } from '../scripts/questions/labs';

const FILES: Record<string, string> = {
  'lab.json': JSON.stringify({ title: 'ダミーの課題', domain: 'Storage', minutes: 10, namespaces: ['lab-x'] }),
  'task.md': '# ダミーの課題\r\n\r\n課題文\n',
  'hints.md': 'ヒント\n',
  'solution.md': '模範解答\n',
  'setup.sh': 'true\n',
  'check.sh': 'true\n',
  'solution.sh': 'true\n',
};

/** labs/<id>/ を作る。files で上書きし、undefined を渡したファイルは置かない */
function makeExam(labs: Record<string, Partial<Record<string, string | undefined>>>) {
  const examDir = mkdtempSync(join(tmpdir(), 'labs-'));
  for (const [id, files] of Object.entries(labs)) {
    const dir = join(examDir, 'labs', id);
    mkdirSync(dir, { recursive: true });
    for (const [name, body] of Object.entries({ ...FILES, ...files })) {
      if (body !== undefined) writeFileSync(join(dir, name), body);
    }
  }
  return examDir;
}

describe('実技ラボの読み込み', () => {
  it('labs/ が無ければ空', () => {
    expect(readLabs(mkdtempSync(join(tmpdir(), 'labs-')), 'c/e')).toEqual([]);
  });

  it('題名と Markdown を読み、ID を数値として並べる', () => {
    const labs = readLabs(makeExam({ 'X-L10': {}, 'X-L2': { 'hints.md': undefined } }), 'c/e');
    expect(labs.map((lab) => lab.id)).toEqual(['X-L2', 'X-L10']);
    expect(labs[1]).toEqual({
      id: 'X-L10',
      title: 'ダミーの課題',
      domain: 'Storage',
      minutes: 10,
      task: '# ダミーの課題\n\n課題文',
      hints: 'ヒント',
      solution: '模範解答',
    });
    // ヒントは任意。スクリプトの中身や Namespace は画面に出さないので載せない
    expect(labs[0]).not.toHaveProperty('hints');
    expect(labs[0]).not.toHaveProperty('namespaces');
  });

  it('手元で始められない課題（スクリプトの置き忘れ）は止める', () => {
    expect(() => readLabs(makeExam({ 'X-L1': { 'check.sh': undefined } }), 'c/e')).toThrow('c/e/labs/X-L1: check.sh がありません');
    expect(() => readLabs(makeExam({ 'X-L1': { 'solution.md': undefined } }), 'c/e')).toThrow('solution.md がありません');
  });

  it('形式の崩れた課題は止める', () => {
    expect(() => readLabs(makeExam({ 'X-L1': { 'lab.json': '{' } }), 'c/e')).toThrow('JSON として読めません');
    expect(() => readLabs(makeExam({ 'X-L1': { 'lab.json': '{"minutes": 5}' } }), 'c/e')).toThrow('title がありません');
    expect(() => readLabs(makeExam({ 'X-L1': { 'lab.json': '{"title": "t", "minutes": 0}' } }), 'c/e')).toThrow('minutes');
    expect(() => readLabs(makeExam({ 'X-L1': { 'task.md': '  \n' } }), 'c/e')).toThrow('課題文が空です');
    expect(() => readLabs(makeExam({ 'X L1': {} }), 'c/e')).toThrow('課題 ID');
  });

  it('ビルドは資格のファイルに labs を、カタログに課題 ID の一覧を載せる', () => {
    const content = mkdtempSync(join(tmpdir(), 'content-'));
    const withLabs = makeExam({ 'X-L1': {} });
    mkdirSync(join(content, 'cat'), { recursive: true });
    writeFileSync(join(content, 'cat', 'category.json'), JSON.stringify({ name: '分野' }));
    for (const exam of ['with-labs', 'without-labs']) {
      mkdirSync(join(content, 'cat', exam), { recursive: true });
      writeFileSync(join(content, 'cat', exam, 'exam.json'), JSON.stringify({ name: exam }));
    }
    mkdirSync(join(content, 'cat', 'with-labs', 'labs', 'X-L1'), { recursive: true });
    for (const name of Object.keys(FILES)) {
      writeFileSync(join(content, 'cat', 'with-labs', 'labs', 'X-L1', name), FILES[name]);
    }
    expect(readLabs(withLabs, 'c/e')).toHaveLength(1);

    const { catalog, exams } = buildQuestions(content);
    const summary = (exam: string) => catalog.categories[0].exams.find((e) => e.exam === exam)!;
    expect(summary('with-labs').labIds).toEqual(['X-L1']);
    expect(summary('with-labs').questionCount).toBe(0);
    expect(summary('without-labs')).not.toHaveProperty('labIds');
    expect(exams.find((e) => e.exam === 'with-labs')!.labs).toHaveLength(1);
    expect(exams.find((e) => e.exam === 'without-labs')).not.toHaveProperty('labs');
  });
});
