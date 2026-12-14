import { describe, expect, it } from 'vitest';
import { isOwnedMediaImageSource } from '../../supabase/functions/_shared/image-source-security';

const backend = 'https://backend.example.supabase.co';
const owned = `${backend}/storage/v1/object/public/media/user/image.png`;

describe('image editing source restrictions', () => {
  it('accepts an image from the project media library', () => {
    expect(isOwnedMediaImageSource(owned, backend)).toBe(true);
  });

  it('rejects external, local and credential-bearing addresses', () => {
    for (const value of [
      'https://example.com/image.png',
      'http://169.254.169.254/latest/meta-data',
      'http://localhost/image.png',
      `https://user:password@backend.example.supabase.co/storage/v1/object/public/media/user/image.png`,
      `${backend}/storage/v1/object/public/private/user/image.png`,
      `${backend}/storage/v1/object/public/media/../private/image.png`,
    ]) {
      expect(isOwnedMediaImageSource(value, backend)).toBe(false);
    }
  });

  it('rejects a look-alike backend host', () => {
    expect(isOwnedMediaImageSource('https://backend.example.supabase.co.evil.test/storage/v1/object/public/media/x.png', backend)).toBe(false);
  });
});
