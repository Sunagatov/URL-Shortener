import { test, expect, type Page } from '@playwright/test';
import { signUpUser } from './helpers';

test('the public form works while the font stylesheet is pending', async ({ page }) => {
  const fonts = 'https://fonts.googleapis.com/**';
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(fonts, async route => {
    await pending;
    await route.abort();
  });
  try {
    await Promise.all([page.waitForRequest(fonts), page.goto('/', { waitUntil: 'commit' })]);
    const input = page.getByRole('textbox').first();
    await input.fill('https://example.com/');
    await expect(input).toHaveValue('https://example.com/');
  } finally {
    release();
  }
});

test.describe('URL Shortening Flow', () => {
  test.beforeEach(async ({ page }) => {
    await signUpUser(page);
  });

  test('should display URL shortening form on home page', async ({ page }) => {
    // Check if we're on home page with URL shortening form
    await expect(page.getByRole('heading', { name: /shorten.*url|url.*shortener/i })).toBeVisible({
      timeout: 5000,
    });
  });

  test('opens the saved link and filters its visit report', async ({ page }) => {
    const shortUrl = await createVisitedLink(page);
    const hash = new URL(shortUrl).pathname.split('/').pop();
    const faviconRequests: string[] = [];
    await page.route('**/s2/favicons**', route => {
      faviconRequests.push(route.request().url());
      return route.abort();
    });
    const footer = page.getByRole('contentinfo');
    await footer.getByRole('link', { name: 'My URLs' }).click();
    const details = page.getByRole('button', { name: 'Open details for example.com' });
    await expect(details).toBeVisible();
    await page.unroute('**/s2/favicons**');

    const summary = page.waitForResponse(
      response => new URL(response.url()).pathname === `/api/v1/urls/${hash}/analytics/summary`
    );
    await details.click();
    expect((await summary).ok()).toBeTruthy();
    await expect(page).toHaveURL(`/account/url-mappings/${hash}`);
    expect(faviconRequests).toHaveLength(0);
    await expect(page.getByText('Total Visits', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'QR Scans', exact: true }).click();
    await expect(page.getByText('Total QR Scans', { exact: true })).toBeVisible();
  });

  test('loads the account report after a real visit', async ({ page }) => {
    await createVisitedLink(page);
    await page.getByRole('contentinfo').getByRole('link', { name: 'Analytics' }).click();
    await expect(page.getByText('Top Performing Links', { exact: true })).toBeVisible();
    await expect(page.getByText('Total Visits', { exact: true })).toBeVisible();
  });
});

async function createVisitedLink(page: Page): Promise<string> {
  const longUrl = 'https://www.example.com/very/long/path/to/some/resource';

  const urlInput = page.locator('input[type="text"], input[type="url"]').first();
  await urlInput.fill(longUrl);

  const created = page.waitForResponse(
    response =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/urls'
  );
  await page.getByRole('button', { name: /shorten/i }).click();
  const response = await created;
  expect(response.ok()).toBeTruthy();
  const { shortUrl } = await response.json();
  await expect(page.getByRole('link', { name: shortUrl, exact: true })).toBeVisible();

  // Check the saved redirect without following it to an external website.
  const redirect = await page.request.get(shortUrl, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  expect(redirect.headers().location).toBe(longUrl);

  return shortUrl;
}
