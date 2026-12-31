/**
 * 実技ラボの結果を回答履歴のテーブルに置くときの ID。
 *
 * 履歴のキーは "<category>/<exam>#<ID>" で、問題は問題番号、実技ラボは "lab:<課題ID>" を ID にする。
 * 問題番号（shared/ids.ts の QUESTION_ID）には ":" を使えないので、同じ資格の問題と重ならない。
 * 資格の履歴のリセットでは、問題の履歴と一緒に消える。
 */
export const LAB_PROGRESS_PREFIX = 'lab:';

export const labProgressId = (labId: string) => `${LAB_PROGRESS_PREFIX}${labId}`;
