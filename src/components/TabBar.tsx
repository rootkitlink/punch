import type { ReactElement } from 'react';
import type { TabId } from '../types';
import { IconBookmark, IconBubble, IconChart, IconLayers, IconSliders, IconStar } from './Icons';

interface TabMeta {
  id: TabId;
  label: string;
  icon: (props: { size?: number }) => ReactElement;
}

const TABS: TabMeta[] = [
  { id: 'train', label: 'Тренажёр', icon: IconStar },
  { id: 'replies', label: 'Ответы', icon: IconBubble },
  { id: 'collection', label: 'Копилка', icon: IconBookmark },
  { id: 'techniques', label: 'Приёмы', icon: IconLayers },
  { id: 'progress', label: 'Прогресс', icon: IconChart },
  { id: 'settings', label: 'Настройки', icon: IconSliders },
];

interface TabBarProps {
  active: TabId;
  onChange: (tab: TabId) => void;
  collectionCount: number;
}

export function TabBar({ active, onChange, collectionCount }: TabBarProps) {
  return (
    <nav className="tabbar" aria-label="Разделы приложения">
      <div className="tabbar-inner">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              className={`tab ${isActive ? 'is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onChange(tab.id)}
            >
              <span className="tab-icon">
                <Icon size={21} />
                {tab.id === 'collection' && collectionCount > 0 && (
                  <span className="tab-badge">{collectionCount > 99 ? '99+' : collectionCount}</span>
                )}
              </span>
              <span className="tab-label">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
