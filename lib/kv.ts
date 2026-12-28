// Telefonda da localStorage sağlar. Aşağıdaki satır bu dosyadan önce çalışmalı.
import 'expo-sqlite/localStorage/install';

const memory = new Map<string, string>();

function browserStorage() {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  return localStorage;
}

export const kv = {
  get(key: string) {
    const storage = browserStorage();
    if (storage) {
      return storage.getItem(key);
    }
    return memory.get(key) ?? null;
  },
  set(key: string, value: string) {
    const storage = browserStorage();
    if (storage) {
      storage.setItem(key, value);
      return;
    }
    memory.set(key, value);
  },
  remove(key: string) {
    const storage = browserStorage();
    if (storage) {
      storage.removeItem(key);
      return;
    }
    memory.delete(key);
  },
  keys() {
    const storage = browserStorage();
    if (storage) {
      return Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter((key) => key !== null);
    }
    return [...memory.keys()];
  },
};
