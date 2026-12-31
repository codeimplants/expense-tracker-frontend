/**
 * The notifications a phone shows by itself, in every language of the app. The phone draws them without opening the app,
 * so the server has to say them in the right language. The app's own word lists hold the same texts, and a test compares them.
 */
export const PUSH_LANGUAGES = ['en', 'mr', 'hi', 'gu'] as const;
export type PushLanguage = (typeof PUSH_LANGUAGES)[number];
export const PUSH_WORDS: readonly (readonly [en: string, mr: string, hi: string, gu: string])[] = [
  ['{what} was added again', '{what} पुन्हा जोडले गेले', '{what} फिर से जोड़ा गया', '{what} ફરી ઉમેરાયું'],
  ['{name} commented on {what}', '{name} यांनी {what} वर कमेंट केली', '{name} ने {what} पर कमेंट किया', '{name}એ {what} પર કમેન્ટ કરી'],
  ['You’re an admin now', 'तुम्ही आता अ‍ॅडमिन आहात', 'अब आप एडमिन हैं', 'તમે હવે ઍડમિન છો'],
  ['{name} made you an admin of {group}.', '{name} यांनी तुम्हाला {group} चे अ‍ॅडमिन बनवले.', '{name} ने आपको {group} का एडमिन बनाया।', '{name}એ તમને {group} ના ઍડમિન બનાવ્યા.'],
  ['{name} joined', '{name} सामील झाले', '{name} शामिल हुए', '{name} જોડાયા'],
  ['You now share one balance, and both of you can add expenses.', 'आता तुमचा एकत्र हिशोब आहे आणि तुम्ही दोघेही खर्च जोडू शकता.', 'अब आप दोनों का एक साझा हिसाब है और दोनों खर्च जोड़ सकते हैं।', 'હવે તમારો બંનેનો એક સહિયારો હિસાબ છે અને બંને ખર્ચ ઉમેરી શકો છો.'],
  ['They are now in {group}.', 'ते आता {group} मध्ये आहेत.', 'वे अब {group} में हैं।', 'તેઓ હવે {group} માં છે.'],
  ['{name} wants to join', '{name} यांना सामील व्हायचे आहे', '{name} शामिल होना चाहते हैं', '{name} જોડાવા માગે છે'],
  ['Let them into {group}, or say no.', 'त्यांना {group} मध्ये प्रवेश द्या किंवा नकार द्या.', 'उन्हें {group} में शामिल करें या मना करें।', 'તેમને {group} માં સામેલ કરો અથવા ના પાડો.'],
  ['You’re in {group}', 'तुम्ही {group} मध्ये आहात', 'आप {group} में हैं', 'તમે {group} માં છો'],
  ['{name} let you in.', '{name} यांनी तुम्हाला प्रवेश दिला.', '{name} ने आपको शामिल किया।', '{name}એ તમને સામેલ કર્યા.'],
  ['Not let into {group}', '{group} मध्ये प्रवेश मिळाला नाही', '{group} में शामिल नहीं किया गया', '{group} માં સામેલ કર્યા નહીં'],
  ['An admin said no to your request to join.', 'अ‍ॅडमिनने तुमची सामील होण्याची विनंती नाकारली.', 'एक एडमिन ने शामिल होने का आपका अनुरोध ठुकरा दिया।', 'ઍડમિને તમારી જોડાવાની વિનંતીને ના પાડી.'],
  ['{name} shared more with you', '{name} यांनी तुमच्यासोबत आणखी शेअर केले', '{name} ने आपके साथ और साझा किया', '{name}એ તમારી સાથે વધુ શેર કર્યું'],
  ['You can now see one more balance you share.', 'आता तुम्हाला आणखी एक सामायिक हिशोब दिसेल.', 'अब आप एक और साझा बैलेंस देख सकते हैं।', 'હવે તમે બીજું એક સહિયારું બેલેન્સ જોઈ શકો છો.'],
  ['You can now see {n} more balances you share.', 'आता तुम्हाला आणखी {n} सामायिक हिशोब दिसतील.', 'अब आप {n} और साझा बैलेंस देख सकते हैं।', 'હવે તમે બીજા {n} સહિયારા બેલેન્સ જોઈ શકો છો.'],
  ['Reminder from {name}', '{name} यांच्याकडून आठवण', '{name} का रिमाइंडर', '{name} તરફથી રિમાઇન્ડર'],
  ['In {group}. You can turn these reminders off in the group’s settings.', '{group} मध्ये. या आठवणी ग्रुपच्या सेटिंग्जमध्ये बंद करता येतात.', '{group} में। ये रिमाइंडर ग्रुप की सेटिंग में बंद कर सकते हैं।', '{group} માં. આ રિમાઇન્ડર ગ્રુપના સેટિંગમાં બંધ કરી શકાય છે.'],
  ['A repeating expense was paused', 'पुन्हा होणारा खर्च थांबवला गेला', 'एक दोहराने वाला खर्च रोक दिया गया', 'એક પુનરાવર્તિત ખર્ચ અટકાવાયો'],
  ['“{what}”: {message}', '“{what}”: {message}', '“{what}”: {message}', '“{what}”: {message}'],
  ['{name} recorded a payment', '{name} यांनी पेमेंट नोंदवले', '{name} ने भुगतान दर्ज किया', '{name} એ ચુકવણી નોંધી'],
  ['{name} changed a payment', '{name} यांनी पेमेंट बदलले', '{name} ने भुगतान बदला', '{name} એ ચુકવણી બદલી'],
  ['{name} deleted a payment', '{name} यांनी पेमेंट हटवले', '{name} ने भुगतान हटाया', '{name} એ ચુકવણી કાઢી નાખી'],
  ['{name} added {what}', '{name} यांनी {what} जोडले', '{name} ने {what} जोड़ा', '{name} એ {what} ઉમેર્યું'],
  ['{name} changed {what}', '{name} यांनी {what} बदलले', '{name} ने {what} बदला', '{name} એ {what} બદલ્યું'],
  ['{name} deleted {what}', '{name} यांनी {what} हटवले', '{name} ने {what} हटाया', '{name} એ {what} કાઢી નાખ્યું'],
  ['You owe {amount} in {group}.', '{group} मध्ये तुम्ही {amount} देणे आहे.', '{group} में आपको {amount} देने हैं।', '{group} માં તમારે {amount} આપવાના છે.'],
  ['You owe {amount}', 'तुम्हाला {amount} द्यायचे आहेत', 'आपको {amount} देने हैं', 'તમારે {amount} આપવાના છે'],
  ['You get back {amount} in {group}.', '{group} मध्ये तुम्हाला {amount} परत मिळतील.', '{group} में आपको {amount} वापस मिलेंगे।', '{group} માં તમને {amount} પાછા મળશે.'],
  ['You get back {amount}.', 'तुम्हाला {amount} परत मिळतील.', 'आपको {amount} वापस मिलेंगे।', 'તમને {amount} પાછા મળશે.'],
  ['You paid {name} {amount}.', 'तुम्ही {name} यांना {amount} दिले.', 'आपने {name} को {amount} दिए।', 'તમે {name} ને {amount} આપ્યા.'],
  ['{name} paid you {amount}.', '{name} यांनी तुम्हाला {amount} दिले.', '{name} ने आपको {amount} दिए।', '{name} એ તમને {amount} આપ્યા.'],
  ['You are not part of it any more.', 'तुम्ही आता यात नाही.', 'अब आप इसमें शामिल नहीं हैं।', 'હવે તમે આમાં નથી.'],
  ['Your balance is up to date.', 'तुमचा हिशोब अद्ययावत आहे.', 'आपका हिसाब अप टू डेट है।', 'તમારો હિસાબ અપ ટુ ડેટ છે.'],
  ['{name}: {amount} is due', '{name}: {amount} देणे आहे', '{name}: {amount} देना है', '{name}: {amount} આપવાના છે'],
  ['Added to your khata for this month.', 'या महिन्यासाठी तुमच्या खातेवहीत जोडले.', 'इस महीने के लिए आपकी खाताबही में जोड़ा गया।', 'આ મહિના માટે તમારી ખાતાવહીમાં ઉમેરાયું.'],
  ['In {group}.', '{group} मध्ये.', '{group} में।', '{group} માં.'],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = PUSH_WORDS.map(([en, ...rest]) => ({
  keys: [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!), words: rest,
  like: new RegExp(`^${en.split(/(\{\w+\})/).map((p) => (p === '{n}' ? '(\\d+)' : /^\{\w+\}$/.test(p) ? '(.+?)' : escape(p))).join('')}$`, 's'),
}));
/** What people typed themselves, such as a comment, stays as it is. */
export function pushWords(text: string, language: PushLanguage): string {
  const at = PUSH_LANGUAGES.indexOf(language) - 1;
  if (at < 0) return text;
  for (const p of patterns) {
    const m = p.like.exec(text);
    if (m) return p.words[at]!.replace(/\{(\w+)\}/g, (_all, key: string) => m[p.keys.indexOf(key) + 1] ?? '');
  }
  return text;
}
