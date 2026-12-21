import { useBuilder, useUi } from './context';

export function Toasts() {
  const { ui } = useBuilder();
  const toasts = useUi((s) => s.toasts);
  // The live region is always there, so a screen reader is listening before the first message arrives (EMB-29).
  return (
    <div className="kw-toasts" role="status" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} className={`kw-toast${x.tone ? ` is-${x.tone}` : ''}`}>
          <span>{x.message}</span>
          {x.action ? (
            <button
              type="button"
              className="kw-btn kw-btn-sm"
              onClick={() => {
                x.action!.run();
                ui.set((s) => ({ toasts: s.toasts.filter((y) => y.id !== x.id) }));
              }}
            >
              {x.action.label}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
