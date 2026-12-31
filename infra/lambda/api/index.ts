/**
 * 学習 API（API Gateway HTTP API + Cognito JWT オーソライザー）。
 *
 * GET    /catalog                                        資格一覧と習熟度の集計
 * GET    /exams/{category}/{exam}/questions              問題一覧（本文なし）と習熟度
 * GET    /exams/{category}/{exam}/questions/{id}         問題本文（正解・解説なし）
 * POST   /exams/{category}/{exam}/questions/{id}/answer  採点して記録し、正解と解説を返す
 * GET    /exams/{category}/{exam}/questions/{id}/diagrams/{choice}  選択肢の図解（回答済みの問題だけ）
 * DELETE /exams/{category}/{exam}/progress               資格1つ分の履歴を消す
 * PUT    /exams/{category}/{exam}/drill                  演習を始め、続きを残す
 * PATCH  /exams/{category}/{exam}/drill                  演習をどこまで進めたかを残す
 * PUT    /exams/{category}/{exam}/archive                合格した資格をアーカイブする（履歴は残す）
 * DELETE /exams/{category}/{exam}/archive                アーカイブから戻す
 * GET    /exams/{category}/{exam}/labs/{id}              実技ラボの課題文・ヒント・模範解答
 * POST   /exams/{category}/{exam}/labs/{id}/result       実技ラボの結果（手元で採点した合否）を記録する
 *
 * API とは別に、EventBridge のスケジュールから { warmup: true } で数分おきに呼ばれる。
 * 1 問を考えている間に実行環境が回収され、「回答する」がコールドスタートと問題 JSON の
 * 読み込みを待たされるのを防ぐため。
 *
 * 正解と解説は回答を送るまで返さない。採点もサーバーで行い、記録の正しさを
 * クライアントの自己申告に頼らない。
 *
 * 実技ラボだけは別で、手元の kind で解いて採点するものなので、合否は自己申告で記録する。
 * 模範解答も課題文と一緒に返す（画面では折りたたんでおく）。
 */
import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';
import { QUESTION_ID, SLUG } from '../../../shared/ids';
import { LAB_PROGRESS_PREFIX, labProgressId } from '../../../shared/labs';
import { emptyMasteryCounts, isCorrect, masteryOf } from '../../../shared/mastery';
import { randomUUID } from 'node:crypto';
import { DRILL_FILTERS, DRILL_ORDERS } from '../../../shared/drill';
import type {
  AnswerRequest,
  ArchiveResponse,
  AnswerResponse,
  ApiErrorResponse,
  CatalogResponse,
  DiagramResponse,
  Drill,
  ExamFile,
  LabDetailResponse,
  LabResultRequest,
  LabResultResponse,
  QuestionDetailResponse,
  QuestionListResponse,
  ResetProgressResponse,
  StartDrillRequest,
  StartDrillResponse,
  UpdateDrillRequest,
  UpdateDrillResponse,
} from '../../../shared/types';
import { HttpError } from './http-error';
import {
  archiveKey,
  deleteArchive,
  drillKey,
  examPrefix,
  getArchive,
  getDrill,
  getProgress,
  listAllProgress,
  listExamProgress,
  putArchive,
  putDrill,
  recordAnswer,
  resetExamProgress,
  toProgress,
  updateDrill,
} from './progress';
import { loadCatalog, loadDiagram, loadExam } from './questions';

type Event = APIGatewayProxyEventV2WithJWTAuthorizer;

/** EventBridge のスケジュールから届く、実行環境を温めておくための呼び出し */
interface WarmupEvent {
  warmup: true;
}


