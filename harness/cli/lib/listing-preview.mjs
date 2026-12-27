import { readFileSync } from 'node:fs';
import { listing, localeConfig, applyTitleFallback } from '../../../gamehub/policy.mjs';
import { regularFile } from './reuse-files.mjs';

// A translated title can intentionally differ. Preview the actual public names
// only when every locale overrides the derivative's chosen name. No gate.
export function listingPreview(root, manifest) {
  if (manifest === undefined) {
    try { manifest = JSON.parse(readFileSync(regularFile(root, 'ga.json'), 'utf8')); }
    catch { return; } // Drafts may not have a complete manifest yet.
  }
  if (!manifest?.derivedFrom || typeof manifest.title !== 'string' || !manifest.title.trim()) return;
  let languages;
  try { languages = localeConfig(manifest); }
  catch { return; } // Invalid locale declarations belong to package validation.
  const table = {};
  const files = new Map(languages.files);
  for (const [locale, file] of files) {
    try { table[locale] = JSON.parse(readFileSync(regularFile(root, file), 'utf8')); }
    catch { /* GameHub falls back to the manifest for missing or unreadable strings. */ }
  }
  const zhFallback = applyTitleFallback(manifest, table);
  const { titles } = listing(manifest, table, null, languages);
  if (Object.values(titles).some(title => title.trim() === manifest.title.trim())) return;
  return { title: manifest.title, locales: Object.entries(titles).map(([locale, title]) => ({
    locale, title, file: locale === 'zh-CN' && zhFallback ? 'ga.json titleZh' : files.get(locale),
  })) };
}

export function listingMessage(preview, chinese) {
  const names = preview.locales.map(({ locale, title, file }) => `${locale} ${JSON.stringify(title)} (${file})`);
  return (chinese
    ? 'GameHub 各语言标题均覆盖了 ga.json 的名称。请核对标题与简介，保留有意使用的译名。'
    : 'GameHub overrides the manifest title in every locale. Check titles and descriptions. Keep intentional translations.') +
    '\n  ' + names.join('\n  ');
}
