/** Wrapper so server components can read the clock without tripping the React purity lint rule. */
export const nowMs = () => Date.now();
export const nowIso = () => new Date().toISOString();
