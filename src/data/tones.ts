import type { ReplyTone } from '../types';

export interface ReplyToneMeta {
  id: ReplyTone;
  label: string;
  /** Короткая подсказка для пользователя. */
  hint: string;
  /** Описание тона для промпта. */
  prompt: string;
}

export const REPLY_TONES: ReplyToneMeta[] = [
  {
    id: 'any',
    label: 'Любой',
    hint: 'Смесь приёмов и настроений',
    prompt:
      'любой: смешивай иронию, неожиданные повороты, самоиронию, абсурд и наблюдения — лишь бы было смешно и разнообразно.',
  },
  {
    id: 'friendly',
    label: 'Тёплый',
    hint: 'По-доброму, без колкостей',
    prompt: 'тёплый и дружелюбный: мягкий юмор, поддержка, самоирония и добрые подколы без колкостей.',
  },
  {
    id: 'ironic',
    label: 'Ироничный',
    hint: 'С лёгким сарказмом и подколом',
    prompt:
      'ироничный: тонкий сарказм, лёгкий подкол, игра слов; остро, но без грубости и унижения собеседника.',
  },
  {
    id: 'absurd',
    label: 'Абсурдный',
    hint: 'Сюрреализм и неожиданные повороты',
    prompt:
      'абсурдный: сюрреалистичная логика, неожиданные сравнения, нелепые допущения, поданные абсолютно серьёзно.',
  },
];

export const REPLY_TONE_MAP: Record<ReplyTone, ReplyToneMeta> = Object.fromEntries(
  REPLY_TONES.map((t) => [t.id, t]),
) as Record<ReplyTone, ReplyToneMeta>;
