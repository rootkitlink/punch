import type { MistakeId } from '../types';

export interface MistakeMeta {
  id: MistakeId;
  label: string;
  hint: string;
}

export const MISTAKES: MistakeMeta[] = [
  { id: 'cliche', label: 'Баян', hint: 'Избитая истина или бородатая шутка, которую все уже слышали.' },
  { id: 'first_idea', label: 'Первая ассоциация', hint: 'Самая очевидная мысль, которая приходит в голову сразу.' },
  { id: 'no_twist', label: 'Нет поворота', hint: 'Мысль идёт по прямой: читатель угадывает концовку заранее.' },
  { id: 'weak_ending', label: 'Слабый финал', hint: 'Последние слова не бьют: шутка выдыхается к концу.' },
  { id: 'overexplained', label: 'Лишние объяснения', hint: 'Шутка объясняет сама себя — магия исчезает.' },
  { id: 'too_long', label: 'Длинно', hint: 'Слишком много слов: краткость — часть удара.' },
  { id: 'off_topic', label: 'Не в тот сетап', hint: 'Ответ не отвечает на реплику или игнорирует контекст.' },
  { id: 'mean', label: 'Обидно', hint: 'Шутка унижает человека или группу, а не ситуацию.' },
  { id: 'nonsense', label: 'Абсурд без опоры', hint: 'Смысл не собирается: непонятно, что и почему смешно.' },
  { id: 'borrowed', label: 'Чужая шутка', hint: 'Узнаваемая цитата или мем без собственного поворота.' },
];

export const MISTAKE_MAP: Record<MistakeId, MistakeMeta> = Object.fromEntries(
  MISTAKES.map((m) => [m.id, m]),
) as Record<MistakeId, MistakeMeta>;
