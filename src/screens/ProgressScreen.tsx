import { IconArrowRight, IconBulb, IconChart, IconChevron, IconFlame, IconLayers } from '../components/Icons';
import { CATEGORY_META, SETUP_MAP } from '../data/setups';
import { TECHNIQUE_MAP } from '../data/techniques';
import type { Stats } from '../lib/stats';
import { SUBSCORE_META, verdictFor } from '../lib/verdict';
import { formatDayMonth, formatRelative, formatScore, plural, truncate } from '../lib/utils';

interface ProgressScreenProps {
  stats: Stats;
  onGoTrain: () => void;
  onOpenTechniques: () => void;
}

function formatDelta(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  if (rounded > 0) return `+${formatScore(rounded)}`;
  return formatScore(rounded);
}

export function ProgressScreen({ stats, onGoTrain, onOpenTechniques }: ProgressScreenProps) {
  if (stats.totalAttempts === 0) {
    return (
      <div className="screen progress-screen">
        <div className="page-head">
          <h1 className="page-title">Прогресс</h1>
          <p className="page-lead">Серия дней, средние баллы, карта приёмов и история тренировок.</p>
        </div>
        <div className="empty-card">
          <span className="empty-logo">
            <IconChart size={36} />
          </span>
          <h2 className="empty-title">Здесь появится твой прогресс</h2>
          <p className="empty-text">
            Сделай первую попытку — и увидишь, какие приёмы уже работают, а над чем стоит поработать. Данные
            хранятся только в этом браузере.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoTrain}>
            К тренировке <IconArrowRight size={18} />
          </button>
        </div>
      </div>
    );
  }

  const maxDayCount = Math.max(1, ...stats.days.map((d) => d.count));
  const usedTechs = stats.techniques.filter((t) => t.uses > 0).sort((a, b) => b.uses - a.uses || (b.avgFun ?? 0) - (a.avgFun ?? 0));
  const usedTechsShown = usedTechs.slice(0, 6);
  const attemptedCategories = stats.categories.filter((c) => c.attempts > 0).sort((a, b) => b.attempts - a.attempts);
  const historyShown = stats.history.filter((h) => h.first || h.second).slice(0, 20);

  return (
    <div className="screen progress-screen">
      <div className="page-head">
        <h1 className="page-title">Прогресс</h1>
        <p className="page-lead">Коротко о главном: что получается, что проседает и над чем работать дальше.</p>
      </div>

      {/* ── Плитки-сводка ── */}
      <div className="tiles-grid">
        <div className="tile">
          <div className="tile-icon tile-icon-flame">
            <IconFlame size={18} />
          </div>
          <div className="tile-value">{stats.streak}</div>
          <div className="tile-label">{plural(stats.streak, 'день подряд', 'дня подряд', 'дней подряд')}</div>
          <div className="tile-sub">лучшая серия — {stats.bestStreak}</div>
        </div>
        <div className="tile">
          <div className="tile-icon tile-icon-star">
            <IconChart size={18} />
          </div>
          <div className="tile-value">{stats.avgFun !== null ? formatScore(stats.avgFun) : '—'}</div>
          <div className="tile-label">средний балл</div>
          <div className="tile-sub">по {stats.totalAttempts} {plural(stats.totalAttempts, 'попытке', 'попыткам', 'попыткам')}</div>
        </div>
        <div className="tile">
          <div className="tile-icon tile-icon-coral">
            <IconFlame size={18} />
          </div>
          <div className="tile-value">{stats.best ? stats.best.fun : '—'}</div>
          <div className="tile-label">лучший панч</div>
          <div className="tile-sub">
            {stats.best && stats.best.fun >= 7 ? verdictFor(stats.best.fun).label : 'цель — 7 и выше'}
          </div>
        </div>
        <div className="tile">
          <div className="tile-icon tile-icon-ink">
            <IconLayers size={18} />
          </div>
          <div className="tile-value">{stats.finishedSessions}</div>
          <div className="tile-label">тренировок дожато</div>
          <div className="tile-sub">из {stats.totalSessions} {plural(stats.totalSessions, 'начатой', 'начатых', 'начатых')}</div>
        </div>
      </div>

      {/* ── Активность за 14 дней ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Активность</h2>
          <span className="panel-sub">последние 14 дней</span>
        </div>
        <div className="activity-chart" role="img" aria-label="Количество попыток по дням за последние две недели">
          {stats.days.map((day) => {
            const height = day.count === 0 ? 3 : 8 + (day.count / maxDayCount) * 38;
            const title = `${formatDayMonth(day.dayStart)}: ${day.count} ${plural(day.count, 'попытка', 'попытки', 'попыток')}${
              day.avgFun !== null ? `, средний балл ${formatScore(day.avgFun)}` : ''
            }`;
            return (
              <div className={`activity-col ${day.isToday ? 'is-today' : ''}`} key={day.key} title={title}>
                <div className="activity-bar-wrap">
                  <span
                    className={`activity-bar ${day.count === 0 ? 'is-empty' : ''}`}
                    style={{ height: `${height}px` }}
                  />
                </div>
                <span className="activity-day">{day.dayNum}</span>
              </div>
            );
          })}
        </div>
        <p className="panel-foot">
          Сегодня попыток: {stats.todayCount}. {stats.todayCount === 0 ? 'Один подход — и серия дней не прервётся.' : 'Отличный старт дня.'}
        </p>
      </section>

      {/* ── Динамика: первая → вторая попытка ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Эффект «дожми»</h2>
          {stats.avgDelta !== null && (
            <span className={`delta-pill ${stats.avgDelta > 0 ? 'is-up' : stats.avgDelta < 0 ? 'is-down' : ''}`}>
              {formatDelta(stats.avgDelta)} балла в среднем
            </span>
          )}
        </div>
        {stats.comparedCount > 0 && stats.avgV1 !== null && stats.avgV2 !== null ? (
          <>
            <div className="dyn-bars">
              <div className="dyn-row">
                <span className="dyn-name">Первая попытка</span>
                <span className="subscore-track">
                  <span className="subscore-fill" style={{ width: `${stats.avgV1 * 10}%` }} />
                </span>
                <span className="subscore-value">{formatScore(stats.avgV1)}</span>
              </div>
              <div className="dyn-row">
                <span className="dyn-name">Вторая попытка</span>
                <span className="subscore-track">
                  <span className="subscore-fill is-high" style={{ width: `${stats.avgV2 * 10}%` }} />
                </span>
                <span className="subscore-value">{formatScore(stats.avgV2)}</span>
              </div>
            </div>
            <p className="panel-foot">
              Вторая попытка оказалась смешнее в {stats.improvedCount} из {stats.comparedCount}{' '}
              {plural(stats.comparedCount, 'сессии', 'сессий', 'сессий')}. Это и есть главный навык: не просто
              пошутить, а дожать.
            </p>
          </>
        ) : (
          <p className="panel-foot">
            Пока нет ни одной завершённой второй попытки. Сделай «дожми» в следующей тренировке — и здесь появится
            сравнение: насколько твой второй заход смешнее первого.
          </p>
        )}
      </section>

      {/* ── Средние по критериям ── */}
      {stats.subAverages && (
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">По критериям</h2>
            <span className="panel-sub">средние оценки</span>
          </div>
          <div className="subscores">
            {SUBSCORE_META.map((sub) => {
              const value = stats.subAverages![sub.key];
              const isWeak = stats.weakestSub?.key === sub.key;
              return (
                <div className="subscore-row" key={sub.key} title={sub.hint}>
                  <span className="subscore-label">
                    {sub.label}
                    {isWeak && <em className="weak-mark">проседает</em>}
                  </span>
                  <span className="subscore-track" aria-hidden="true">
                    <span
                      className={`subscore-fill ${value <= 4.5 ? 'is-low' : value >= 7.5 ? 'is-high' : ''}`}
                      style={{ width: `${Math.max(4, Math.min(100, value * 10))}%` }}
                    />
                  </span>
                  <span className="subscore-value">{formatScore(value)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Советы ── */}
      {stats.tips.length > 0 && (
        <section className="tips-list" aria-label="Советы тренера">
          {stats.tips.map((tip, i) => (
            <div className="tip-card" key={i}>
              <div className="tip-icon">
                <IconBulb size={19} />
              </div>
              <div>
                <div className="tip-title">{tip.title}</div>
                <p className="tip-text">{tip.text}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* ── Карта приёмов ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Твои приёмы</h2>
          <button type="button" className="link-btn" onClick={onOpenTechniques}>
            Все 16 <IconArrowRight size={14} />
          </button>
        </div>
        {usedTechsShown.length > 0 ? (
          <>
            <div className="tech-stat-list">
              {usedTechsShown.map((t) => (
                <div className="tech-stat-row" key={t.id}>
                  <span className="tech-stat-name">{t.name}</span>
                  <span className="tech-stat-meta">
                    {t.uses}× · ср. {formatScore(t.avgFun ?? 0)}
                  </span>
                </div>
              ))}
            </div>
            {usedTechs.length < stats.techniques.length && (
              <p className="panel-foot">
                Ещё {stats.techniques.length - usedTechs.length}{' '}
                {plural(stats.techniques.length - usedTechs.length, 'приём', 'приёма', 'приёмов')} пока не встречались в
                твоих разборах — загляни в «Приёмы» и попробуй один осознанно.
              </p>
            )}
          </>
        ) : (
          <p className="panel-foot">
            Тренер пока не узнал в твоих ответах ни одного из 16 приёмов. Это не приговор: попробуй начать с «Слома
            ожидания» или «Самоиронии» — и всё появится.
          </p>
        )}
      </section>

      {/* ── Категории и ошибки ── */}
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Категории</h2>
          <span className="panel-sub">попытки и средний балл</span>
        </div>
        <div className="cat-list">
          {attemptedCategories.map((c) => (
            <div className="cat-row" key={c.id}>
              <span className="cat-name">{CATEGORY_META[c.id].label}</span>
              <span className="cat-meta">
                {c.attempts} {plural(c.attempts, 'попытка', 'попытки', 'попыток')}
              </span>
              <span className="cat-avg">{formatScore(c.avgFun)}</span>
            </div>
          ))}
        </div>
        {stats.mistakes.length > 0 && (
          <div className="mistakes-block">
            <div className="tag-row">
              <span className="tag-title">Частые ошибки</span>
              {stats.mistakes.slice(0, 5).map((m) => (
                <span className="chip chip-coral" key={m.id}>
                  {m.label} ×{m.count}
                </span>
              ))}
            </div>
          </div>
        )}
        {stats.agreement.total > 0 && (
          <p className="panel-foot">
            С оценками тренера ты согласился {stats.agreement.agree} {plural(stats.agreement.agree, 'раз', 'раза', 'раз')} из{' '}
            {stats.agreement.total}. Спасибо за обратную связь — она помогает замечать, где оценка спорная.
          </p>
        )}
      </section>

      {/* ── История ── */}
      <section className="history-section">
        <div className="panel-head">
          <h2 className="panel-title">История</h2>
          <span className="panel-sub">последние тренировки</span>
        </div>
        <div className="history-list">
          {historyShown.map(({ session, first, second }) => {
            const setup = SETUP_MAP[session.setupId];
            const attempts = [first, second].filter((a): a is NonNullable<typeof a> => Boolean(a));
            return (
              <details className="history-card" key={session.id}>
                <summary>
                  <div className="history-main">
                    <div className="history-meta">
                      <span className="history-date">{formatRelative(session.startedAt)}</span>
                      {setup && <span className="history-cat">{CATEGORY_META[setup.category].label}</span>}
                      {session.demo && <span className="history-cat">демо</span>}
                    </div>
                    <p className="history-setup">{setup ? truncate(setup.text, 100) : 'Сетап недоступен'}</p>
                    <div className="history-scores">
                      {first && <span className="score-pill">1-я: {first.evaluation.fun}</span>}
                      {second && <span className="score-pill score-pill-accent">2-я: {second.evaluation.fun}</span>}
                      {!second && !session.completedAt && <span className="score-pill is-muted">не дожал</span>}
                    </div>
                  </div>
                  <IconChevron size={18} />
                </summary>
                <div className="history-body">
                  {setup && (
                    <p className="history-full-setup">
                      <strong>Сетап:</strong> {setup.text}
                    </p>
                  )}
                  {attempts.map((a) => (
                    <div className="history-attempt" key={a.id}>
                      <div className="history-attempt-head">
                        <span>{a.round === 1 ? 'Первая попытка' : 'Вторая попытка'}</span>
                        <span className="history-attempt-score">
                          {a.evaluation.fun}/10 · {verdictFor(a.evaluation.fun).label}
                        </span>
                      </div>
                      <p className="history-answer">«{a.text}»</p>
                      <p className="history-advice">{a.evaluation.advice}</p>
                      {a.evaluation.techniqueUsed.length > 0 && (
                        <div className="tag-row">
                          {a.evaluation.techniqueUsed.map((t) => (
                            <span className="chip chip-outline" key={t}>
                              {TECHNIQUE_MAP[t]?.name ?? t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {session.comparison && (
                    <p className="history-compare">
                      <strong>Сравнение:</strong> {session.comparison.why}
                    </p>
                  )}
                </div>
              </details>
            );
          })}
        </div>
        {stats.history.length > 20 && (
          <p className="panel-foot">Показаны последние 20 тренировок из {stats.history.length}.</p>
        )}
      </section>
    </div>
  );
}
