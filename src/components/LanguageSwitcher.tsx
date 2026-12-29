import { LocaleSwitcher } from '@weglot/translate-react/react';
import { apiLocales, sourceLocale } from '@weglot/translate-react/virtual/config';

export function LanguageSwitcher() {
  const localeCodes = Object.keys(apiLocales);
  if (localeCodes.length === 0) return null;

  const locales = [sourceLocale, ...localeCodes].map((code) => ({
    code,
    label: new Intl.DisplayNames([code], { type: 'language' }).of(code) || code,
  }));

  return <LocaleSwitcher locales={locales} />;
}
