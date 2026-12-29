import { createUrlSchema } from './urlValidation';

describe('createUrlSchema', () => {
  it.each([
    ['HTTPS://EXAMPLE.COM/path?x=%2F#part', 'https://example.com/path?x=%2F#part'],
    ['https://bücher.de/path', 'https://xn--bcher-kva.de/path'],
    ['https://faß.de/path', 'https://xn--fa-hia.de/path'],
  ])('canonicalizes a valid destination %s', (originalUrl, expected) => {
    expect(createUrlSchema.parse({ originalUrl }).originalUrl).toBe(expected);
  });

  it.each([
    'file:///etc/passwd',
    'javascript:alert(1)',
    'https://user:secret@example.com/path',
    'https://localhost:8080/internal',
    'https://127.0.0.1/internal',
    'https://10.0.0.7/internal',
    'https://172.16.0.10/internal',
    'https://192.168.1.10/internal',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/internal',
    'https://[fc00::1]/internal',
    'https://[fd01::1]/internal',
    'https://[febf::1]/internal',
    'https://[fec0::1]/internal',
    'https://[ff02::1]/internal',
    'https://[::]/internal',
    'https://[::ffff:127.0.0.1]/internal',
    'https://[::ffff:c0a8:101]/internal',
    'https://224.0.0.1/path',
    'https://links.zuf.uk/path',
    'https://zuf.uk/abc12345',
    'https://api.zuf.uk/abc12345',
    'https://api.zuf.uk./abc12345',
    'https://anything.localhost/path',
  ])('rejects unsafe destination %s', originalUrl => {
    expect(createUrlSchema.safeParse({ originalUrl }).success).toBe(false);
  });

  it.each([
    'https://example.com/path',
    'http://example.org',
    'https://93.184.216.34/path',
    'https://fca.org.uk/',
    'https://fda.gov/',
    'https://[fc::1]/',
    'https://[::ffff:1.1.1.1]/',
    'https://[2606:4700:4700::1111]/',
  ])('accepts public destination %s', originalUrl => {
    expect(createUrlSchema.safeParse({ originalUrl }).success).toBe(true);
  });

  it('treats the blank expiration option as the default expiration', () => {
    const result = createUrlSchema.safeParse({
      originalUrl: 'https://example.com/path',
      daysCount: '',
    });

    if (!result.success) {
      throw new Error('Expected blank expiration to be accepted');
    }

    expect(result.data.daysCount).toBeUndefined();
  });
});

it('enforces the API length limit on the serialized destination', () => {
  const prefix = 'https://example.com/';
  const originalUrl = prefix.padEnd(2048, 'a');
  expect(createUrlSchema.safeParse({ originalUrl }).success).toBe(true);
  expect(createUrlSchema.safeParse({ originalUrl: originalUrl + 'b' }).success).toBe(false);
  expect(createUrlSchema.safeParse({ originalUrl: prefix + 'é'.repeat(400) }).success).toBe(false);
});
