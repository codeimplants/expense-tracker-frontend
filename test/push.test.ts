import { describe, expect, it } from 'vitest';
import { newsTarget } from '../src/components/news';
import { whatsAppLink } from '../src/components/whatsapp-link';
import gu from '../src/i18n/gu';
import hi from '../src/i18n/hi';
import mr from '../src/i18n/mr';
import { fromServer, SERVER } from '../src/i18n/server';
import { loadLanguage } from '../src/i18n';
import { PUSH_WORDS, pushWords } from '../src/shared/contract/push-words';

describe('notifications', () => {
  it('say the same on the phone’s own screen as in the app', () => {
    const news = SERVER.slice(SERVER.indexOf('{what} was added again'));
    expect(PUSH_WORDS.map((w) => w[0]).sort()).toEqual([...news].sort());
    for (const [en, ...rest] of PUSH_WORDS) expect(rest, en).toEqual([mr, hi, gu].map((w) => w[en]));
  });
  it('picks the right one of two sentences that begin alike', async () => {
    const said = ['Rent was added again', 'Asha changed a payment', 'Asha changed Rent', 'You owe ₹5 in Goa.', 'You owe ₹5', 'In Goa. You can turn these reminders off in the group’s settings.', 'In Goa.', 'Asha joined', 'You’re in Goa'];
    await loadLanguage('hi');
    const shown = said.map(fromServer);
    await loadLanguage('en');
    expect(said.map((s) => pushWords(s, 'hi'))).toEqual(shown);
    expect(shown.slice(0, 7)).toEqual(['Rent फिर से जोड़ा गया', 'Asha ने भुगतान बदला', 'Asha ने Rent बदला', 'Goa में आपको ₹5 देने हैं।', 'आपको ₹5 देने हैं', expect.stringContaining('Goa'), 'Goa में।']);
    expect(shown[5]).not.toBe('Goa. You can turn these reminders off in the group’s settings में।');
    expect(pushWords('See you at 8!', 'mr')).toBe('See you at 8!');
  });
  it('open the page they are about', () => {
    expect(newsTarget({ entityType: 'expense', entityId: 'e', groupId: 'g' })).toBe('/expense/e');
    expect(newsTarget({ entityType: 'join_request', groupId: 'g' })).toBe('/group/g/members');
    expect(newsTarget({ entityType: 'group', entityId: 'g', groupId: 'g' })).toBe('/group/g');
    expect(newsTarget({})).toBeNull();
  });
});
describe('WhatsApp', () => {
  it('opens a chat with the person when the number has its country code, and otherwise asks', () => {
    expect(whatsAppLink('+91 98765-43210', 'Hi & ₹5\n?')).toBe('https://wa.me/919876543210?text=Hi%20%26%20%E2%82%B95%0A%3F');
    expect(whatsAppLink('98765 43210', 'Hi')).toBe('https://wa.me/?text=Hi');
    expect(whatsAppLink(null, 'Hi')).toBe('https://wa.me/?text=Hi');
  });
});