function json(status: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode: status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function errorJson(status: number, message: string): APIGatewayProxyResultV2 {
  const body: ApiErrorResponse = { message };
  return json(status, body);
}

function pathParam(event: Event, name: string, pattern: RegExp): string {
  const value = event.pathParameters?.[name];
  if (!value || !pattern.test(value)) throw new HttpError(400, `${name} が不正です`);
  return value;
}

async function requireExam(event: Event) {
  const category = pathParam(event, 'category', SLUG);
  const exam = pathParam(event, 'exam', SLUG);
  const file = await loadExam(category, exam);
  if (!file) throw new HttpError(404, '資格が見つかりません');
  return { category, exam, file };
}

async function requireQuestion(event: Event) {
  const ctx = await requireExam(event);
  const id = pathParam(event, 'id', QUESTION_ID);
  const index = ctx.file.questions.findIndex((q) => q.id === id);
  if (index < 0) throw new HttpError(404, '問題が見つかりません');
  return { ...ctx, id, question: ctx.file.questions[index], number: index + 1 };
}

async function requireLab(event: Event) {
  const ctx = await requireExam(event);
  const id = pathParam(event, 'id', QUESTION_ID);
  const labs = ctx.file.labs ?? [];
  const index = labs.findIndex((lab) => lab.id === id);
  if (index < 0) throw new HttpError(404, '課題が見つかりません');
  return { ...ctx, id, labs, index, lab: labs[index] };
}

async function getCatalog(userId: string): Promise<CatalogResponse> {
  const [catalog, items] = await Promise.all([loadCatalog(), listAllProgress(userId)]);
  return {
    categories: catalog.categories.map(({ exams, ...category }) => ({
      ...category,
      exams: exams.map(({ questionIds, labIds, ...exam }) => {
        const prefix = examPrefix(exam.category, exam.exam);
        // 問題を削除した後も履歴は残るため、今ある問題の履歴だけを数える
        const ids = questionIds && new Set(questionIds);
        const labs = new Set(labIds ?? []);
        const mastery = emptyMasteryCounts();
        const labMastery = emptyMasteryCounts();
        for (const item of items) {
          if (!item.qkey.startsWith(prefix)) continue;
          const id = item.qkey.slice(prefix.length);
          // 実技ラボの結果は問題の習熟度に混ぜず、別に数える
          if (id.startsWith(LAB_PROGRESS_PREFIX)) {
            if (labs.has(id.slice(LAB_PROGRESS_PREFIX.length))) labMastery[masteryOf(item.history)]++;
            continue;
          }
          if (ids && !ids.has(id)) continue;
          mastery[masteryOf(item.history)]++;
        }
        // 問題番号の一覧が無い古いカタログでは消えた問題の履歴も数えるため、負にならないよう丸める
        const answered = mastery.mastered + mastery.shaky + mastery.weak;
        mastery.unanswered = Math.max(0, exam.questionCount - answered);
        labMastery.unanswered = labs.size - (labMastery.mastered + labMastery.shaky + labMastery.weak);
        const drill = items.some((item) => item.qkey === drillKey(exam.category, exam.exam));
        const archive = items.find((item) => item.qkey === archiveKey(exam.category, exam.exam));
        return {
          ...exam,
          mastery,
          drill,
          archivedAt: archive?.archivedAt ?? null,
          labCount: labs.size,
          labMastery,
        };
      }),
    })),
  };
}

async function getQuestionList(event: Event, userId: string): Promise<QuestionListResponse> {
  const { category, exam, file } = await requireExam(event);
  const [catalog, progressMap, drill, archivedAt] = await Promise.all([
    loadCatalog(),
    listExamProgress(userId, category, exam),
    getDrill(userId, category, exam),
    getArchive(userId, category, exam),
  ]);
  const summary = catalog.categories
    .find((c) => c.category === category)
    ?.exams.find((e) => e.exam === exam) ?? {
    category,
    exam,
    name: file.name,
    code: file.code,
    order: 100,
    questionCount: file.questions.length,
  };

  const mastery = emptyMasteryCounts();
  const questions = file.questions.map((q, i) => {
    const progress = toProgress(q.id, progressMap.get(q.id));
    mastery[progress.mastery]++;
    return { ...progress, number: i + 1 };
  });
  const labs = (file.labs ?? []).map((lab) => ({
    ...toProgress(lab.id, progressMap.get(labProgressId(lab.id))),
    title: lab.title,
    domain: lab.domain,
    minutes: lab.minutes,
  }));
  return { exam: summary, mastery, questions, drill: resumableDrill(drill, file), archivedAt, labs };
}

async function getLab(event: Event, userId: string): Promise<LabDetailResponse> {
  const { category, exam, id, labs, index, lab } = await requireLab(event);
  const item = await getProgress(userId, category, exam, labProgressId(id));
  return {
    ...lab,
    number: index + 1,
    total: labs.length,
    prev: labs[index - 1]?.id ?? null,
    next: labs[index + 1]?.id ?? null,
    progress: toProgress(id, item),
  };
}

async function postLabResult(event: Event, userId: string): Promise<LabResultResponse> {
  const { category, exam, id } = await requireLab(event);
  const { passed } = (parseBody(event) ?? {}) as Partial<LabResultRequest>;
  if (typeof passed !== 'boolean') throw new HttpError(400, '結果の指定が不正です');
  const item = await recordAnswer(userId, category, exam, labProgressId(id), passed);
  return { progress: toProgress(id, item) };
}

/**
 * 問題が削除されていたら並びから外し、次に解く問題が無くなっていたらその先の問題に合わせる。
 * 残りの問題がすべて無くなっていたら再開できないので null
 */
function resumableDrill(drill: Drill | undefined, file: ExamFile): Drill | null {
  if (!drill) return null;
  const exists = new Set(file.questions.map((q) => q.id));
  const start = drill.queue.indexOf(drill.current);
  const rest = drill.queue.slice(Math.max(0, start)).filter((id) => exists.has(id));
  if (rest.length === 0) return null;
  return { ...drill, queue: drill.queue.filter((id) => exists.has(id)), current: rest[0] };
}

function parseBody(event: Event): unknown {
  const body = event.isBase64Encoded && event.body
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(body ?? '');
  } catch {
    throw new HttpError(400, 'リクエストの形式が不正です');
  }
}

