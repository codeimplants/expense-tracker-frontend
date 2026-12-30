import { Component, type ReactNode } from 'react';
import { reportCrash } from './core';

/** A problem in a service must not take the app down with it. */
export class CrashGuardQuiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error) { reportCrash(error, 'service'); }
  override render() { return this.state.failed ? null : this.props.children; }
}
