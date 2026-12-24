/**
 * account-widget-strings.ts — the AccountWidget's en/es/ar string table,
 * extracted from AccountWidget.astro (M4/D9) so locale parity is unit-testable
 * (mirrors the CatalogStrings convention: one typed table, three key-aligned
 * locales). Imported by the widget's client script; nothing here is secret.
 *
 * Note on `placeholder`: a Bluesky handle is ASCII-only by protocol, so the
 * example handle can't be written in Arabic script — the ar value uses the
 * transliteration "anta" (أنت, "you"), paralleling es "tu".
 */
export type AccountStrings = Record<string, string>;

export const ACCOUNT_STRINGS: Record<'en' | 'es' | 'ar', AccountStrings> = {
  en: {
    signIn: 'Sign in', signOut: 'Sign out', heading: 'Sign in',
    bsky: 'Continue with Bluesky', go: 'Continue',
    placeholder: 'you.bsky.social', hint: 'You’ll authorize on your own server, then come back here.',
    signedIn: 'Signed in', connected: 'Signed in with Bluesky.', error: 'Sign-in didn’t finish — please try again.',
  },
  es: {
    signIn: 'Entrar', signOut: 'Salir', heading: 'Entrar',
    bsky: 'Continuar con Bluesky', go: 'Continuar',
    placeholder: 'tu.bsky.social', hint: 'Autorizarás en tu propio servidor y volverás aquí.',
    signedIn: 'Sesión iniciada', connected: 'Sesión iniciada con Bluesky.', error: 'No se completó el inicio de sesión — inténtalo de nuevo.',
  },
  ar: {
    signIn: 'تسجيل الدخول', signOut: 'تسجيل الخروج', heading: 'تسجيل الدخول',
    bsky: 'المتابعة عبر بلوسكاي', go: 'متابعة',
    placeholder: 'anta.bsky.social', hint: 'ستوافق على الدخول عبر خادمك ثم تعود إلى هنا.',
    signedIn: 'تم تسجيل الدخول', connected: 'تم تسجيل الدخول عبر بلوسكاي.', error: 'لم يكتمل تسجيل الدخول — حاول مرة أخرى.',
  },
};
