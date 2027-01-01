import { usePwa } from '../core/pwa';

/** Installing and offline state, inside the settings panel. */
export function AppSection() {
  const { offline, installed, apple, install } = usePwa();
  return (
    <section className="grid gap-2">
      <h3 className="font-medium">App</h3>
      {installed ? (
        <p className="text-sm text-mut">Installed on this device.</p>
      ) : install ? (
        <button type="button" className="btn justify-self-start" onClick={() => void install()}>
          Install app
        </button>
      ) : (
        <p className="text-sm text-mut">
          {apple ? 'To install, tap Share in Safari, then Add to Home Screen.' : 'To install, look for Install app or Add to Home screen in your browser’s menu.'}
        </p>
      )}
      <p className="text-sm text-mut">{offline ? 'Ready to use without internet.' : 'Not stored for offline use yet.'}</p>
    </section>
  );
}
