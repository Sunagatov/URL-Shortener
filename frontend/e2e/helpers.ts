import { expect, type Page } from '@playwright/test';

const accountMenuButton = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: 'Open account menu', exact: true });

export async function signUpUser(page: Page, email?: string) {
  const uniqueEmail = email || `test.user.${Date.now()}@example.com`;

  await page.goto('/signup');
  await page.getByLabel(/first name/i).fill('Test');
  await page.getByLabel(/last name/i).fill('User');
  await page.getByLabel(/email/i).fill(uniqueEmail);
  await page.getByLabel(/country/i).fill('United States');
  await page.getByLabel(/age/i).fill('25');
  await page.getByLabel(/^password$/i).fill('TestPassword123!');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /create account/i }).click();

  await page.waitForURL('**/', { timeout: 10000 });
  await expect(accountMenuButton(page)).toBeVisible();
  return uniqueEmail;
}

export async function signOutUser(page: Page) {
  const trigger = accountMenuButton(page);
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Sign Out All Devices', exact: true }).click();
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Sign In', exact: true })
  ).toBeVisible();
}
