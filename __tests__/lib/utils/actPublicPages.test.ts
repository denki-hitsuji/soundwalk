import { publicPageSlugLooksValid } from '@/lib/utils/actPublicPages';

it.each(['abc', '1__', 'a'.repeat(30)])('accepts valid URL suffix %s', slug => {
  expect(publicPageSlugLooksValid(slug)).toBe(true);
});
it.each(['ab', 'a'.repeat(31), '_abc', 'Abc', 'a-b', 'a b', 'あいう', null, 123])('rejects invalid URL suffix %s', slug => {
  expect(publicPageSlugLooksValid(slug)).toBe(false);
});
