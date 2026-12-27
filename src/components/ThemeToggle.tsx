import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../lib/useTheme.ts';
import type { LanguageCode } from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  language?: LanguageCode;
}

export function ThemeToggle({ theme, onToggle, language = 'en' }: ThemeToggleProps) {
  const isDark = theme === 'dark';
  const label = isDark ? t(language, 'themeLight') : t(language, 'themeDark');
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] hover:border-[var(--kb-primary)] inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
    >
      {isDark ? <Sun className="w-4 h-4 text-[var(--kb-accent)]" /> : <Moon className="w-4 h-4 text-[var(--kb-primary)]" />}
      <span>{label}</span>
    </button>
  );
}
