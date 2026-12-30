import type { Session } from '@supabase/supabase-js';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import UPNG from 'upng-js';

import { dither } from '@/lib/photo';
import { supabase } from '@/lib/supabase';
import { whereAmI } from '@/lib/where';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: jest.fn(),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
    },
    from: jest.fn(),
    rpc: jest.fn(),
    channel: () => ({ on: jest.fn().mockReturnThis(), subscribe: jest.fn().mockReturnThis() }),
    removeChannel: jest.fn(),
  },
}));

jest.mock('@/components/map', () => () => null);
jest.mock('@/lib/where', () => ({ whereAmI: jest.fn() }));

const auth = jest.mocked(supabase.auth);
const inserted = jest.fn();

type Answer = { data: unknown; error: object | null; status: number };
const good = (data: unknown): Answer => ({ data, error: null, status: 200 });
const offline: Answer = { data: null, error: { message: 'Failed to fetch' }, status: 0 };

let tables: Record<string, Answer>;

function table(name: string) {
  const query = {
    insert: (row: object) => {
      inserted(name, row);
      return query;
    },
    then: (done: (answer: Answer) => unknown) => Promise.resolve(tables[name]).then(done),
  } as Record<string, unknown>;
  for (const step of ['select', 'order', 'eq', 'match', 'single', 'update', 'delete']) {
    query[step] = () => query;
  }
  return query;
}

const scotland = {
  id: 'scot',
  name: 'Scotland',
  archived_at: null,
  members: [
    { user_id: 'mai', role: 'host', joined_at: '1', profiles: { name: 'Mai' } },
    { user_id: 'sam', role: 'editor', joined_at: '2', profiles: { name: 'Sam' } },
  ],
  invites: { pin: '482700', role: 'editor' },
};

const idea = {
  id: 'cafe',
  plan_id: null,
  added_by: 'mai',
  adder: { name: 'Mai' },
  name: 'Cat café',
  note: 'window seat',
  link: null,
  category: 'food',
  place: null,
  lat: null,
  lng: null,
  photo: null,
  votes: [],
  comments: [],
};
const ness = {
  ...idea,
  id: 'ness',
  plan_id: 'scot',
  added_by: 'sam',
  adder: { name: 'Sam' },
  name: 'Loch Ness',
  note: 'for the monster',
  category: 'nature',
  lat: 57.3,
  lng: -4.45,
  votes: [{ user_id: 'sam', kind: 'must', profiles: { name: 'Sam' } }],
};

async function open(url: string, session: Session | null) {
  auth.onAuthStateChange.mockImplementation((listener) => {
    listener('INITIAL_SESSION', session);
    return { data: { subscription: { id: '1', callback: listener, unsubscribe: jest.fn() } } };
  });
  await renderRouter('./src/app', { initialUrl: url });
}

const signedIn = { user: { id: 'mai' } } as Session;

beforeEach(() => {
  jest.clearAllMocks();
  tables = { profiles: good({ name: 'Mai' }), plans: good([scotland]), ideas: good([idea, ness]) };
  jest.mocked(supabase.from).mockImplementation(table as never);
});

test('signed-out people land on sign in', async () => {
  await open('/', null);
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
});

test('a bad email never reaches the server', async () => {
  await open('/sign-in', null);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'mai');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct horse');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(screen.getByText("That email doesn't look right.")).toBeTruthy();
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
});

test('no internet on sign in says so', async () => {
  auth.signInWithPassword.mockResolvedValue({
    data: { user: null, session: null },
    error: { name: 'AuthRetryableFetchError', status: 0 },
  } as never);
  await open('/sign-in', null);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'mai@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'correct horse');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText(/Can't reach Itergo/)).toBeTruthy();
});

test('a new account starts empty', async () => {
  tables.plans = good([]);
  tables.ideas = good([]);
  await open('/', signedIn);
  expect(await screen.findByText('Hi Mai, 0 things so far')).toBeTruthy();
  expect(screen.getByText('Nothing here yet')).toBeTruthy();
});

