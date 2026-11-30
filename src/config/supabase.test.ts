import * as SecureStore from 'expo-secure-store';
import { secureSessionStorage } from './supabase';

const getItemAsync = SecureStore.getItemAsync as jest.Mock;
const setItemAsync = SecureStore.setItemAsync as jest.Mock;
const deleteItemAsync = SecureStore.deleteItemAsync as jest.Mock;

const KEY = 'nurtureai-session';

describe('secureSessionStorage', () => {
  beforeEach(() => {
    getItemAsync.mockReset();
    setItemAsync.mockReset();
    deleteItemAsync.mockReset();
    getItemAsync.mockResolvedValue(null);
    setItemAsync.mockResolvedValue(undefined);
    deleteItemAsync.mockResolvedValue(undefined);
  });

  it('returns null when nothing was stored', async () => {
    await expect(secureSessionStorage.getItem(KEY)).resolves.toBeNull();
  });

  it('stores a short session as a single chunk', async () => {
    await secureSessionStorage.setItem(KEY, 'short-session');

    expect(setItemAsync).toHaveBeenCalledWith(`${KEY}.0`, 'short-session');
    expect(setItemAsync).toHaveBeenCalledWith(`${KEY}.n`, '1');
  });

  it('splits a long session into chunks and reads it back unchanged', async () => {
    const session = 'x'.repeat(5000);
    const store = new Map<string, string>();
    setItemAsync.mockImplementation(async (key: string, value: string) => { store.set(key, value); });
    getItemAsync.mockImplementation(async (key: string) => store.get(key) ?? null);

    await secureSessionStorage.setItem(KEY, session);

    expect(store.get(`${KEY}.n`)).toBe('3');
    expect(store.get(`${KEY}.0`)?.length).toBe(1800);
    await expect(secureSessionStorage.getItem(KEY)).resolves.toBe(session);
  });

  it('returns null when a chunk is missing', async () => {
    const store = new Map<string, string>([[`${KEY}.n`, '2'], [`${KEY}.0`, 'first']]);
    getItemAsync.mockImplementation(async (key: string) => store.get(key) ?? null);

    await expect(secureSessionStorage.getItem(KEY)).resolves.toBeNull();
  });

  it('removes every chunk and the counter', async () => {
    const store = new Map<string, string>([[`${KEY}.n`, '2'], [`${KEY}.0`, 'a'], [`${KEY}.1`, 'b']]);
    getItemAsync.mockImplementation(async (key: string) => store.get(key) ?? null);
    deleteItemAsync.mockImplementation(async (key: string) => { store.delete(key); });

    await secureSessionStorage.removeItem(KEY);

    expect(store.size).toBe(0);
  });

  it('drops stale chunks before writing a shorter session', async () => {
    const store = new Map<string, string>([[`${KEY}.n`, '3'], [`${KEY}.0`, 'old'], [`${KEY}.1`, 'old'], [`${KEY}.2`, 'old']]);
    getItemAsync.mockImplementation(async (key: string) => store.get(key) ?? null);
    setItemAsync.mockImplementation(async (key: string, value: string) => { store.set(key, value); });
    deleteItemAsync.mockImplementation(async (key: string) => { store.delete(key); });

    await secureSessionStorage.setItem(KEY, 'new');

    expect(store.get(`${KEY}.n`)).toBe('1');
    expect(store.get(`${KEY}.0`)).toBe('new');
  });
});
