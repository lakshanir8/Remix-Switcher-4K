/**
 * The panel version, injected at build time from package.json by vite.config.ts.
 * Nothing else in the panel hard-codes a version.
 */
declare const __PANEL_VERSION__: string;

export const version = `V${__PANEL_VERSION__}`;
