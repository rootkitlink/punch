export type VerdictTone = 'bad' | 'meh' | 'ok' | 'good' | 'great';

export interface Verdict {
  label: string;
  tone: VerdictTone;
}

export function verdictFor(fun: number): Verdict {
  if (fun <= 2) return { label: 'Не шутка', tone: 'bad' };
  if (fun <= 4) return { label: 'Заготовка', tone: 'meh' };
  if (fun <= 6) return { label: 'Есть зачатки', tone: 'ok' };
  if (fun <= 8) return { label: 'Смешно', tone: 'good' };
  return { label: 'Панч!', tone: 'great' };
}

export const SUBSCORE_META: Array<{ key: 'fit' | 'twist' | 'craft' | 'fresh' | 'taste'; label: string; hint: string }> = [
  { key: 'fit', label: 'Попадание', hint: 'Насколько ответ отвечает именно на этот сетап и его контекст' },
  { key: 'twist', label: 'Поворот', hint: 'Есть ли слом ожидания и сходится ли он' },
  { key: 'craft', label: 'Форма', hint: 'Краткость, ритм, конкретика, сила последнего слова' },
  { key: 'fresh', label: 'Свежесть', hint: 'Не баян и не первая очевидная ассоциация' },
  { key: 'taste', label: 'Уместность', hint: 'Смешно без унижения и в тему' },
];
