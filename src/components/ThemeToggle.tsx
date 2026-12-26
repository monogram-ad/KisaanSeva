import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../lib/useTheme.ts';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] hover:border-[var(--kb-primary)] inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
    >
      {isDark ? <Sun className="w-4 h-4 text-[var(--kb-accent)]" /> : <Moon className="w-4 h-4 text-[var(--kb-primary)]" />}
      <span>{isDark ? 'Light' : 'Dark'}</span>
    </button>
  );
}
