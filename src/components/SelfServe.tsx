import type { ReactNode } from 'react';
import { FEATURES } from '../lib/features';

export function SelfServe({ children }: { children: ReactNode }) {
  return FEATURES.selfServe ? <>{children}</> : null;
}
