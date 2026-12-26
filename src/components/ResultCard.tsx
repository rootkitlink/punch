import { MISTAKE_MAP } from '../data/mistakes';
import { TECHNIQUE_MAP } from '../data/techniques';
import type { Attempt } from '../types';
import { SUBSCORE_META, verdictFor } from '../lib/verdict';
import { IconBookmark, IconCheck, IconThumbDown, IconThumbUp, IconX } from './Icons';

interface ResultCardProps {
  attempt: Attempt;
  heading?: string;
  isSaved: boolean;
  onSave: () => void;
  onFeedback: (value: 'agree' | 'disagree' | null) => void;
}

export function ResultCard({ attempt, heading = 'Твой ответ', isSaved, onSave, onFeedback }: ResultCardProps) {
  const ev = attempt.evaluation;
  const verdict = verdictFor(ev.fun);

  return (
    <article className={`result-card tone-${verdict.tone}`}>
      <div className="answer-block">
        <div className="answer-label">{heading}</div>
        <p className="answer-text">«{attempt.text}»</p>
      </div>

      <div className="score-head">
        <div className="score-num" aria-label={`Оценка ${ev.fun} из 10`}>
          <span className="score-big">{ev.fun}</span>
          <span className="score-of">/10</span>
        </div>
        <div className="score-verdict">
          <span className={`verdict-sticker verdict-${verdict.tone}`}>{verdict.label}</span>
          <div className="verdict-notes">
            {ev.tasteCapped && <span className="note-chip">снижено за уместность</span>}
            {ev.uncertain && <span className="note-chip">спорная оценка</span>}
            {attempt.demo && <span className="note-chip">демо-разбор</span>}
          </div>
        </div>
      </div>

      <div className="subscores" aria-label="Оценки по критериям">
        {SUBSCORE_META.map((sub) => {
          const value = ev.scores[sub.key];
          return (
            <div className="subscore-row" key={sub.key} title={sub.hint}>
              <span className="subscore-label">{sub.label}</span>
              <span className="subscore-track" aria-hidden="true">
                <span
                  className={`subscore-fill ${value <= 4 ? 'is-low' : value >= 8 ? 'is-high' : ''}`}
                  style={{ width: `${Math.max(4, Math.min(100, value * 10))}%` }}
                />
              </span>
              <span className={`subscore-value ${value <= 4 ? 'is-low' : value >= 8 ? 'is-high' : ''}`}>{value}</span>
            </div>
          );
        })}
      </div>

      {(ev.techniqueUsed.length > 0 || ev.mistakes.length > 0) && (
        <div className="tag-section">
          {ev.techniqueUsed.length > 0 && (
            <div className="tag-row">
              <span className="tag-title">Приёмы</span>
              {ev.techniqueUsed.map((id) => (
                <span className="chip chip-ink" key={id} title={TECHNIQUE_MAP[id]?.description}>
                  {TECHNIQUE_MAP[id]?.name ?? id}
                </span>
              ))}
            </div>
          )}
          {ev.mistakes.length > 0 && (
            <div className="tag-row">
              <span className="tag-title">Ошибки</span>
              {ev.mistakes.map((id) => (
                <span className="chip chip-coral" key={id} title={MISTAKE_MAP[id]?.hint}>
                  {MISTAKE_MAP[id]?.label ?? id}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="feedback-grid">
        <section className="fb-col fb-works" aria-label="Что сработало">
          <h4 className="fb-title">
            <span className="fb-icon fb-icon-good">
              <IconCheck size={14} />
            </span>
            Что сработало
          </h4>
          {ev.works.length > 0 ? (
            <ul className="fb-list">
              {ev.works.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="fb-empty">Пока не за что зацепиться — начни со второй попытки.</p>
          )}
        </section>

        <section className="fb-col fb-kills" aria-label="Что мешает">
          <h4 className="fb-title">
            <span className="fb-icon fb-icon-bad">
              <IconX size={14} />
            </span>
            Что мешает
          </h4>
          {ev.kills.length > 0 ? (
            <ul className="fb-list">
              {ev.kills.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="fb-empty">Явных провалов нет — хороший знак.</p>
          )}
        </section>
      </div>

      <div className="advice-box">
        <div className="advice-label">Совет тренера</div>
        <p className="advice-text">{ev.advice}</p>
        {ev.drill && <p className="advice-drill">Упражнение: {ev.drill}</p>}
      </div>

      <div className="result-actions">
        <button
          type="button"
          className={`chip-btn save-btn ${isSaved ? 'is-saved' : ''}`}
          onClick={onSave}
          disabled={isSaved}
        >
          <IconBookmark size={16} />
          {isSaved ? 'В копилке' : 'В копилку'}
        </button>

        <div className="feedback-buttons">
          <span className="feedback-q">Оценка честная?</span>
          <button
            type="button"
            className={`icon-toggle ${attempt.feedback === 'agree' ? 'is-on' : ''}`}
            aria-label="Да, оценка честная"
            aria-pressed={attempt.feedback === 'agree'}
            onClick={() => onFeedback(attempt.feedback === 'agree' ? null : 'agree')}
          >
            <IconThumbUp size={17} />
          </button>
          <button
            type="button"
            className={`icon-toggle ${attempt.feedback === 'disagree' ? 'is-on' : ''}`}
            aria-label="Нет, оценка несправедливая"
            aria-pressed={attempt.feedback === 'disagree'}
            onClick={() => onFeedback(attempt.feedback === 'disagree' ? null : 'disagree')}
          >
            <IconThumbDown size={17} />
          </button>
        </div>
      </div>
    </article>
  );
}
