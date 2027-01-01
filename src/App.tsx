import React, { useEffect, useState } from 'react';
import { Moon, Palette, Sun, Download } from 'lucide-react';
import { ThemeStyle } from './types/config';
import { OmnichordModal } from './components/OmnichordModal';

const THEME_STORAGE_KEY = 'omnichord_standalone_theme_v1';
const DARK_STORAGE_KEY = 'omnichord_standalone_dark_v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export default function App() {
  const [themeStyle, setThemeStyle] = useState<ThemeStyle>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'rally' ? 'rally' : 'riso';
    } catch {
      return 'riso';
    }
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DARK_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    document.body.dataset.theme = themeStyle;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeStyle);
    } catch {
      // ignore
    }
  }, [themeStyle]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(DARK_STORAGE_KEY, isDark ? '1' : '0');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsStandalone(true);
      setInstallPrompt(null);
    }
  };

  return (
    <div className="relative w-full h-[100dvh] flex flex-col overflow-hidden bg-[#FAF7F0] dark:bg-[#12141E] text-[#181818] dark:text-[#FAF7F0]">
      {/* Compact standalone utility bar for theme / dark / PWA install */}
      <header
        className={`shrink-0 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-extrabold border-b ${
          themeStyle === 'riso'
            ? 'border-[#181818] bg-[#FFB511] text-[#181818]'
            : 'border-black/10 dark:border-white/10 bg-[#EFECE5] dark:bg-[#1A1F2E]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate tracking-tight uppercase">
            Omnichord Studio · Standalone
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isStandalone && installPrompt && (
            <button
              type="button"
              onClick={handleInstall}
              className={`min-h-[30px] px-2.5 py-0.5 flex items-center gap-1 cursor-pointer ${
                themeStyle === 'riso'
                  ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                  : 'rounded-lg bg-[#0078BF] text-white'
              }`}
            >
              <Download className="h-3 w-3" />
              <span>Installa App</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setThemeStyle((t) => (t === 'riso' ? 'rally' : 'riso'))}
            aria-label="Cambia tema grafico RISO o RALLY"
            className={`min-h-[30px] px-2.5 py-0.5 flex items-center gap-1 cursor-pointer ${
              themeStyle === 'riso'
                ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                : 'rounded-lg border border-black/15 bg-white text-[#1E242E]'
            }`}
          >
            <Palette className="h-3 w-3" />
            <span className="uppercase">{themeStyle}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'Passa a modalità chiara' : 'Passa a modalità scura'}
            className={`min-h-[30px] w-[30px] flex items-center justify-center cursor-pointer ${
              themeStyle === 'riso'
                ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                : 'rounded-lg border border-black/15 bg-white text-[#1E242E]'
            }`}
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      <main className="relative flex-1 min-h-0">
        <OmnichordModal
          themeStyle={themeStyle}
          standalone
          onClose={() => {}}
        />
      </main>
    </div>
  );
}
