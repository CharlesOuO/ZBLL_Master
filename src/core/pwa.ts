import { useEffect, useState } from 'react';

/** Chrome and Edge fire this when the app can be installed. Other browsers never do. */
interface InstallEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let install: InstallEvent | null = null;
let offline = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPadOS calls itself a Mac, but Macs have no touch screen. */
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Call once at startup. */
export function startPwa() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    install = e as InstallEvent;
    notify();
  });
  addEventListener('appinstalled', () => {
    install = null;
    notify();
  });
  // Asks the browser not to clear solves when space runs low. An installed app gets this without a question.
  if (standalone()) void navigator.storage?.persist?.();

  const workers = navigator.serviceWorker;
  if (!workers) return;
  if (import.meta.env.PROD) {
    workers.register('./sw.js').catch(() => {});
    void workers.ready.then(() => {
      offline = true;
      notify();
    });
  } else {
    // The development server uses the same address. A stored build must not get in its way.
    void workers.getRegistrations().then((all) => all.forEach((r) => void r.unregister()));
  }
}

export function usePwa() {
  const [, update] = useState(0);
  useEffect(() => {
    const changed = () => update((n) => n + 1);
    listeners.add(changed);
    return () => void listeners.delete(changed);
  }, []);
  return {
    offline,
    installed: standalone(),
    apple: isApple(),
    install: install && (async () => {
      const event = install!;
      // The browser lets each event ask only once.
      install = null;
      await event.prompt();
      notify();
    }),
  };
}