test('no internet at the start can be tried again', async () => {
  tables.ideas = offline;
  await open('/', signedIn);
  expect(await screen.findByText(/Can't reach Itergo/)).toBeTruthy();

  tables.ideas = good([idea]);
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Try again' })));
  await waitFor(() => expect(screen.getByText('Cat café')).toBeTruthy());
});

test('search ignores accents and looks at people and plans', async () => {
  await open('/', signedIn);
  await fireEvent.changeText(await screen.findByLabelText('Search'), 'CAFE');
  expect(screen.getByText('Cat café')).toBeTruthy();
  expect(screen.queryByText('Loch Ness')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Search'), 'sam scotland');
  expect(screen.getByText('Loch Ness')).toBeTruthy();
  expect(screen.queryByText('Cat café')).toBeNull();
});

test('a link is saved as a reel with a guessed category', async () => {
  await open('/', signedIn);
  await fireEvent.press(await screen.findByRole('button', { name: 'Add' }));
  await fireEvent.changeText(
    screen.getByLabelText('What did you find?'),
    'ramen bar https://www.instagram.com/reel/abc/',
  );
  await fireEvent.changeText(screen.getByLabelText('Where is this?'), 'Osaka');
  tables.ideas = offline;
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add it' })));
  expect(inserted).toHaveBeenCalledWith(
    'ideas',
    expect.objectContaining({
      name: 'ramen bar',
      link: 'https://www.instagram.com/reel/abc/',
      place: 'Osaka',
      category: 'nightlife',
      plan_id: null,
    }),
  );
  expect(await screen.findByText(/Can't reach Itergo/)).toBeTruthy();
  expect(screen.getByLabelText('What did you find?').props.value).toContain('ramen bar');
});

test('a plan shows its people, PIN and total', async () => {
  await open('/plans/scot', signedIn);
  expect(await screen.findByText('482700')).toBeTruthy();
  expect(screen.getByText('You, Sam')).toBeTruthy();
  expect(screen.getByText('1 place')).toBeTruthy();
});

test('viewers get no edit button', async () => {
  tables.plans = good([
    { ...scotland, members: [{ ...scotland.members[0], role: 'viewer' }], invites: null },
  ]);
  await open('/plans/scot', signedIn);
  await fireEvent.press(await screen.findByRole('button', { name: /^Loch Ness/ }));
  expect(screen.getByText('Do you want this one?')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
});

test.each([
  ['wrong_pin', /That PIN doesn't work/],
  ['too_many', /Wait 15 minutes/],
])('joining explains %s', async (problem, words) => {
  jest.mocked(supabase.rpc).mockResolvedValue(good({ problem }) as never);
  await open('/plans', signedIn);
  await fireEvent.press(await screen.findByRole('button', { name: 'Join with PIN' }));
  await fireEvent.changeText(screen.getByLabelText('Ask your friend for it'), '123456');
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Join' })));
  expect(await screen.findByText(words)).toBeTruthy();
});

test('photos become black dots on clear paper', () => {
  const grey = new Uint8Array(16 * 16 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i >> 2) % 16 * 16));
  const dots = dither(grey, 16, 16);
  const inked = Array.from({ length: 256 }, (_, i) => dots[4 * i + 3]);
  expect(new Set(inked)).toEqual(new Set([0, 255]));
  const png = UPNG.decode(UPNG.encode([dots.buffer as ArrayBuffer], 16, 16, 0));
  expect(new Uint8Array(UPNG.toRGBA8(png)[0]).filter((_, i) => i % 4 === 3)).toEqual(
    new Uint8Array(inked),
  );
});

test('the map list splits what has a spot from what does not', async () => {
  await open('/map', signedIn);
  expect(await screen.findByText('1 Loch Ness')).toBeTruthy();
  expect(screen.getByText('Not on the map yet')).toBeTruthy();
  expect(screen.getByText('Cat café')).toBeTruthy();
});

test("I'm here now saves the spot, and says so when location is off", async () => {
  await open('/', signedIn);
  await fireEvent.press(await screen.findByRole('button', { name: 'Add' }));
  const here = () => fireEvent.press(screen.getByRole('button', { name: "I'm here now" }));

  jest.mocked(whereAmI).mockResolvedValueOnce(null);
  await act(async () => here());
  expect(await screen.findByText(/Can't see where you are/)).toBeTruthy();

  jest.mocked(whereAmI).mockResolvedValueOnce({ lat: 16.06, lng: 108.24 });
  await act(async () => here());
  await fireEvent.changeText(screen.getByLabelText('What did you find?'), 'Beach');
  tables.ideas = offline;
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add it' })));
  expect(inserted).toHaveBeenCalledWith(
    'ideas',
    expect.objectContaining({ name: 'Beach', lat: 16.06, lng: 108.24 }),
  );
});
