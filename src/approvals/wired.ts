import { ACTIONS } from './actions';

/** Where each approval task can be tried in the prototype (task id → path). Derived from ACTIONS. */
export const WIRED_TASKS: Record<string, string> = Object.fromEntries(
  ACTIONS.filter((a) => a.seedTask).map((a) => [a.seedTask!, a.where]),
);
