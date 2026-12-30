import type { ReactNode } from 'react';
import type { ViewProps } from 'react-native';

export interface MoveProps extends ViewProps {
  /** False plays it backwards, for something on its way out. */
  on?: boolean;
  /** Where it comes from, and goes back to. `100%` is from below the edge of the screen. */
  from: { opacity?: number; y?: number | '100%'; scale?: number };
  ms?: number;
  children?: ReactNode;
}
