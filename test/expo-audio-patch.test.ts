import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {
  FORWARDED,
  MARKER,
  TARGET,
  SERVICE_TARGET,
  PAUSED_AUDIO_TIMEOUT_MS,
  PAUSED_AUDIO_TIMEOUT_VARIABLE,
  pausedAudioTimeoutMs,
  patchMetadataInjectingPlayer,
  patchAudioControlsService,
  patchInstalledExpoAudio,
  ensureExpoAudioPatched,
} = require('../scripts/patch-expo-audio.cjs');

const root = path.join(__dirname, '..');
const installed = path.join(root, 'node_modules', TARGET);
const installedService = path.join(root, 'node_modules', SERVICE_TARGET);

// expo-audio 58.0.12's listener wrapper, unpatched.
const ORIGINAL = `internal class MetadataInjectingPlayer(
  player: Player
) : ForwardingPlayer(player) {
  private inner class MetadataForwardingListener(
    private val listener: Player.Listener
  ) : Player.Listener by listener {
    override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) {
      listener.onMediaMetadataChanged(this@MetadataInjectingPlayer.mediaMetadata)
    }

    override fun onEvents(player: Player, events: Player.Events) {
      listener.onEvents(this@MetadataInjectingPlayer, events)
    }
  }
}
`;

// What the media session reads the notification's progress bar and
// play/pause button from (Media3's MediaSessionImpl.PlayerListener).
const SESSION_CALLBACKS = [
  'onMediaItemTransition',
  'onPositionDiscontinuity',
  'onTimelineChanged',
  'onIsPlayingChanged',
  'onIsLoadingChanged',
  'onPlaybackStateChanged',
  'onPlayWhenReadyChanged',
  'onPlaybackParametersChanged',
  'onAvailableCommandsChanged',
  'onPlayerError',
];

const overrides = (source: string, name: string) =>
  source.split('\n').filter(line => line.includes(`override fun ${name}(`)).length;

describe("expo-audio's media session hears the player (#804)", () => {
  it('passes every listener call on, so the notification follows chapter changes, seeks and pauses', () => {
    const patched = patchMetadataInjectingPlayer(ORIGINAL);
    expect(patched).toContain(MARKER);
    for (const name of SESSION_CALLBACKS) {
      expect(overrides(patched, name)).toBeGreaterThan(0);
    }
    for (const [signature, call] of FORWARDED as [string, string][]) {
      expect(patched).toContain(`override fun ${signature} = listener.${call}`);
    }
    // Inside the listener class, which still ends the file's last class.
    expect(patched.trimEnd().endsWith('listener.onMetadata(metadata)\n  }\n}')).toBe(true);
    expect(patched).toContain('@Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")\n  private inner class MetadataForwardingListener(');
    // expo-audio's own two overrides are untouched.
    expect(overrides(patched, 'onMediaMetadataChanged')).toBe(1);
    expect(overrides(patched, 'onEvents')).toBe(1);
  });

  it('changes nothing the second time, and nothing it does not know', () => {
    const patched = patchMetadataInjectingPlayer(ORIGINAL);
    expect(patchMetadataInjectingPlayer(patched)).toBe(patched);
    expect(patchMetadataInjectingPlayer(ORIGINAL.replace('Player.Listener by listener', 'Player.Listener'))).toBeNull();
  });

  it('fits the installed expo-audio', () => {
    // If this fails after updating expo-audio, check whether its
    // MetadataInjectingPlayer.kt now passes every Player.Listener call on. If it
    // does, delete patchMetadataInjectingPlayer and these tests (and the whole
    // script, its call in scripts/build-android-native.mjs and buildFromSource
    // once the service's part below is gone too); if not, update the script
    // for the new file.
    const patched = patchMetadataInjectingPlayer(fs.readFileSync(installed, 'utf8'));
    expect(patched).not.toBeNull();
    expect(patched).toContain(MARKER);
    for (const name of SESSION_CALLBACKS) {
      expect(overrides(patched, name)).toBeGreaterThan(0);
    }
  });

  it("forwards every callback of the Media3 version expo-audio builds with", () => {
    // FORWARDED lists Player.Listener's methods in Media3 1.9.1. A newer Media3
    // can add more: compare its Player.Listener, add any new ones, and update
    // this version.
    const gradle = fs.readFileSync(path.join(root, 'node_modules', 'expo-audio', 'android', 'build.gradle'), 'utf8');
    expect(gradle).toMatch(/androidxMedia3Version = "1\.9\.1"/);
  });

  it('builds expo-audio from its patched source on Android, not from its prebuilt library', () => {
    // Expo 58 links a prebuilt copy of each module from its local-maven-repo,
    // which the patch can't reach.
    const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(packageJson.expo.autolinking.android.buildFromSource).toContain('expo-audio');
    expect(packageJson.expo.autolinking.buildFromSource).toBeUndefined();
    expect(packageJson.expo.autolinking.ios?.buildFromSource).toBeUndefined();
  });

  it('runs before each Android build, before Gradle', () => {
    const build = fs.readFileSync(path.join(root, 'scripts', 'build-android-native.mjs'), 'utf8');
    const patch = build.indexOf('ensureExpoAudioPatched(');
    expect(patch).toBeGreaterThan(0);
    expect(patch).toBeLessThan(build.indexOf("run('./gradlew'"));
  });
});

