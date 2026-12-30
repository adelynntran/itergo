import type { Session } from '@supabase/supabase-js';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: jest.fn(),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
    },
    from: jest.fn(),
  },
}));

const auth = jest.mocked(supabase.auth);
const single = jest.fn();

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
  jest.mocked(supabase.from).mockReturnValue({ select: () => ({ single }) } as never);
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

test('home greets you and starts empty', async () => {
  single.mockResolvedValue({ data: { name: 'Mai' }, error: null, status: 200 });
  await open('/', signedIn);
  expect(await screen.findByText('Hi Mai')).toBeTruthy();
  expect(screen.getByText('No plans yet.')).toBeTruthy();
});

test('home can retry after losing the internet', async () => {
  single.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' }, status: 0 });
  await open('/', signedIn);
  expect(await screen.findByText(/Can't reach Itergo/)).toBeTruthy();

  single.mockResolvedValueOnce({ data: { name: 'Mai' }, error: null, status: 200 });
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Try again' })));
  await waitFor(() => expect(screen.getByText('Hi Mai')).toBeTruthy());
});
