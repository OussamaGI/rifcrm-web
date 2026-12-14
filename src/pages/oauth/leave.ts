/** Sends the browser to an app's redirect URI (a separate module, so tests can mock it). */
export const leaveTo = (url: string) => window.location.assign(url);
