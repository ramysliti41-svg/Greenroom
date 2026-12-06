import React from 'react';
import {Home, Library, Search, Settings, Sparkles} from 'lucide-react';
import {NavTab} from '../types/music';
import {PWAInstallButton} from './PWAInstallButton';

interface NavProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  onOpenSpotifyImport: () => void;
}

const ITEMS: Array<{
  id: NavTab;
  label: string;
  Icon: React.FC<{size?: number; strokeWidth?: number}>;
}> = [
  {id: 'home', label: 'Home', Icon: Home},
  {id: 'search', label: 'Search', Icon: Search},
  {id: 'library', label: 'Library', Icon: Library},
  {id: 'settings', label: 'Settings', Icon: Settings},
];

export const BottomNav: React.FC<Pick<NavProps, 'activeTab' | 'onSelect'>> = ({
  activeTab,
  onSelect,
}) => {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden grid grid-cols-4 h-[58px] bg-[#0B0F0D]/95 backdrop-blur-xl border-t border-white/[0.07] pb-safe box-content"
    >
      {ITEMS.map(({id, label, Icon}) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-current={active ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              active
                ? 'text-emerald-400'
                : 'text-[#738078] hover:text-[#B9C5BE]'
            }`}
          >
            <Icon size={21} strokeWidth={active ? 2.4 : 1.9} />
            <span className="text-[11px] font-medium tracking-tight leading-none">
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

export const DesktopSidebar: React.FC<NavProps> = ({
  activeTab,
  onSelect,
  onOpenSpotifyImport,
}) => {
  return (
    <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-white/[0.06] bg-[#0A0D0B] p-5 justify-between">
      <div>
        <div className="flex items-center gap-2.5 px-2 mb-7">
          <svg
            viewBox="0 0 32 32"
            className="w-7 h-7 shrink-0"
            aria-hidden="true"
          >
            <rect width="32" height="32" rx="8" fill="#121A15" />
            <circle
              cx="16"
              cy="16"
              r="9.5"
              fill="none"
              stroke="#34D399"
              strokeWidth="2.5"
            />
            <path
              d="M16 11a5 5 0 1 0 4.6 6.8H16.5v-2.2h6.8v.8A7.3 7.3 0 1 1 16 8.7c2 0 3.8.8 5.1 2l-1.7 1.7A4.9 4.9 0 0 0 16 11z"
              fill="#34D399"
            />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight text-[#F3F7F4] whitespace-nowrap">
            Greenroom
          </span>
        </div>

        <nav aria-label="Desktop navigation" className="space-y-1">
          {ITEMS.map(({id, label, Icon}) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-300'
                    : 'text-[#98A69E] hover:text-[#F3F7F4] hover:bg-white/[0.04]'
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.3 : 1.9} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-6 pt-5 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={onOpenSpotifyImport}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#141B17] border border-emerald-500/25 text-emerald-300 text-sm font-medium flex items-center gap-2.5 hover:bg-[#19221D] transition-colors whitespace-nowrap"
          >
            <Sparkles size={16} />
            <span>Import from Spotify</span>
          </button>
        </div>
      </div>

      <div className="pt-4">
        <PWAInstallButton variant="compact" />
      </div>
    </aside>
  );
};
