import { useT } from '../i18n';
import { usePreferencesStore } from '../stores/preferencesStore';
import { MoonIcon, SunIcon } from './icons';

export function ThemeToggle() {
  const t = useT();
  const theme = usePreferencesStore((state) => state.theme);
  const toggleTheme = usePreferencesStore((state) => state.toggleTheme);
  const label = theme === 'dark' ? t('preferences.switchToLight') : t('preferences.switchToDark');

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="inline-flex size-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
    >
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
