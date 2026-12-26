import { IconArrowRight, IconChevron, IconLayers } from '../components/Icons';
import { TECHNIQUES } from '../data/techniques';
import type { TechniqueStat } from '../lib/stats';
import { formatScore } from '../lib/utils';

interface TechniquesScreenProps {
  techniques: TechniqueStat[];
  onGoTrain: () => void;
}

export function TechniquesScreen({ techniques, onGoTrain }: TechniquesScreenProps) {
  const statById = new Map(techniques.map((t) => [t.id, t]));
  const usedCount = techniques.filter((t) => t.uses > 0).length;

  return (
    <div className="screen techniques-screen">
      <div className="page-head">
        <h1 className="page-title">Приёмы</h1>
        <p className="page-lead">
          16 рабочих приёмов стендапа. Не догмы, а рычаги: когда первая идея кажется плоской, открой один из них и
          попробуй применить к своему ответу.
        </p>
      </div>

      <div className="techniques-summary">
        <IconLayers size={18} />
        <span>
          {usedCount === 0
            ? 'Тренер пока не отметил ни одного приёма в твоих ответах.'
            : `В твоих ответах тренер узнал ${usedCount} из ${TECHNIQUES.length} приёмов.`}
        </span>
      </div>

      <div className="tech-list">
        {TECHNIQUES.map((tech, index) => {
          const stat = statById.get(tech.id);
          return (
            <details className="tech-card" key={tech.id}>
              <summary>
                <span className="tech-num">{String(index + 1).padStart(2, '0')}</span>
                <span className="tech-summary-main">
                  <span className="tech-name">{tech.name}</span>
                  <span className="tech-short">{tech.short}</span>
                </span>
                <span className="tech-summary-side">
                  {stat && stat.uses > 0 ? (
                    <span className="tech-uses">
                      {stat.uses}× · {formatScore(stat.avgFun ?? 0)}
                    </span>
                  ) : (
                    <span className="tech-unused">не пробовал</span>
                  )}
                  <IconChevron size={18} />
                </span>
              </summary>
              <div className="tech-body">
                <p className="tech-desc">{tech.description}</p>
                <div className="tech-example">
                  <span className="tech-label">Пример</span>
                  <p>{tech.example}</p>
                </div>
                <div className="tech-mistake">
                  <span className="tech-label">Частый промах</span>
                  <p>{tech.mistake}</p>
                </div>
                <div className="tech-exercise">
                  <span className="tech-label">Попробуй</span>
                  <p>{tech.exercise}</p>
                </div>
              </div>
            </details>
          );
        })}
      </div>

      <div className="collection-foot">
        <button type="button" className="btn btn-primary btn-block" onClick={onGoTrain}>
          Применить на сетапе <IconArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