async function startDrill(event: Event, userId: string): Promise<StartDrillResponse> {
  const { category, exam, file } = await requireExam(event);
  const { filter, order, queue } = (parseBody(event) ?? {}) as Partial<StartDrillRequest>;
  if (!DRILL_FILTERS.includes(filter as never) || !DRILL_ORDERS.includes(order as never)) {
    throw new HttpError(400, '出題の条件が不正です');
  }
  const exists = new Set(file.questions.map((q) => q.id));
  if (
    !Array.isArray(queue) ||
    queue.length === 0 ||
    !queue.every((id) => typeof id === 'string' && exists.has(id)) ||
    new Set(queue).size !== queue.length
  ) {
    throw new HttpError(400, '問題の並びが不正です');
  }
  const drill: Drill = { id: randomUUID(), filter: filter!, order: order!, queue, current: queue[0] };
  await putDrill(userId, category, exam, drill);
  return drill;
}

async function patchDrill(event: Event, userId: string): Promise<UpdateDrillResponse> {
  const { category, exam } = await requireExam(event);
  const { id, current } = (parseBody(event) ?? {}) as Partial<UpdateDrillRequest>;
  if (typeof id !== 'string' || !id || (current !== null && typeof current !== 'string')) {
    throw new HttpError(400, '演習の指定が不正です');
  }
  return { updated: await updateDrill(userId, category, exam, id, current) };
}

async function getQuestion(event: Event, userId: string): Promise<QuestionDetailResponse> {
  const { category, exam, file, id, question, number } = await requireQuestion(event);
  const item = await getProgress(userId, category, exam, id);
  return {
    id,
    number,
    total: file.questions.length,
    question: question.question,
    choices: question.choices,
    selectCount: question.answers.length,
    progress: toProgress(id, item),
  };
}

function parseAnswer(parsed: unknown, choiceCount: number): number[] {
  const selected = (parsed as Partial<AnswerRequest>)?.selected;
  if (
    !Array.isArray(selected) ||
    selected.length === 0 ||
    selected.length > choiceCount ||
    !selected.every((v) => Number.isInteger(v) && v >= 0 && v < choiceCount) ||
    new Set(selected).size !== selected.length
  ) {
    throw new HttpError(400, '選択肢の指定が不正です');
  }
  return selected as number[];
}

async function postAnswer(event: Event, userId: string): Promise<AnswerResponse> {
  const { category, exam, id, question } = await requireQuestion(event);
  const selected = parseAnswer(parseBody(event), question.choices.length);
  const correct = isCorrect(selected, question.answers);
  const item = await recordAnswer(userId, category, exam, id, correct);
  return {
    correct,
    answers: question.answers,
    explanations: question.explanations,
    diagramChoices: question.diagramChoices ?? [],
    progress: toProgress(id, item),
  };
}

