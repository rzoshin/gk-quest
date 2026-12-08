import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function noSeriousA11yIssues(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test('landing page and course list', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('বাংলাদেশ বিষয়াবলি');
  await noSeriousA11yIssues(page);
  await page.getByRole('link', { name: 'কোর্স দেখুন' }).click();
  await expect(page.getByText('প্রাচীন বাংলা: জাতি ও জনপদ')).toBeVisible();
  await noSeriousA11yIssues(page);
});

test('read a lesson, pass Quick Recall, then review its cards', async ({ page }) => {
  await page.goto('/learn/prachin-bangla-jati-o-janapad/1.3');
  await expect(page.locator('figure svg')).toBeVisible();
  await noSeriousA11yIssues(page);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'পরের অংশ' }).click();
  await page.getByRole('button', { name: 'দ্রুত স্মরণে যান' }).click();

  await page.getByLabel('বাংলার সবচেয়ে প্রাচীন জনপদ কোনটি?').fill('পুণ্ড্র');
  await page.getByRole('button', { name: 'যাচাই' }).click();
  await page.getByRole('button', { name: 'নিশ্চিত', exact: true }).click();
  await page.getByRole('button', { name: 'পরের প্রশ্ন' }).click();
  await page.getByLabel(/ঐতরেয়|বঙ্গ/).fill('ভুল উত্তর');
  await page.getByRole('button', { name: 'যাচাই' }).click();
  await expect(page.getByText(/সঠিক উত্তর: ঐতরেয় আরণ্যক/)).toBeVisible();
  await page.getByRole('button', { name: 'শেষ করুন' }).click();
  await expect(page.getByRole('heading', { name: 'পাঠ শেষ' })).toBeVisible();

  await page.goto('/review?mode=new');
  const first = page.locator('section').filter({ has: page.getByRole('group', { name: 'উত্তর বাছুন' }) });
  await expect(first).toBeVisible();
  await noSeriousA11yIssues(page);
  await first.getByRole('button').first().click();
  // Right answers ask for confidence; wrong ones go straight to the next button.
  const sure = page.getByRole('button', { name: 'নিশ্চিত', exact: true });
  if (await sure.isVisible()) await sure.click();
  await expect(page.getByRole('button', { name: 'পরের কার্ড' })).toBeVisible();

  await page.goto('/today');
  await expect(page.getByRole('heading', { name: /মিনিটের পরিকল্পনা/ })).toBeVisible();
  await expect(page.getByText(/নতুন: পাঠ ১\.১/)).toBeVisible();
  await noSeriousA11yIssues(page);
});

test('take a drill and see the score', async ({ page }) => {
  await page.goto('/exam');
  await page.getByRole('button', { name: /মিশ্র অনুশীলন/ }).click();
  const groups = page.locator('fieldset');
  await expect(groups).toHaveCount(10);
  await groups.nth(0).getByRole('radio').first().check();
  await groups.nth(1).getByRole('radio').nth(1).check();
  await noSeriousA11yIssues(page);
  await page.getByRole('button', { name: 'জমা দিন' }).click();
  await expect(page.getByRole('tab', { name: /বাদ দেওয়া \(৮\)/ })).toBeVisible();
});

test('explore shows the map and the timeline', async ({ page }) => {
  await page.goto('/explore');
  await expect(page.getByRole('img', { name: /প্রাচীন বাংলার জনপদ/ })).toBeVisible();
  await expect(page.getByRole('list', { name: 'মডিউল ১ এর সময়রেখা' })).toBeVisible();
  await expect(page.getByRole('list', { name: /রাজবংশ: সময়রেখা/ })).toBeVisible();
  await noSeriousA11yIssues(page);
});

test('settings offer optional sign-in; pages make no account requests without a session', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('supabase.co')) calls.push(r.url());
  });
  await page.goto('/today');
  await page.goto('/learn');
  expect(calls).toEqual([]);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'অ্যাকাউন্ট ও সিঙ্ক' })).toBeVisible();
  await expect(page.getByLabel('ইমেইল')).toBeVisible();
  await noSeriousA11yIssues(page);
});

test('sign-in email request is PKCE-bound and offers the code fallback', async ({ page }) => {
  let body: Record<string, unknown> | null = null;
  await page.route('**/auth/v1/otp**', async (route) => {
    body = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/settings');
  await page.getByLabel('ইমেইল', { exact: true }).fill('learner@example.com');
  await page.getByRole('button', { name: 'সাইন-ইন ইমেইল পাঠান' }).click();
  await page.getByText('ইমেইলে কোড থাকলে এখানে লিখুন').click();
  await expect(page.getByLabel('ইমেইলের কোড')).toBeVisible();
  expect(body).toMatchObject({ email: 'learner@example.com', code_challenge_method: 's256' });
  expect(String(body!.code_challenge).length).toBeGreaterThan(20);
  await noSeriousA11yIssues(page);
});

test('a signed-in learner’s progress is pushed in one versioned write', async ({ page }) => {
  const uid = '11111111-1111-1111-1111-111111111111';
  const pushes: { payload: { expected_version: number; wipe: boolean; cards: unknown[]; profile: { epoch: string } } }[] = [];
  await page.route('**/rest/v1/profiles**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/rest/v1/rpc/sync_push', async (r) => {
    pushes.push(r.request().postDataJSON());
    await r.fulfill({ status: 200, contentType: 'application/json', body: '1' });
  });
  await page.route('**/auth/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: uid, email: 'learner@example.com' }) }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  await page.addInitScript(
    ([uid, exp]) => {
      const session = { access_token: 'test', refresh_token: 'test', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: uid, email: 'learner@example.com', aud: 'authenticated' } };
      window.localStorage.setItem('sb-jugzdhzlefiddchadscv-auth-token', JSON.stringify(session));
    },
    [uid, exp] as const,
  );
  await page.goto('/learn/prachin-bangla-jati-o-janapad/1.1');
  for (let i = 0; i < 10 && (await page.getByRole('button', { name: 'পরের অংশ' }).count()); i++) await page.getByRole('button', { name: 'পরের অংশ' }).click();
  await page.getByRole('button', { name: 'দ্রুত স্মরণে যান' }).click();
  // One push right after sign-in, then one a few seconds after the lesson marks its cards as seen.
  await expect.poll(() => pushes.some((p) => p.payload.cards.length > 0), { timeout: 15_000 }).toBe(true);
  expect(pushes[0]!.payload).toMatchObject({ expected_version: 0, wipe: false });
  await page.goto('/settings');
  await expect(page.getByText('learner@example.com')).toBeVisible();
});
