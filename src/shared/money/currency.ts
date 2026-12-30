/** Currency facts. Decimals follow ISO 4217 and are never assumed to be 2. */
export interface Currency {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
}

const ZERO = new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' '));
const THREE = new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '));

const LIST = `INR|Indian rupee|₹;USD|US dollar|$;EUR|Euro|€;GBP|British pound|£;JPY|Japanese yen|¥;AED|UAE dirham|AED;
AUD|Australian dollar|A$;CAD|Canadian dollar|C$;SGD|Singapore dollar|S$;CHF|Swiss franc|CHF;CNY|Chinese yuan|CN¥;
AFN|Afghan afghani|AFN;ALL|Albanian lek|ALL;AMD|Armenian dram|֏;ANG|Antillean guilder|ANG;AOA|Angolan kwanza|Kz;ARS|Argentine peso|AR$;
AWG|Aruban florin|AWG;AZN|Azerbaijani manat|₼;BAM|Bosnian mark|KM;BBD|Barbadian dollar|BBD;BDT|Bangladeshi taka|৳;
BHD|Bahraini dinar|BHD;BIF|Burundian franc|BIF;BMD|Bermudian dollar|BMD;BND|Brunei dollar|BND;BOB|Bolivian boliviano|Bs;BRL|Brazilian real|R$;
BSD|Bahamian dollar|BSD;BTN|Bhutanese ngultrum|Nu.;BWP|Botswana pula|P;BYN|Belarusian ruble|Br;BZD|Belize dollar|BZD;
CDF|Congolese franc|CDF;CLP|Chilean peso|CLP;COP|Colombian peso|COP;CRC|Costa Rican colon|₡;CUP|Cuban peso|CUP;CVE|Cape Verdean escudo|CVE;
CZK|Czech koruna|Kč;DJF|Djiboutian franc|DJF;DKK|Danish krone|DKK;DOP|Dominican peso|DOP;DZD|Algerian dinar|DZD;EGP|Egyptian pound|E£;
ERN|Eritrean nakfa|ERN;ETB|Ethiopian birr|ETB;FJD|Fijian dollar|FJD;GEL|Georgian lari|₾;GHS|Ghanaian cedi|GH₵;GMD|Gambian dalasi|GMD;
GNF|Guinean franc|GNF;GTQ|Guatemalan quetzal|Q;GYD|Guyanese dollar|GYD;HKD|Hong Kong dollar|HK$;HNL|Honduran lempira|HNL;HTG|Haitian gourde|HTG;
HUF|Hungarian forint|Ft;IDR|Indonesian rupiah|Rp;ILS|Israeli shekel|₪;IQD|Iraqi dinar|IQD;IRR|Iranian rial|IRR;ISK|Icelandic krona|ISK;
JMD|Jamaican dollar|J$;JOD|Jordanian dinar|JOD;KES|Kenyan shilling|KSh;KGS|Kyrgyzstani som|KGS;KHR|Cambodian riel|៛;KMF|Comorian franc|KMF;
KRW|South Korean won|₩;KWD|Kuwaiti dinar|KWD;KYD|Cayman Islands dollar|KYD;KZT|Kazakhstani tenge|₸;LAK|Lao kip|₭;LBP|Lebanese pound|LBP;
LKR|Sri Lankan rupee|LKR;LRD|Liberian dollar|LRD;LSL|Lesotho loti|LSL;LYD|Libyan dinar|LYD;MAD|Moroccan dirham|MAD;MDL|Moldovan leu|MDL;
MGA|Malagasy ariary|Ar;MKD|Macedonian denar|MKD;MMK|Myanmar kyat|MMK;MNT|Mongolian tugrik|₮;MOP|Macanese pataca|MOP;MRU|Mauritanian ouguiya|MRU;
MUR|Mauritian rupee|MUR;MVR|Maldivian rufiyaa|MVR;MWK|Malawian kwacha|MWK;MXN|Mexican peso|MX$;MYR|Malaysian ringgit|RM;MZN|Mozambican metical|MZN;
NAD|Namibian dollar|NAD;NGN|Nigerian naira|₦;NIO|Nicaraguan cordoba|NIO;NOK|Norwegian krone|NOK;NPR|Nepalese rupee|NPR;NZD|New Zealand dollar|NZ$;
OMR|Omani rial|OMR;PAB|Panamanian balboa|PAB;PEN|Peruvian sol|S/;PGK|Papua New Guinean kina|PGK;PHP|Philippine peso|₱;PKR|Pakistani rupee|PKR;
PLN|Polish zloty|zł;PYG|Paraguayan guarani|₲;QAR|Qatari riyal|QAR;RON|Romanian leu|RON;RSD|Serbian dinar|RSD;RUB|Russian ruble|₽;
RWF|Rwandan franc|RWF;SAR|Saudi riyal|SAR;SBD|Solomon Islands dollar|SBD;SCR|Seychellois rupee|SCR;SDG|Sudanese pound|SDG;SEK|Swedish krona|SEK;
SOS|Somali shilling|SOS;SRD|Surinamese dollar|SRD;SZL|Swazi lilangeni|SZL;THB|Thai baht|฿;TJS|Tajikistani somoni|TJS;TMT|Turkmenistani manat|TMT;
TND|Tunisian dinar|TND;TOP|Tongan paanga|TOP;TRY|Turkish lira|₺;TTD|Trinidad and Tobago dollar|TT$;TWD|New Taiwan dollar|NT$;TZS|Tanzanian shilling|TSh;
UAH|Ukrainian hryvnia|₴;UGX|Ugandan shilling|USh;UYU|Uruguayan peso|$U;UZS|Uzbekistani som|UZS;VES|Venezuelan bolivar|VES;VND|Vietnamese dong|₫;
VUV|Vanuatu vatu|VUV;WST|Samoan tala|WST;XAF|Central African franc|FCFA;XCD|East Caribbean dollar|EC$;XOF|West African franc|CFA;XPF|CFP franc|XPF;
YER|Yemeni rial|YER;ZAR|South African rand|R;ZMW|Zambian kwacha|ZMW`;

export const CURRENCIES: readonly Currency[] = LIST.split(';').map((row) => {
  const [code = '', name = '', symbol = ''] = row.trim().split('|');
  return { code, name, symbol, decimals: ZERO.has(code) ? 0 : THREE.has(code) ? 3 : 2 };
});

const BY_CODE = new Map(CURRENCIES.map((c) => [c.code, c]));

export function isCurrency(code: string): boolean {
  return BY_CODE.has(code);
}

export function getCurrency(code: string): Currency {
  const c = BY_CODE.get(code);
  if (!c) throw new MoneyError('unknown_currency', `Unknown currency: ${code}`);
  return c;
}

export function decimalsOf(code: string): number {
  return getCurrency(code).decimals;
}

export type MoneyErrorCode =
  | 'unknown_currency'
  | 'bad_amount'
  | 'bad_rate'
  | 'missing_rate'
  | 'bad_weights'
  | 'no_people'
  | 'exact_mismatch'
  | 'percent_mismatch'
  | 'adjustment_too_big'
  | 'negative_share'
  | 'items_mismatch'
  | 'item_without_people'
  | 'parts_too_big'
  | 'payers_mismatch'
  | 'shares_mismatch'
  | 'unbalanced';

export class MoneyError extends Error {
  constructor(
    readonly code: MoneyErrorCode,
    message: string,
    /** Amount left over (positive) or over by (negative), where it applies. */
    readonly difference?: bigint,
  ) {
    super(message);
    this.name = 'MoneyError';
  }
}
