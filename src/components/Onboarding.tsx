import { BrandMark, IconArrowRight, IconLock } from './Icons';

interface OnboardingProps {
  onSetupAI: () => void;
  onTryDemo: () => void;
}

export function Onboarding({ onSetupAI, onTryDemo }: OnboardingProps) {
  return (
    <div className="onboarding" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="onboarding-card">
        <div className="onboarding-brand">
          <span className="onboarding-tile">
            <BrandMark size={50} />
          </span>
          <div>
            <div className="onboarding-logo">ПАНЧ</div>
            <div className="onboarding-tag">тренажёр остроумия</div>
          </div>
        </div>

        <h1 id="onboarding-title" className="onboarding-title">
          Остроумие — это навык. <span className="hl">Его можно качать.</span>
        </h1>
        <p className="onboarding-lead">
          Не набор шаблонных шуток, а личный тренер: ты отвечаешь на живые сетапы, а ИИ честно разбирает, что
          сработало, и помогает дожать шутку со второй попытки.
        </p>

        <ol className="onboarding-steps">
          <li>
            <span className="step-num">1</span>
            <div>
              <strong>Сетап</strong>
              <span>Живая ситуация или реплика, на которую нужен ответ.</span>
            </div>
          </li>
          <li>
            <span className="step-num">2</span>
            <div>
              <strong>Твой ответ</strong>
              <span>Одна-две фразы. Коротко и по делу.</span>
            </div>
          </li>
          <li>
            <span className="step-num">3</span>
            <div>
              <strong>Разбор и «дожми»</strong>
              <span>Оценка, приёмы, подсказка — и вторая попытка, чтобы стать смешнее.</span>
            </div>
          </li>
        </ol>

        <div className="onboarding-actions">
          <button type="button" className="btn btn-primary btn-block" onClick={onSetupAI}>
            Подключить бесплатный ИИ <IconArrowRight size={18} />
          </button>
          <button type="button" className="btn btn-secondary btn-block" onClick={onTryDemo}>
            Сначала посмотреть демо-режим
          </button>
        </div>

        <p className="onboarding-note">
          <IconLock size={14} /> Ключ и история хранятся только в твоём браузере. Демо-режим работает без ключа.
        </p>
      </div>
    </div>
  );
}
