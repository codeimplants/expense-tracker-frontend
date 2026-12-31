import { describe, expect, it } from 'vitest';
// @ts-expect-error A plain script without types.
import { allTexts, problems } from '../scripts/words.mjs';
import { loadLanguage, t } from '../src/i18n';
import { fromServer } from '../src/i18n/server';

const texts = allTexts() as string[];
describe('the words of the app', () => {
  it.each(['mr', 'hi', 'gu'])('are all there in %s', (language) => expect(problems(language, texts)).toEqual([]));
  it('join “you” with the word after it', async () => {
    const said: string[] = [];
    for (const l of ['mr', 'hi', 'gu'] as const) { await loadLanguage(l); said.push(t('{from} paid {to} {amount}', { from: t('You'), to: 'Asha', amount: '₹5' }), t('{from} paid {to} {amount}', { from: 'Asha', to: t('you'), amount: '₹5' })); }
    await loadLanguage('en');
    expect(said).toEqual(['तुम्ही Asha यांना ₹5 दिले', 'Asha यांनी तुम्हाला ₹5 दिले', 'आपने Asha को ₹5 दिए', 'Asha ने आपको ₹5 दिए', 'તમે Ashaને ₹5 આપ્યા', 'Ashaએ તમને ₹5 આપ્યા']);
  });
  it('find a message from the server with its parts', async () => {
    await loadLanguage('hi');
    const said = [fromServer('Asha is already in this group.'), fromServer('“Rent”: Payments cannot repeat.'), fromServer('Something new')];
    await loadLanguage('en');
    expect(said).toEqual(['Asha पहले से इस ग्रुप में हैं।', '“Rent”: भुगतान दोहराए नहीं जा सकते।', 'Something new']);
  });
});
