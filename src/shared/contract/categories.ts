export interface Category {
  id: string;
  key: string;
  name: string;
  section: string;
  icon: string;
  color: string;
}

type Row = [n: number, key: string, name: string, icon: string, words: string];
const SECTIONS: { section: string; color: string; rows: Row[] }[] = [
  { section: 'Food', color: '#C2410C', rows: [
    [1, 'groceries', 'Groceries', 'shopping-basket', 'grocery groceries supermarket kirana vegetables sabzi fruit fruits milk bread atta rice bigbasket blinkit zepto instamart dmart tesco lidl aldi'],
    [2, 'restaurant', 'Eating out', 'utensils', 'dinner lunch breakfast brunch restaurant pizza burger biryani thali dosa sushi cafe swiggy zomato takeaway takeout meal food curry noodles buffet dhaba'],
    [3, 'coffee', 'Coffee and snacks', 'coffee', 'coffee chai tea snack snacks starbucks bakery dessert icecream samosa juice cake'],
    [4, 'drinks', 'Drinks', 'wine', 'drinks beer wine bar pub whisky cocktail cocktails alcohol liquor'],
  ] },
  { section: 'Home', color: '#4F46E5', rows: [
    [10, 'rent', 'Rent', 'house', 'rent lease landlord deposit mortgage'],
    [11, 'electricity', 'Electricity', 'zap', 'electricity power current msedcl bescom'],
    [12, 'gas', 'Gas', 'flame', 'lpg cylinder gas heating'],
    [13, 'water', 'Water', 'droplets', 'water tanker'],
    [14, 'internet', 'Internet and phone', 'wifi', 'internet wifi broadband phone mobile recharge airtel jio vodafone sim data'],
    [15, 'household', 'Household supplies', 'spray-can', 'cleaning detergent soap toiletries supplies tissue household'],
    [16, 'furniture', 'Furniture and appliances', 'sofa', 'furniture sofa mattress bed table chair ikea fridge microwave appliance fan'],
    [17, 'help', 'Help and repairs', 'wrench', 'maid cook plumber electrician repair repairs maintenance cleaner society'],
  ] },
  { section: 'Getting around', color: '#0369A1', rows: [
    [20, 'taxi', 'Taxi', 'car-taxi-front', 'taxi cab uber ola lyft rapido auto rickshaw'],
    [21, 'fuel', 'Fuel', 'fuel', 'petrol diesel fuel charging'],
    [22, 'transit', 'Bus, train and metro', 'train-front', 'bus train metro tram irctc railway subway ferry'],
    [23, 'parking', 'Parking and tolls', 'square-parking', 'parking toll tolls fastag'],
    [24, 'car', 'Car and bike', 'car', 'car bike scooter service tyre rental'],
  ] },
  { section: 'Travel', color: '#0F766E', rows: [
    [30, 'flights', 'Flights', 'plane', 'flight flights airfare airline indigo plane baggage'],
    [31, 'hotel', 'Places to stay', 'bed-double', 'hotel hostel airbnb stay resort homestay oyo villa lodge'],
    [32, 'activities', 'Trips and activities', 'map', 'tour tickets museum trek safari sightseeing visa entry guide'],
  ] },
  { section: 'Fun', color: '#A21CAF', rows: [
    [40, 'movies', 'Films and shows', 'clapperboard', 'movie movies film cinema pvr inox theatre concert show'],
    [41, 'subscriptions', 'Subscriptions', 'tv', 'netflix spotify prime hotstar youtube subscription disney'],
    [42, 'sports', 'Sports and fitness', 'dumbbell', 'gym sports cricket football badminton turf yoga swimming fitness'],
    [43, 'games', 'Games and hobbies', 'gamepad-2', 'game games boardgame bowling hobby'],
  ] },
  { section: 'Life', color: '#B45309', rows: [
    [50, 'shopping', 'Shopping', 'shopping-bag', 'shopping clothes shoes amazon flipkart myntra shirt dress'],
    [51, 'health', 'Health', 'heart-pulse', 'doctor medicine medicines pharmacy hospital dentist chemist clinic'],
    [52, 'gifts', 'Gifts', 'gift', 'gift gifts present birthday wedding flowers donation'],
    [53, 'kids', 'Children', 'baby', 'baby diapers school toys nursery kids tuition'],
    [54, 'pets', 'Pets', 'paw-print', 'pet dog cat vet'],
    [55, 'education', 'Learning', 'graduation-cap', 'course book books class exam fees college'],
    [56, 'insurance', 'Insurance and tax', 'shield-check', 'insurance tax premium'],
    [57, 'other', 'Something else', 'receipt', ''],
  ] },
];

const idFor = (n: number) => `00000000-0000-7000-8000-${n.toString().padStart(12, '0')}`;

export const CATEGORIES: readonly Category[] = SECTIONS.flatMap(({ section, color, rows }) =>
  rows.map(([n, key, name, icon]) => ({ id: idFor(n), key, name, section, icon, color })),
);
export const OTHER_CATEGORY = CATEGORIES.find((c) => c.key === 'other')!;
const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
const CUSTOM = new Map<string, Category>();
/** Groups can have categories of their own. The app adds them here as they load, so every screen can name them. */
export function addCustomCategories(list: readonly Omit<Category, 'section'>[]): void {
  for (const c of list) CUSTOM.set(c.id, { ...c, section: 'This group' });
}
export const categoryById = (id: string | null | undefined): Category => BY_ID.get(id ?? '') ?? CUSTOM.get(id ?? '') ?? OTHER_CATEGORY;
export const isBuiltInCategory = (id: string): boolean => BY_ID.has(id);

const WORDS = new Map<string, string>();
for (const s of SECTIONS) for (const [n, , , , words] of s.rows) for (const w of words.split(' ')) if (w) WORDS.set(w, idFor(n));

/** The phrase we remember a correction under: lower case words, no numbers or punctuation. */
export function categoryPhrase(description: string): string {
  return description.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** The user's own corrections win, then the longest matching keyword. */
export function guessCategory(description: string, memory: Readonly<Record<string, string>> = {}): string | null {
  const phrase = categoryPhrase(description);
  if (!phrase) return null;
  if (memory[phrase]) return memory[phrase];
  const words = phrase.split(' ');
  for (const [key, id] of Object.entries(memory)) if (key.length > 2 && ` ${phrase} `.includes(` ${key} `)) return id;
  let best: string | null = null;
  let length = 0;
  for (const w of words) {
    const id = WORDS.get(w) ?? WORDS.get(w.replace(/s$/, ''));
    if (id && w.length > length) {
      best = id;
      length = w.length;
    }
  }
  return best;
}
