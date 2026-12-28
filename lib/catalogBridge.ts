import type { LiveHistory, LiveShow } from '@/data/live';
import type { Product } from '@/data/products';

type Readers = {
  products: () => Product[];
  shows: () => LiveShow[];
  history: () => LiveHistory[];
};

let readers: Readers | null = null;

export function registerCatalog(next: Readers) {
  readers = next;
}

export function catalogProducts() {
  return readers?.products() ?? null;
}

export function catalogShows() {
  return readers?.shows() ?? [];
}

export function catalogHistory() {
  return readers?.history() ?? [];
}
