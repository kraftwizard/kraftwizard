import React from 'react';

interface RenderBoundaryProps {
  /** Render the children again, in case they now work, when this changes. */
  resetKey: unknown;
  /** Told of each error caught. */
  onError?: (error: unknown) => void;
  /** Shown in place of children that threw. */
  fallback: React.ReactNode;
  children?: React.ReactNode;
}

interface RenderBoundaryState {
  failed: boolean;
  resetKey: unknown;
}

/**
 * Contains a render error to the part of the form that threw it.
 *
 * Schemas come from databases, APIs and other users, and nothing caught a
 * component that choked on one: an `options: "abc"`, a QR value past the
 * code's capacity or a stray object as a label unmounted the whole form —
 * everything the user had typed included — and, with no boundary of the
 * host's above it, the page. The renderer puts one around every field and one
 * around the form.
 */
export class RenderBoundary extends React.Component<RenderBoundaryProps, RenderBoundaryState> {
  state: RenderBoundaryState = { failed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<RenderBoundaryState> {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    props: RenderBoundaryProps,
    state: RenderBoundaryState
  ): Partial<RenderBoundaryState> | null {
    // A changed definition (the designer fixing the property that threw) gets
    // another try.
    return props.resetKey !== state.resetKey ? { failed: false, resetKey: props.resetKey } : null;
  }

  componentDidCatch(error: unknown): void {
    this.props.onError?.(error);
  }

  render(): React.ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
