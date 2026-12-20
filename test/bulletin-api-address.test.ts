import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BULLETIN_API_BASE_URL } from '../constants/ExternalLinks';

// The bulletin API's address is written out in a few places that can't import
// the app's constant. They must all say the same, so a later move, such as to
// a church address, changes them together (#784).
const COPIES = [
  '.github/workflows/bulletin-integration.yml',
  'google-apps-script/BulletinApi.gs',
  'scripts/bulletin-changeovers.cjs',
  'test/integration/bulletin-api.mjs',
  'test/integration/external-dependencies.mjs',
  // What the status page checks; .upptimerc.yml in sda-church-app-status
  // must match it.
  'docs/operations/status-page.md',
];

const addresses = (text: string) => text.match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/g) ?? [];

describe('the bulletin API address', () => {
  it('is the staff project web app (#784)', () => {
    expect(BULLETIN_API_BASE_URL).toMatch(/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/);
  });

  it.each(COPIES)('matches the app in %s', (file) => {
    const text = readFileSync(join(process.cwd(), file), 'utf8');
    // The integration check also keeps the old address until it's retired.
    const found = addresses(text.replace(/^\s*OLD_BULLETIN_API_URL: .*$/m, ''));

    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found)).toEqual(new Set([BULLETIN_API_BASE_URL]));
  });
});
