import aiCover from '../assets/cover/ai.png';
import twoDCover from '../assets/cover/2D.png';
import filmCover from '../assets/cover/film.png';
import adsCover from '../assets/cover/ads.png';

import floating1 from '../assets/floating/1.jpg';
import floating2 from '../assets/floating/2.png';
import floating3 from '../assets/floating/3.png';
import floating4 from '../assets/floating/4.jpg';
import floating5 from '../assets/floating/5.jpg';
import floating6 from '../assets/floating/6.jpg';
import floating7 from '../assets/floating/7.jpg';
import floating8 from '../assets/floating/8.png';
import floating9 from '../assets/floating/9.jpg';
import floating10 from '../assets/floating/10.png';
import floating11 from '../assets/floating/11.png';

import type { CategoryId, FloatingItem, MediaInventory } from '../types';

export const BUNDLED_COVERS: Record<CategoryId, string> = {
  ai: aiCover,
  '2d': twoDCover,
  films: filmCover,
  ads: adsCover,
};

export const BUNDLED_FLOATING_ITEMS: FloatingItem[] = [
  { id: 1, src: floating1, size: 76, initialPos: { top: '12%', left: '12%' }, targetPos: { x: -120, y: -60 }, name: 'The Basement Records', key: 'Floating/1.jpg' },
  { id: 2, src: floating2, size: 64, initialPos: { top: '8%', left: '42%' }, targetPos: { x: -10, y: -130 }, name: 'nnc', key: 'Floating/2.png' },
  { id: 3, src: floating3, size: 70, initialPos: { top: '14%', right: '12%' }, targetPos: { x: 130, y: -70 }, name: 'Okhtbout', key: 'Floating/3.png' },
  { id: 4, src: floating4, size: 64, initialPos: { top: '42%', left: '6%' }, targetPos: { x: -160, y: 10 }, name: 'Myriorama', key: 'Floating/4.jpg' },
  { id: 5, src: floating5, size: 76, initialPos: { top: '35%', right: '8%' }, targetPos: { x: 160, y: 15 }, name: 'Moro', key: 'Floating/5.jpg' },
  { id: 6, src: floating6, size: 68, initialPos: { bottom: '16%', left: '10%' }, targetPos: { x: -130, y: 90 }, name: 'Concave', key: 'Floating/6.jpg' },
  { id: 7, src: floating7, size: 60, initialPos: { bottom: '12%', left: '38%' }, targetPos: { x: -30, y: 160 }, name: 'MBC3', key: 'Floating/7.jpg' },
  { id: 8, src: floating8, size: 76, initialPos: { bottom: '15%', right: '14%' }, targetPos: { x: 110, y: 110 }, name: 'Oka', key: 'Floating/8.png' },
  { id: 9, src: floating9, size: 64, initialPos: { top: '50%', right: '4%' }, targetPos: { x: 190, y: -20 }, name: 'Tahalip studio', key: 'Floating/9.jpg' },
  { id: 10, src: floating10, size: 70, initialPos: { top: '24%', left: '26%' }, targetPos: { x: -60, y: -90 }, name: 'Mousv', key: 'Floating/10.png' },
  { id: 11, src: floating11, size: 64, initialPos: { bottom: '26%', right: '28%' }, targetPos: { x: 70, y: 70 }, name: 'Samawah', key: 'Floating/11.png' },
];

export function hydrateInventoryWithBundledAssets(inventory: MediaInventory): MediaInventory {
  const nextCovers: Record<CategoryId, string> = {
    ai: inventory.covers?.ai || BUNDLED_COVERS.ai,
    '2d': inventory.covers?.['2d'] || BUNDLED_COVERS['2d'],
    films: inventory.covers?.films || BUNDLED_COVERS.films,
    ads: inventory.covers?.ads || BUNDLED_COVERS.ads,
  };

  const nextCategories = { ...inventory.categories };
  for (const catId of ['ai', '2d', 'films', 'ads'] as CategoryId[]) {
    const existingCategory = nextCategories[catId];
    if (existingCategory) {
      const resolvedCover = existingCategory.coverImage || nextCovers[catId];
      nextCovers[catId] = resolvedCover;
      nextCategories[catId] = {
        ...existingCategory,
        coverImage: resolvedCover,
      };
    }
  }

  return {
    ...inventory,
    covers: nextCovers,
    categories: nextCategories,
    floating: inventory.floating.length > 0 ? inventory.floating : BUNDLED_FLOATING_ITEMS,
  };
}
