import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The Friday announcements notice (#709) is checked end to end on Android only
// (#929). On iOS, its background check rests on the expo-background-task
// plugin, which adds two Info.plist entries, and the release PR's iOS build
// checks that the built app still has them.
const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

describe('the announcements background check on iOS (#929)', () => {
  it('keeps the expo-background-task plugin in app.json', () => {
    const plugins: (string | [string, unknown])[] = JSON.parse(read('app.json')).expo.plugins;
    expect(plugins.map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin))).toContain('expo-background-task');
  });

  it('checks the built app for the entries the plugin adds', () => {
    const plugin = read('node_modules/expo-background-task/plugin/build/withBackgroundTask.js');
    const workflow = read('.github/workflows/ios-key-screens.yml');
    const start = workflow.indexOf('- name: Check the app can still look for announcements in the background');
    expect(start).toBeGreaterThan(workflow.indexOf('- name: Build for the Simulator without signing'));
    const step = workflow.slice(start, workflow.indexOf('- name:', start + 1));
    expect(step).toContain('if: ${{ matrix.builds }}');
    for (const [key, value] of [
      ['BGTaskSchedulerPermittedIdentifiers', 'com.expo.modules.backgroundtask.processing'],
      ['UIBackgroundModes', 'processing'],
    ]) {
      expect(plugin).toContain(`'${value}'`);
      expect(step).toContain(`plutil -extract ${key} json`);
      expect(step).toContain(`*'"${value}"'*) ;;`);
    }
  });
});
