import { ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY, getAnnouncementNoticeText } from '@/services/AnnouncementNotifications';
import type { BulletinLocation } from '@/services/BulletinService';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The Android notification scenarios (#929): what they expect is the app's own
// text for the key-screens build's made-up bulletin, and they save the
// member's choices under the app's own keys, so neither drifts from the app.

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '2.0.1' } } }));
jest.mock('@/services/AnnouncementNotificationTask', () => ({
  startAnnouncementCheck: jest.fn(),
  stopAnnouncementCheck: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const e2e = require('../scripts/e2e/android-announcement-notifications.cjs');

type Case = {
  name: string;
  language: 'en' | 'zh' | 'zh-cn';
  location: 'queens' | 'brooklyn';
  on: boolean;
  time: string;
  closed?: boolean;
  answer?: 'allow' | 'deny';
  expect: { title: string; body: string } | null;
};
const CASES: Case[] = e2e.CASES;
const PROMPT_CASES: Case[] = e2e.PROMPT_CASES;
const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

const keyScreensBulletin = async (sabbath: string) => {
  process.env.EXPO_PUBLIC_KEY_SCREENS = '1';
  let service: typeof import('@/services/BulletinService') | undefined;
  jest.isolateModules(() => {
    service = require('@/services/BulletinService');
  });
  delete process.env.EXPO_PUBLIC_KEY_SCREENS;
  jest.spyOn(global, 'fetch').mockRejectedValue(new Error('The scenarios never reach the network'));
  return service!.fetchBulletin(sabbath);
};

describe('the Android announcement notification scenarios (#929)', () => {
  it('runs on a Friday, before and after 9 am', () => {
    expect(new Date(`${e2e.FRIDAY}T12:00:00Z`).getUTCDay()).toBe(5);
    expect(CASES.filter((testCase) => testCase.closed).map((testCase) => testCase.time < '09:00:00')).toEqual([true]);
    expect(CASES.filter((testCase) => !testCase.closed).every((testCase) => testCase.time > '09:00:00')).toBe(true);
    // New York standard time: 9 am is 14:00 UTC.
    expect(new Date(e2e.clockFor({ time: '09:00:00' })).toISOString()).toBe(`${e2e.FRIDAY}T14:00:00.000Z`);
  });

  it('expects the app’s own notice for the made-up bulletin, in each language, and none for Brooklyn’s empty week', async () => {
    const bulletin = await keyScreensBulletin('2027-01-09');
    for (const testCase of CASES.filter((each) => each.on)) {
      expect([testCase.name, getAnnouncementNoticeText(bulletin, testCase.location, testCase.language)]).toEqual([
        testCase.name,
        testCase.expect,
      ]);
    }
    // English, Traditional and Simplified each reach the shade.
    expect(new Set(CASES.filter((each) => each.expect).map((each) => each.language))).toEqual(new Set(['en', 'zh', 'zh-cn']));
    // Every shot's text is the made-up bulletin's: no member's details.
    const people = Object.values(bulletin.queens as BulletinLocation).filter((value) => typeof value === 'string');
    for (const testCase of CASES.filter((each) => each.expect)) {
      for (const person of people.filter((value) => /^[A-Z][a-z]+ [A-Z]\.$/.test(value))) {
        expect(testCase.expect!.body).not.toContain(person);
      }
    }
  });

  it('saves the member’s choices under the keys the app reads', () => {
    const storage = e2e.storageFor(CASES[0]);
    expect(storage[ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY]).toBe('on');
    expect(source('services/BulletinService.ts')).toContain(
      "export const BULLETIN_LOCATION_STORAGE_KEY = 'preferred-bulletin-location';",
    );
    expect(source('services/AnnouncementNotifications.ts')).toContain("const LANGUAGE_STORAGE_KEY = 'user-language';");
    expect(e2e.storageFor(CASES.find((each) => !each.on))[ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY]).toBe('off');
    // The notice's id on Android, which the scenarios look for.
    expect(
      source('modules/announcement-notifications/android/src/main/java/org/nyccsda/announcementnotifications/AnnouncementNotifications.kt'),
    ).toContain('private const val NOTIFICATION_ID = 709');
  });

  it('reads the notice from dumpsys, its text over several lines', () => {
    const dump = [
      'Current Notification Manager state:',
      '  Notification List:',
      '    NotificationRecord(0x0a1b2c3d: pkg=com.example.other user=UserHandle{0} id=709 tag=null importance=3 key=0|com.example.other|709|null|10111: Notification(channel=x))',
      '      extras={',
      '        android.title=String (Not ours)',
      '      }',
      '    NotificationRecord(0x0d4e5f60: pkg=org.example.app user=UserHandle{0} id=709 tag=null importance=3 key=0|org.example.app|709|null|10180: Notification(channel=announcements))',
      '      uid=10180 userId=0',
      '      extras={',
      '        android.title=String (Announcements · Queens)',
      '        android.reduced.images=Boolean (true)',
      '        android.text=String (First line.',
      'Second line.)',
      '        android.bigText=String (First line.',
      'Second line.)',
      '      }',
    ].join('\n');
    expect(e2e.parseNotification(dump, 'org.example.app')).toEqual({
      title: 'Announcements · Queens',
      body: 'First line.\nSecond line.',
    });
    expect(e2e.parseNotification(dump, 'org.example.missing')).toBeNull();
  });

  it('finds the notice in the shade to tap', () => {
    const xml =
      '<hierarchy><node index="0" text="" bounds="[0,0][720,1600]">' +
      '<node index="1" text="報告事項 · 皇后區" resource-id="android:id/title" bounds="[100,300][500,340]"/>' +
      '</node></hierarchy>';
    expect(e2e.findNode(xml, '報告事項 · 皇后區')).toEqual({ x: 300, y: 320, checked: false });
    expect(e2e.findNode(xml, 'Announcements · Queens')).toBeNull();
  });

  it('finds the switch by its words, and the phone’s buttons by their ids', () => {
    const xml =
      '<hierarchy><node index="0" text="" bounds="[0,0][720,1600]">' +
      '<node index="1" text="" content-desc="Notify me, Friday 9 am only, switch" checkable="true" checked="true" bounds="[40,900][680,980]"/>' +
      '<node index="2" text="Allow" resource-id="com.android.permissioncontroller:id/permission_allow_button" checked="false" bounds="[60,1200][660,1260]"/>' +
      '</node></hierarchy>';
    expect(e2e.findNode(xml, e2e.SWITCH_LABEL, 'content-desc', { startsWith: true })).toEqual({ x: 360, y: 940, checked: true });
    expect(e2e.findNode(xml, e2e.SWITCH_LABEL, 'content-desc')).toBeNull();
    expect(e2e.findNode(xml, 'com.android.permissioncontroller:id/permission_allow_button', 'resource-id')).toEqual({
      x: 360,
      y: 1230,
      checked: false,
    });
  });

  it('asks with the switch off, then allows it once and denies it once (#933)', async () => {
    expect(PROMPT_CASES.map((each) => [each.answer, each.on, each.time > '09:00:00'])).toEqual([
      ['allow', false, true],
      ['deny', false, true],
    ]);
    // Allowing it posts the week's notice at once: the app's own text.
    const bulletin = await keyScreensBulletin('2027-01-09');
    const allow = PROMPT_CASES.find((each) => each.answer === 'allow')!;
    expect(getAnnouncementNoticeText(bulletin, allow.location, allow.language)).toEqual(allow.expect);
    expect(PROMPT_CASES.find((each) => each.answer === 'deny')!.expect).toBeNull();
    // The switch's words are the bulletin's English labels.
    const bulletinPage = source('app/(tabs)/home/bulletin.tsx');
    const [label, note] = e2e.SWITCH_LABEL.split(', ');
    expect(bulletinPage).toContain(`notifyMe: '${label}',`);
    expect(bulletinPage).toContain(`notifyMeNote: '${note}',`);
    expect(source('components/AnnouncementNoticeSwitch.tsx')).toContain("accessibilityLabel={[label, note].filter(Boolean).join(', ')}");
  });
});
