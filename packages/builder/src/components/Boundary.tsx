import { Component, type ErrorInfo, type ReactNode } from 'react';

interface BoundaryProps {
  /** Changing it clears a failure — a different field selected, an undo. */
  resetKey: unknown;
  fallback: (error: Error) => ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
  children?: ReactNode;
}

interface BoundaryState {
  error: Error | null;
  resetKey: unknown;
}

/**
 * Keeps a failure in one part of the designer from taking the rest down.
 *
 * One field with props of the wrong shape — `matrix.rows: "x"` from an
 * import or an old draft — threw while the inspector drew it and unmounted
 * the whole designer.
 */
export class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  render() {
    return this.state.error ? this.props.fallback(this.state.error) : this.props.children;
  }
}
