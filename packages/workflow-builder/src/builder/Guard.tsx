/**
 * Error boundaries: a step on the canvas, the inspector, a panel or a
 * dialog that throws shows a small fallback with Retry, and is reported to
 * `onError`, instead of unmounting the editor and the host's page.
 */
import { Component, type ContextType, type ReactNode } from 'react';
import { BuilderContext } from './context';

/** A lazy chunk that failed to load twice. `retry` makes the next render import it again. */
export class ChunkError extends Error {
  constructor(
    readonly error: unknown,
    readonly retry: () => void
  ) {
    super('A part of the editor failed to load');
  }
}

/** What a boundary guards: `id` is the step, panel or dialog. A chunk that fails reports `chunk`. */
type Props = { area: 'node' | 'inspector' | 'panel'; id?: string; children?: ReactNode };

export class Guard extends Component<Props, { failed: boolean; error?: unknown }> {
  static contextType = BuilderContext;
  declare context: ContextType<typeof BuilderContext>;
  state = { failed: false, error: undefined as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }

  componentDidCatch(error: unknown) {
    const chunk = error instanceof ChunkError;
    this.context?.actions.report(chunk ? 'chunk' : this.props.area, chunk ? error.error : error, this.props.id);
  }

  retry = () => {
    if (this.state.error instanceof ChunkError) this.state.error.retry();
    this.setState({ failed: false, error: undefined });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    const t = this.context?.t;
    return (
      <div className="kwwb-crash nodrag" role="alert">
        <span>{t?.('err.part')}</span>
        <button type="button" className="kw-btn kw-btn-sm" onClick={this.retry}>
          {t?.('err.retry')}
        </button>
      </div>
    );
  }
}
