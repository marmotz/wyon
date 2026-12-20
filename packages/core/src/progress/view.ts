import { countWords } from '../body';
import type { Loaded } from '../loader';
import type { PlanNode } from '../plan';
import type { WyonText } from '../text';
import {
  computeStreak,
  dailyTarget,
  dayEntry,
  goalState,
  type DayEntry,
  type DayLog,
  type GoalState,
  type ProgressDisplay,
  type ProgressFile,
  type Streak,
} from './progress';

/** Key of `byStatus` for texts that have no status: a neutral element (progress.md). */
export const NO_STATUS = '';

export type ProgressNode =
  | {
      readonly kind: 'text';
      readonly id: string;
      readonly title: string;
      readonly status?: string;
      readonly words: number;
      readonly goal?: GoalState;
    }
  | {
      readonly kind: 'section';
      readonly id: string;
      readonly title: string;
      /** Words of every text below. */
      readonly words: number;
      readonly textCount: number;
      /** Texts below by status: "3 of 5 revised" is `byStatus.revised` over `textCount`. */
      readonly byStatus: Readonly<Record<string, number>>;
      readonly goal?: GoalState;
      readonly children: readonly ProgressNode[];
    };

export interface ProgressView {
  /** Words of every text of the project (manuscript words only). */
  readonly totalWords: number;
  readonly today: DayEntry;
  readonly session: DayEntry;
  readonly goals: {
    /** `computed` when the author typed no figure and it comes from the project goal and its date. */
    readonly daily?: GoalState & { readonly computed?: boolean };
    readonly project?: GoalState & { readonly date?: string };
  };
  /** Words a day needed to meet the project date, whether or not the author set their own figure. */
  readonly computedDaily?: number;
  readonly streak: Streak;
  readonly display: ProgressDisplay;
  readonly textCount: number;
  readonly byStatus: Readonly<Record<string, number>>;
  /** The plan with counts. */
  readonly items: readonly ProgressNode[];
  /** Texts outside the plan. */
  readonly unplaced: readonly Extract<ProgressNode, { kind: 'text' }>[];
}

function addStatus(into: Record<string, number>, status: string | undefined, n = 1): void {
  const key = status ?? NO_STATUS;
  into[key] = (into[key] ?? 0) + n;
}

export function buildProgress(input: {
  readonly plan: readonly PlanNode[];
  readonly texts: ReadonlyMap<string, Loaded<WyonText>>;
  readonly file: ProgressFile;
  readonly today: string;
  readonly session: DayLog;
}): ProgressView {
  const { file, texts } = input;
  const placed = new Set<string>();
  const byStatus: Record<string, number> = {};

  const textNode = (text: WyonText): Extract<ProgressNode, { kind: 'text' }> => {
    const words = countWords(text.body);
    const goal = goalState(file.goals.texts[text.id], words);
    return { kind: 'text', id: text.id, title: text.title, ...(text.status === undefined ? {} : { status: text.status }), words, ...(goal ? { goal } : {}) };
  };

  const walk = (nodes: readonly PlanNode[]): ProgressNode[] =>
    nodes.flatMap((node): ProgressNode[] => {
      if (node.kind === 'text') {
        const text = texts.get(node.id);
        if (!text || placed.has(node.id)) return [];
        placed.add(node.id);
        const n = textNode(text.value);
        addStatus(byStatus, n.status);
        return [n];
      }
      const children = walk(node.children);
      const own: Record<string, number> = {};
      let words = 0;
      let textCount = 0;
      for (const child of children) {
        if (child.kind === 'text') {
          words += child.words;
          textCount += 1;
          addStatus(own, child.status);
        } else {
          words += child.words;
          textCount += child.textCount;
          for (const [status, n] of Object.entries(child.byStatus)) addStatus(own, status || undefined, n);
        }
      }
      const goal = goalState(file.goals.sections[node.id], words);
      return [{ kind: 'section', id: node.id, title: node.title, words, textCount, byStatus: own, ...(goal ? { goal } : {}), children }];
    });

  const items = walk(input.plan);
  const unplaced = [...texts.values()]
    .filter((t) => !placed.has(t.value.id))
    .map((t) => textNode(t.value))
    .sort((a, b) => a.title.localeCompare(b.title) || (a.id < b.id ? -1 : 1));
  for (const t of unplaced) addStatus(byStatus, t.status);

  const totalWords = [...texts.values()].reduce((sum, t) => sum + countWords(t.value.body), 0);
  const today = dayEntry(input.today, file.days[input.today]);
  const session = dayEntry(input.today, input.session);
  const project = file.goals.project;
  const projectState = project ? goalState(project.words, totalWords) : undefined;
  const computed = project ? dailyTarget(project, totalWords - today.net, input.today) : undefined;
  const dailyState = goalState(file.goals.daily ?? computed, Math.max(0, today.net));
  const daily = dailyState && file.goals.daily === undefined ? { ...dailyState, computed: true } : dailyState;

  return {
    totalWords,
    today,
    session,
    goals: {
      ...(daily ? { daily } : {}),
      ...(projectState ? { project: { ...projectState, ...(project?.date ? { date: project.date } : {}) } } : {}),
    },
    ...(computed === undefined ? {} : { computedDaily: computed }),
    streak: computeStreak(file.days, input.today),
    display: file.display,
    textCount: texts.size,
    byStatus,
    items,
    unplaced,
  };
}