async function getDiagram(event: Event, userId: string): Promise<DiagramResponse> {
  const { category, exam, id, question } = await requireQuestion(event);
  const choice = Number(pathParam(event, 'choice', /^\d{1,2}$/));
  if (!question.diagramChoices?.includes(choice)) throw new HttpError(404, '図解がありません');
  // 図解は正解を含むため、回答したことのある問題だけに返す
  const item = await getProgress(userId, category, exam, id);
  if (!item || item.attempts === 0) throw new HttpError(403, '回答すると図解を表示できます');
  const image = await loadDiagram(category, exam, id, choice);
  if (!image) throw new HttpError(404, '図解がありません');
  return { image };
}

/** 問題 JSON をすべてキャッシュに載せておく（最初の回答で S3 からの読み込みを待たせない） */
async function warmUp(): Promise<void> {
  const started = Date.now();
  try {
    const catalog = await loadCatalog();
    await Promise.all(
      catalog.categories.flatMap((c) => c.exams.map((e) => loadExam(e.category, e.exam))),
    );
  } catch (err) {
    // 温め損ねても次の回で取り直せる。投げると Errors のアラームが鳴るので、ログに残すだけにする
    console.error('問題データの事前読み込みに失敗しました', err);
  }
  console.log(JSON.stringify({ route: 'warmup', ms: Date.now() - started }));
}

export async function handler(event: Event | WarmupEvent): Promise<APIGatewayProxyResultV2 | void> {
  if ('warmup' in event) return warmUp();
  const started = Date.now();
  const res = await route(event);
  // どの API が遅いかをログで追えるように、経路ごとの処理時間を残す
  const status = typeof res === 'object' ? res.statusCode : undefined;
  console.log(JSON.stringify({ route: event.routeKey, status, ms: Date.now() - started }));
  return res;
}

async function route(event: Event): Promise<APIGatewayProxyResultV2> {
  const userId = event.requestContext.authorizer?.jwt?.claims?.sub;
  if (typeof userId !== 'string' || !userId) return errorJson(401, 'unauthorized');

  try {
    switch (event.routeKey) {
      case 'GET /catalog':
        return json(200, await getCatalog(userId));
      case 'GET /exams/{category}/{exam}/questions':
        return json(200, await getQuestionList(event, userId));
      case 'GET /exams/{category}/{exam}/questions/{id}':
        return json(200, await getQuestion(event, userId));
      case 'POST /exams/{category}/{exam}/questions/{id}/answer':
        return json(200, await postAnswer(event, userId));
      case 'GET /exams/{category}/{exam}/questions/{id}/diagrams/{choice}':
        return json(200, await getDiagram(event, userId));
      case 'DELETE /exams/{category}/{exam}/progress': {
        const { category, exam } = await requireExam(event);
        const res: ResetProgressResponse = { deleted: await resetExamProgress(userId, category, exam) };
        return json(200, res);
      }
      case 'PUT /exams/{category}/{exam}/drill':
        return json(200, await startDrill(event, userId));
      case 'PATCH /exams/{category}/{exam}/drill':
        return json(200, await patchDrill(event, userId));
      case 'PUT /exams/{category}/{exam}/archive': {
        const { category, exam } = await requireExam(event);
        const res: ArchiveResponse = { archivedAt: await putArchive(userId, category, exam) };
        return json(200, res);
      }
      case 'DELETE /exams/{category}/{exam}/archive': {
        const { category, exam } = await requireExam(event);
        await deleteArchive(userId, category, exam);
        const res: ArchiveResponse = { archivedAt: null };
        return json(200, res);
      }
      case 'GET /exams/{category}/{exam}/labs/{id}':
        return json(200, await getLab(event, userId));
      case 'POST /exams/{category}/{exam}/labs/{id}/result':
        return json(200, await postLabResult(event, userId));
      default:
        return errorJson(404, 'not found');
    }
  } catch (err) {
    if (err instanceof HttpError) return errorJson(err.status, err.message);
    console.error(err);
    return errorJson(500, 'internal error');
  }
}