// The parts of expo-audio 58.0.12's AudioControlsService the patch changes,
// unpatched.
const SERVICE_ORIGINAL = `class AudioControlsService : MediaSessionService() {
  override fun onCreate() {
    super.onCreate()
    audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
    createNotificationChannelIfNeeded()
  }

  override fun onUpdateNotification(session: MediaSession, startInForegroundRequired: Boolean) {
    postOrStartForegroundNotification(startInForegroundRequired)
  }

  private fun clearSessionInternal() {
    val playable = currentPlayable
    clearArtwork()
    playable?.assignBasicMediaSession()
    currentPlayable = null
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  private fun hideNotification() {
    notificationManager.cancel(notificationId)
  }

  override fun onDestroy() {
    super.onDestroy()

    removePlayerListener()
    currentPlayable = null
  }
}
`;

// The body of a Kotlin function in the patched service, up to the next one.
const body = (source: string, signature: string) => {
  const start = source.indexOf(signature);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = source.slice(start + signature.length).search(/\n {2}(\/\/|override fun|private fun)/);
  return source.slice(start, next < 0 ? undefined : start + signature.length + next);
};

describe('a paused Bible audio notice can be swiped away after a while (#804)', () => {
  const patched = patchAudioControlsService(SERVICE_ORIGINAL);

  it('keeps the notice for 10 minutes, Media3 default and limit', () => {
    expect(PAUSED_AUDIO_TIMEOUT_MS).toBe(10 * 60 * 1000);
    const onCreate = body(patched, 'override fun onCreate()');
    // After super.onCreate(): Media3 needs the service's context for it.
    expect(onCreate.indexOf('setForegroundServiceTimeoutMs(600000L)')).toBeGreaterThan(onCreate.indexOf('super.onCreate()'));
  });

  it("leaves the foreground once Media3 stops asking for it, keeping the notice and the session", () => {
    const update = body(patched, 'override fun onUpdateNotification(');
    expect(update).toContain('postOrStartForegroundNotification(startInForegroundRequired)');
    expect(update).toMatch(/if \(!startInForegroundRequired\) \{[\s\S]*leaveForegroundIfPaused\(session\)/);
    const leave = body(patched, 'private fun leaveForegroundIfPaused(');
    // Detached, so the notice stays in the shade and can be swiped away. Removing
    // it would take the paused controls away too.
    expect(leave).toContain('stopForeground(STOP_FOREGROUND_DETACH)');
    expect(leave).not.toContain('STOP_FOREGROUND_REMOVE');
    // Only for the session the service holds now, not one a new recording replaced,
    // and only once the listener has paused: not while the player still wants to
    // play through a dead zone or an error (Media3 counts those as stopped), nor
    // while a call has paused it and will resume it.
    expect(leave).toContain('session == mediaSession && isSessionAdded(session) && listenerPaused');
    expect(leave).toContain('val listenerPaused = !playable.player.playWhenReady && !playable.isPaused');
    // The media session isn't released on the way: that would stop the earbuds' Play.
    expect(leave).not.toMatch(/release\(\)|clearSessionInternal|unregisterPlayable/);
  });

  it('still clears the notice when the controls are cleared, the app is closed, or the service ends', () => {
    // hideNotification() reads the notice's ID from currentPlayable, so before it's cleared.
    const clear = body(patched, 'private fun clearSessionInternal()');
    expect(clear.indexOf('hideNotification()')).toBeGreaterThan(0);
    expect(clear.indexOf('hideNotification()')).toBeLessThan(clear.indexOf('currentPlayable = null'));
    // Closing the app: Media3's onTaskRemoved ends the timeout, which queues one last
    // update that can leave the foreground. The notice is cleared after it, or it would
    // stay behind.
    const taskRemoved = body(patched, 'override fun onTaskRemoved(rootIntent: Intent?)');
    expect(taskRemoved).toMatch(/super\.onTaskRemoved\(rootIntent\)[\s\S]*mainQueue\.launch \{ hideNotificationUnlessPlaying\(\) \}/);
    expect(body(patched, 'private fun hideNotificationUnlessPlaying()')).toContain(
      'if (currentPlayable?.player?.isPlaying != true) hideNotification()',
    );
    const destroy = body(patched, 'override fun onDestroy()');
    expect(destroy.indexOf('hideNotification()')).toBeLessThan(destroy.indexOf('currentPlayable = null'));
  });

  it('changes nothing the second time, takes a test timeout, and nothing it does not know', () => {
    expect(patchAudioControlsService(patched)).toBe(patched);
    const short = patchAudioControlsService(patched, 60000);
    expect(short).toBe(patched.replace('setForegroundServiceTimeoutMs(600000L)', 'setForegroundServiceTimeoutMs(60000L)'));
    // A store build after a test build in the same checkout goes back to 10 minutes.
    expect(patchAudioControlsService(short)).toBe(patched);
    expect(patchAudioControlsService(SERVICE_ORIGINAL.replace('    super.onCreate()\n', ''))).toBeNull();
    expect(patchAudioControlsService(SERVICE_ORIGINAL.replace('STOP_FOREGROUND_REMOVE', 'STOP_FOREGROUND_DETACH'))).toBeNull();
    expect(patchAudioControlsService(patched.replace(/setForegroundServiceTimeoutMs\(\d+L\)/, ''))).toBeNull();
  });

  it('fits the installed expo-audio', () => {
    // If this fails after updating expo-audio, check whether AudioControlsService
    // now leaves the foreground itself once Media3's startInForegroundRequired is
    // false. If it does, delete patchAudioControlsService and these tests; if
    // not, update the edits for the new file.
    const source = fs.readFileSync(installedService, 'utf8');
    const result = patchAudioControlsService(source);
    expect(result).not.toBeNull();
    expect(result).toContain('stopForeground(STOP_FOREGROUND_DETACH)');
    expect(result).toContain(`setForegroundServiceTimeoutMs(${PAUSED_AUDIO_TIMEOUT_MS}L)`);
  });

  it('patches both files of an installed expo-audio, and stops a build that no longer fits', () => {
    const nodeModules = fs.mkdtempSync(path.join(os.tmpdir(), 'expo-audio-patch-'));
    try {
      for (const target of [TARGET, SERVICE_TARGET]) {
        fs.mkdirSync(path.dirname(path.join(nodeModules, target)), { recursive: true });
      }
      fs.writeFileSync(path.join(nodeModules, TARGET), ORIGINAL);
      fs.writeFileSync(path.join(nodeModules, SERVICE_TARGET), SERVICE_ORIGINAL);
      const log = jest.spyOn(console, 'log').mockImplementation(() => {});
      try {
        expect(patchInstalledExpoAudio({ nodeModules, pausedTimeoutMs: 60000 }).map(({ status }: { status: string }) => status)).toEqual(['patched', 'patched']);
        expect(fs.readFileSync(path.join(nodeModules, SERVICE_TARGET), 'utf8')).toContain('setForegroundServiceTimeoutMs(60000L)');
        ensureExpoAudioPatched({ nodeModules });
        expect(fs.readFileSync(path.join(nodeModules, SERVICE_TARGET), 'utf8')).toBe(patched);
        expect(patchInstalledExpoAudio({ nodeModules }).map(({ status }: { status: string }) => status)).toEqual(['already', 'already']);
        fs.writeFileSync(path.join(nodeModules, SERVICE_TARGET), 'class AudioControlsService\n');
        expect(() => ensureExpoAudioPatched({ nodeModules })).toThrow(/doesn't fit the installed expo-audio \(unknown/);
      } finally {
        log.mockRestore();
      }
    } finally {
      fs.rmSync(nodeModules, { recursive: true, force: true });
    }
  });
});

describe("the paused notice's timeout in a test build", () => {
  it('is 10 minutes unless a test build asks for less', () => {
    expect(pausedAudioTimeoutMs({})).toBe(PAUSED_AUDIO_TIMEOUT_MS);
    expect(pausedAudioTimeoutMs({ [PAUSED_AUDIO_TIMEOUT_VARIABLE]: '' })).toBe(PAUSED_AUDIO_TIMEOUT_MS);
    expect(pausedAudioTimeoutMs({ [PAUSED_AUDIO_TIMEOUT_VARIABLE]: '60000' })).toBe(60000);
    expect(pausedAudioTimeoutMs({}, { storeBuild: true })).toBe(PAUSED_AUDIO_TIMEOUT_MS);
  });

  it("can't ship: a store build refuses one", () => {
    expect(() => pausedAudioTimeoutMs({ [PAUSED_AUDIO_TIMEOUT_VARIABLE]: '60000' }, { storeBuild: true })).toThrow(/for test builds/);
  });

  it('takes whole milliseconds from a second to Media3 limit of 10 minutes', () => {
    for (const value of ['0', '999', '1.5', 'sixty', '600001', '-60000']) {
      expect(() => pausedAudioTimeoutMs({ [PAUSED_AUDIO_TIMEOUT_VARIABLE]: value })).toThrow(PAUSED_AUDIO_TIMEOUT_VARIABLE);
    }
    expect(pausedAudioTimeoutMs({ [PAUSED_AUDIO_TIMEOUT_VARIABLE]: '1000' })).toBe(1000);
    expect(pausedAudioTimeoutMs({ [PAUSED_AUDIO_TIMEOUT_VARIABLE]: '600000' })).toBe(600000);
  });

  it('is taken only by debug-signed builds', () => {
    const build = fs.readFileSync(path.join(root, 'scripts', 'build-android-native.mjs'), 'utf8');
    expect(build).toContain('pausedTimeoutMs: pausedAudioTimeoutMs(process.env, { storeBuild: !isDebugSigning })');
  });

  it('matches what the design notes say', () => {
    const notes = fs.readFileSync(path.join(root, 'docs', 'UI_UX.md'), 'utf8');
    expect(notes).toContain(`paused controls stay for ${PAUSED_AUDIO_TIMEOUT_MS / 60000} minutes`);
  });
});
