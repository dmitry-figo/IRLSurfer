/**
 * Applies the localization catalogue to the DOM.
 *
 * Markup contract:
 *   data-i18n="key"        -> element textContent
 *   data-i18n-html="key"   -> element innerHTML (rich text with <strong>/<kbd>)
 *   data-i18n-title="key"  -> element title attribute
 *   data-i18n-aria="key"   -> element aria-label attribute
 */

import { Lang, langCode, translate } from './i18n';

export function applyTranslations(lang: Lang, root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = translate(key, lang);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach((el) => {
    const key = el.dataset.i18nHtml;
    if (key) el.innerHTML = translate(key, lang);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key) el.title = translate(key, lang);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria;
    if (key) el.setAttribute('aria-label', translate(key, lang));
  });

  const langLabel = root.querySelector<HTMLElement>('#langLabel');
  if (langLabel) langLabel.textContent = langCode(lang);

  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}
