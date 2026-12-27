import { useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'khet_bahi_theme';
const ENHANCED_UNLOCKED_KEY = 'khet_bahi_enhanced_unlocked';
const ENHANCED_ENABLED_KEY = 'khet_bahi_enhanced_enabled';

function getInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialEnhancedUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(ENHANCED_UNLOCKED_KEY) === 'true';
}

function getInitialEnhancedEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = window.localStorage.getItem(ENHANCED_ENABLED_KEY);
  if (saved === 'true') return true;
  if (saved === 'false') return false;
  return getInitialEnhancedUnlocked();
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [enhancedUnlocked, setEnhancedUnlockedState] = useState<boolean>(getInitialEnhancedUnlocked);
  const [enhancedEnabled, setEnhancedEnabledState] = useState<boolean>(getInitialEnhancedEnabled);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    const active = enhancedUnlocked && enhancedEnabled;
    if (active) {
      root.setAttribute('data-enhanced-theme', 'true');
    } else {
      root.removeAttribute('data-enhanced-theme');
    }
  }, [enhancedUnlocked, enhancedEnabled]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onSystemChange = (e: MediaQueryListEvent) => {
      if (!window.localStorage.getItem(THEME_KEY)) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener('change', onSystemChange);
    return () => mq.removeEventListener('change', onSystemChange);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem(THEME_KEY, next);
      return next;
    });
  };

  // Once unlocked at 15 check-ins, keep it permanently unlocked in localStorage
  const markEnhancedUnlocked = (autoEnable = false) => {
    window.localStorage.setItem(ENHANCED_UNLOCKED_KEY, 'true');
    setEnhancedUnlockedState(true);
    if (autoEnable) {
      window.localStorage.setItem(ENHANCED_ENABLED_KEY, 'true');
      setEnhancedEnabledState(true);
    }
  };

  const setEnhancedEnabled = (enabled: boolean) => {
    const next = Boolean(enhancedUnlocked && enabled);
    window.localStorage.setItem(ENHANCED_ENABLED_KEY, next ? 'true' : 'false');
    setEnhancedEnabledState(next);
  };

  return {
    theme,
    toggleTheme,
    enhancedUnlocked,
    enhancedEnabled: enhancedUnlocked && enhancedEnabled,
    markEnhancedUnlocked,
    setEnhancedEnabled,
  };
}
