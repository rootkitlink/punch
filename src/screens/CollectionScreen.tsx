import { useEffect, useRef, useState } from 'react';
import { BrandMark, IconArrowRight, IconBookmark, IconCopy, IconTrash } from '../components/Icons';
import { CATEGORY_META, SETUP_MAP } from '../data/setups';
import { TECHNIQUE_MAP } from '../data/techniques';
import { copyText, formatRelative, plural, truncate } from '../lib/utils';
import type { SavedJoke } from '../types';

interface CollectionScreenProps {
  jokes: SavedJoke[];
  onRemove: (id: string) => void;
  onGoTrain: () => void;
}

export function CollectionScreen({ jokes, onRemove, onGoTrain }: CollectionScreenProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async (joke: SavedJoke) => {
    const ok = await copyText(joke.text);
    if (!ok) return;
    setCopiedId(joke.id);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
  };

  if (jokes.length === 0) {
    return (
      <div className="screen collection-screen">
        <div className="page-head">
          <h1 className="page-title">Копилка</h1>
          <p className="page-lead">Твои лучшие ответы и варианты ИИ — под рукой, чтобы потом рассказать.</p>
        </div>
        <div className="empty-card">
          <span className="empty-logo">
            <BrandMark size={56} />
          </span>
          <h2 className="empty-title">Пока пусто</h2>
          <p className="empty-text">
            Когда ответ или вариант ИИ покажется достойным, нажми «В копилку» — он появится здесь. Это твой личный
            запас проверенных шуток.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoTrain}>
            К тренировке <IconArrowRight size={18} />
          </button>
        </div>
      </div>
    );
  }

  const sorted = [...jokes].sort((a, b) => b.createdAt - a.createdAt);
  const groups: Array<{ label: string; items: SavedJoke[] }> = [];
  for (const joke of sorted) {
    const label = formatRelative(joke.createdAt).split(',')[0];
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(joke);
    else groups.push({ label, items: [joke] });
  }

  return (
    <div className="screen collection-screen">
      <div className="page-head">
        <h1 className="page-title">Копилка</h1>
        <p className="page-lead">
          {jokes.length} {plural(jokes.length, 'шутка', 'шутки', 'шуток')} в личном запасе. Копируй и рассказывай.
        </p>
      </div>

      {groups.map((group) => (
        <section className="joke-group" key={group.label}>
          <h2 className="group-title">{group.label}</h2>
          <div className="joke-list">
            {group.items.map((joke) => {
              const setup = SETUP_MAP[joke.setupId];
              const techniqueName = joke.technique
                ? TECHNIQUE_MAP[joke.technique]?.name
                : joke.techniqueLabel || null;
              const confirming = confirmId === joke.id;
              const sourceLabel =
                joke.source === 'mine' ? 'Мой ответ' : joke.source === 'reply' ? 'Ответ ИИ' : 'Вариант ИИ';
              const sourceSticker =
                joke.source === 'mine' ? 'sticker-ink' : joke.source === 'reply' ? 'sticker-coral' : 'sticker-yellow';
              return (
                <article className="joke-card" key={joke.id}>
                  <div className="joke-top">
                    <span className={`sticker ${sourceSticker}`}>{sourceLabel}</span>
                    {typeof joke.fun === 'number' && <span className="joke-fun">{joke.fun}/10</span>}
                    {techniqueName && <span className="chip chip-outline">{techniqueName}</span>}
                  </div>

                  <p className="joke-text">«{joke.text}»</p>
                  {joke.why && <p className="joke-why">{joke.why}</p>}

                  {setup ? (
                    <p className="joke-setup">
                      <span className="joke-setup-tag">{CATEGORY_META[setup.category].label}</span>
                      {truncate(setup.text, 120)}
                    </p>
                  ) : joke.phrase ? (
                    <p className="joke-setup">
                      <span className="joke-setup-tag">Фраза</span>«{truncate(joke.phrase, 120)}»
                    </p>
                  ) : null}

                  <div className="joke-actions">
                    <button type="button" className="chip-btn" onClick={() => void handleCopy(joke)}>
                      <IconCopy size={15} /> {copiedId === joke.id ? 'Скопировано' : 'Копировать'}
                    </button>
                    {confirming ? (
                      <span className="confirm-inline">
                        <span>Удалить?</span>
                        <button
                          type="button"
                          className="chip-btn chip-btn-danger"
                          onClick={() => {
                            onRemove(joke.id);
                            setConfirmId(null);
                          }}
                        >
                          Да
                        </button>
                        <button type="button" className="chip-btn" onClick={() => setConfirmId(null)}>
                          Нет
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="chip-btn chip-btn-quiet"
                        aria-label="Удалить из копилки"
                        onClick={() => setConfirmId(joke.id)}
                      >
                        <IconTrash size={15} /> Удалить
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}

      <div className="collection-foot">
        <button type="button" className="btn btn-secondary btn-block" onClick={onGoTrain}>
          <IconBookmark size={17} /> Пополнить копилку на тренировке
        </button>
      </div>
    </div>
  );
}
