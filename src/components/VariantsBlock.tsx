import { useEffect, useRef, useState } from 'react';
import { TECHNIQUE_MAP } from '../data/techniques';
import type { AiVariant } from '../types';
import { copyText } from '../lib/utils';
import { IconBookmark, IconCopy, IconLayers } from './Icons';

interface VariantsBlockProps {
  variants: AiVariant[];
  isSaved: (text: string) => boolean;
  onSave: (variant: AiVariant) => void;
  title?: string;
}

export function VariantsBlock({ variants, isSaved, onSave, title = 'Варианты от ИИ' }: VariantsBlockProps) {
  const [copied, setCopied] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (variants.length === 0) return null;

  const handleCopy = async (index: number, text: string) => {
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(index);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(null), 1600);
  };

  return (
    <section className="variants-block" aria-label={title}>
      <div className="section-head">
        <h3 className="section-title">{title}</h3>
        <p className="section-sub">Не чтобы копировать, а чтобы подсмотреть приём. Сохрани то, что зацепило.</p>
      </div>

      <div className="variants-list">
        {variants.map((variant, index) => {
          const saved = isSaved(variant.text);
          const techniqueName = variant.technique
            ? TECHNIQUE_MAP[variant.technique]?.name
            : variant.techniqueLabel || null;
          return (
            <article className="variant-card" key={`${index}-${variant.text.slice(0, 24)}`}>
              <div className="variant-top">
                <span className="variant-badge">Вариант {index + 1}</span>
                {techniqueName && (
                  <span className="chip chip-yellow">
                    <IconLayers size={13} /> {techniqueName}
                  </span>
                )}
              </div>
              <p className="variant-text">{variant.text}</p>
              {variant.why && <p className="variant-why">{variant.why}</p>}
              <div className="variant-actions">
                <button type="button" className="chip-btn" onClick={() => void handleCopy(index, variant.text)}>
                  <IconCopy size={15} />
                  {copied === index ? 'Скопировано' : 'Копировать'}
                </button>
                <button
                  type="button"
                  className={`chip-btn ${saved ? 'is-saved' : ''}`}
                  onClick={() => onSave(variant)}
                  disabled={saved}
                >
                  <IconBookmark size={15} />
                  {saved ? 'В копилке' : 'Сохранить'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
