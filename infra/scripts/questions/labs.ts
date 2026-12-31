/**
 * 実技ラボ（content/<category>/<exam>/labs/<課題ID>/）を LabRecord に読み込む。
 *
 *   lab.json      題名（title）、出題範囲（domain）、目安の分数（minutes）、使う Namespace（namespaces）
 *   task.md       課題文
 *   hints.md      ヒント（任意）
 *   solution.md   模範解答と解説
 *   setup.sh / check.sh / solution.sh   手元の kind で初期状態を作る・採点する・模範解答を当てる
 *
 * 画面に出すのは題名と Markdown だけ。スクリプトは content リポジトリの lab.sh が使うので、ここでは
 * 置き忘れが無いことだけを確かめる（課題文はあるのに手元で始められない課題を載せないため）。
 * 課題がそろっているか・採点が正しいかは、content リポジトリの CI（./lab.sh verify）が kind で確かめる。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { QUESTION_ID } from '../../../shared/ids';
import type { LabRecord } from '../../../shared/types';

const REQUIRED_FILES = ['lab.json', 'task.md', 'solution.md', 'setup.sh', 'check.sh', 'solution.sh'];

/** CKA-L2 と CKA-L10 のような ID を数値として並べる */
const collator = new Intl.Collator('ja', { numeric: true });

interface LabMeta {
  title?: unknown;
  domain?: unknown;
  minutes?: unknown;
}

function readText(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n?/g, '\n').trim();
}

/** 資格 1 つ分の実技ラボを ID 順に返す。labs/ が無ければ空 */
export function readLabs(examDir: string, where: string): LabRecord[] {
  const labsDir = join(examDir, 'labs');
  if (!existsSync(labsDir)) return [];

  const ids = readdirSync(labsDir)
    .filter((name) => !name.startsWith('.') && statSync(join(labsDir, name)).isDirectory())
    .sort(collator.compare);

  return ids.map((id) => {
    const dir = join(labsDir, id);
    const at = `${where}/labs/${id}`;
    if (!QUESTION_ID.test(id)) {
      throw new Error(`${at}: 課題 ID は英数字と . _ - の64文字以内にしてください`);
    }
    for (const file of REQUIRED_FILES) {
      if (!existsSync(join(dir, file))) throw new Error(`${at}: ${file} がありません`);
    }

    let meta: LabMeta;
    try {
      meta = JSON.parse(readFileSync(join(dir, 'lab.json'), 'utf8')) as LabMeta;
    } catch (err) {
      throw new Error(`${at}/lab.json: JSON として読めません（${(err as Error).message}）`);
    }
    if (typeof meta.title !== 'string' || !meta.title.trim()) {
      throw new Error(`${at}/lab.json: title がありません`);
    }
    if (meta.domain !== undefined && typeof meta.domain !== 'string') {
      throw new Error(`${at}/lab.json: domain は文字列にしてください`);
    }
    if (meta.minutes !== undefined && (!Number.isInteger(meta.minutes) || (meta.minutes as number) <= 0)) {
      throw new Error(`${at}/lab.json: minutes は 1 以上の整数にしてください`);
    }

    const task = readText(join(dir, 'task.md'));
    if (!task) throw new Error(`${at}/task.md: 課題文が空です`);
    const solution = readText(join(dir, 'solution.md'));
    if (!solution) throw new Error(`${at}/solution.md: 模範解答が空です`);
    const hintsPath = join(dir, 'hints.md');
    const hints = existsSync(hintsPath) ? readText(hintsPath) : '';

    return {
      id,
      title: meta.title.trim(),
      ...(meta.domain ? { domain: meta.domain as string } : {}),
      ...(meta.minutes ? { minutes: meta.minutes as number } : {}),
      task,
      ...(hints ? { hints } : {}),
      solution,
    };
  });
}
