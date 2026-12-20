import { createTheme } from '@kyralabs/m3exp-web/theme';

export const OBSERVATORY_THEME = createTheme({
  seed: '#FE4A23',
  variant: 'expressive',
  mode: 'system',
  motionScheme: 'expressive',
  selector: ':root',
  overrides: {
    dark: {
      background: '#080808',
      onBackground: '#FAFAFA',
      surface: '#080808',
      onSurface: '#FAFAFA',
      onSurfaceVariant: '#BEBEBE',
      surfaceDim: '#060606',
      surfaceBright: '#252525',
      surfaceContainerLowest: '#050505',
      surfaceContainerLow: '#0D0D0D',
      surfaceContainer: '#191919',
      surfaceContainerHigh: '#202020',
      surfaceContainerHighest: '#303030',
      outline: '#717171',
      outlineVariant: '#303030',
      primary: '#FE4A23',
      onPrimary: '#080808',
      primaryContainer: '#511C10',
      onPrimaryContainer: '#FFE2DA',
      secondary: '#BCC6E1',
      onSecondary: '#18223E',
      secondaryContainer: '#262626',
      onSecondaryContainer: '#FAFAFA',
      tertiary: '#89B8D6',
      onTertiary: '#0B2332',
      tertiaryContainer: '#1B3A4E',
      onTertiaryContainer: '#CFE8F7',
    },
    light: {
      background: '#FFFFFF',
      onBackground: '#141414',
      surface: '#FFFFFF',
      onSurface: '#141414',
      onSurfaceVariant: '#515151',
      surfaceDim: '#E5E5E5',
      surfaceBright: '#FFFFFF',
      surfaceContainerLowest: '#FFFFFF',
      surfaceContainerLow: '#F7F7F7',
      surfaceContainer: '#F2F2F2',
      surfaceContainerHigh: '#E5E5E5',
      surfaceContainerHighest: '#DADADA',
      outline: '#838CA6',
      outlineVariant: '#E5E5E5',
      primary: '#AD2A0D',
      onPrimary: '#FFFFFF',
      primaryContainer: '#FFE2DA',
      onPrimaryContainer: '#141414',
      secondary: '#515151',
      onSecondary: '#FFFFFF',
      secondaryContainer: '#FFE2DA',
      onSecondaryContainer: '#141414',
      tertiary: '#2B5B78',
      onTertiary: '#FFFFFF',
      tertiaryContainer: '#D2E7F5',
      onTertiaryContainer: '#092435',
    },
  },
});

export function injectObservatoryTheme(): void {
  if (typeof document === 'undefined') return;
  const id = 'm3e-observatory-theme';
  let el = document.getElementById(id) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = OBSERVATORY_THEME.cssText;
}

export function syncRootThemeAttributes(theme: 'dark' | 'light'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
}

/** M3 Expressive two-tier Motion spring tokens for `motion/react` */
export const SPATIAL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
  mass: 1,
};

export const FAST_SPATIAL_SPRING = {
  type: 'spring' as const,
  stiffness: 620,
  damping: 32,
  mass: 0.9,
};

export const EFFECTS_SPRING = {
  type: 'spring' as const,
  stiffness: 1400,
  damping: 65,
  mass: 1,
};
