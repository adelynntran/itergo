export const categories = {
  food: 'Food',
  nature: 'Nature',
  culture: 'Culture',
  nightlife: 'Nightlife',
  shopping: 'Shopping',
  stay: 'Stays',
  activity: 'Activities',
  transport: 'Transport',
  other: 'Other',
};

export type Category = keyof typeof categories;

export const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

const clues: [Category, string][] = [
  ['nightlife', 'bar pub club karaoke cocktail cocktails beer bia'],
  ['transport', 'train bus flight ferry airport station'],
  ['stay', 'hotel hostel homestay airbnb cabin'],
  ['shopping', 'shop shops store market mall cho bookshop bookstore thrift'],
  ['culture', 'museum gallery temple castle palace theatre theater cathedral chua'],
  ['activity', 'film movie concert class climbing kayak swim game festival'],
  ['food', 'cafe coffee tea food restaurant bakery cake recipe noodle noodles lunch dinner brunch pho bun banh com mi quan'],
  ['nature', 'beach lake loch hill hills mountain mountains park sunset sunrise island forest waterfall hike walk bien nui ho'],
];

export function guessCategory(text: string): Category {
  const words = plain(text).split(/[^a-z]+/);
  return clues.find(([, list]) => list.split(' ').some((clue) => words.includes(clue)))?.[0] ?? 'other';
}
