/**
 * Lets Android's media session hear what the Bible audio player does (#804).
 *
 * expo-audio 58 wraps the player it gives the lock-screen media session in
 * `MetadataInjectingPlayer`, so the session's title and narrator can change
 * without changing the track. The wrapper hands each session listener to
 * `MetadataForwardingListener`, a Kotlin `Player.Listener by listener`. Kotlin
 * doesn't delegate the Java interface's default methods, and every
 * `Player.Listener` method is one, so only the two it overrides reach the
 * session: `onMediaMetadataChanged` and `onEvents`. The session never hears
 * that the next chapter started, that a seek moved the position, or that
 * playback paused or resumed. Android draws the notification's progress bar
 * and play/pause button from what the session last heard.
 *
 * This adds the missing overrides, each passing the call straight on, to the
 * installed expo-audio's source. Expo 58 links a prebuilt copy of the module
 * by default, so `package.json` has Android build expo-audio from source
 * (`expo.autolinking.android.buildFromSource`). Every Android build runs it first
 * (scripts/build-android-native.mjs), and stops if it doesn't fit the
 * installed expo-audio; once applied, it changes nothing.
 * `test/expo-audio-patch.test.ts` fails if it no longer fits. When expo-audio
 * forwards these itself, delete this part.
 *
 * It also lets a paused notice be swiped away (#804). Android won't let anyone
 * dismiss a media notification while its playback service runs in the
 * foreground, and expo-audio 58's `AudioControlsService` never leaves it while
 * paused: its `onUpdateNotification` posts the notice but ignores Media3's
 * `startInForegroundRequired`, which turns false once a paused player's
 * timeout runs out. The patch leaves the foreground then, as Media3's own
 * service does, if the listener paused (not a dead zone or a phone call),
 * keeping the notice and the media session, so the earbuds' Play still reaches
 * the player. It sets the timeout from PAUSED_AUDIO_TIMEOUT_MS,
 * and clears the notice where leaving the foreground stopped clearing it. When
 * expo-audio does this itself, delete this part.
 *
 *   node scripts/patch-expo-audio.cjs
 *
 * A test build can shorten the timeout, for instance to a minute:
 *
 *   ANDROID_PAUSED_AUDIO_TIMEOUT_MS=60000 npm run build:android:apk:debug:intel
 */
const fs = require('node:fs');
const path = require('node:path');

const MARKER = 'Patched by scripts/patch-expo-audio.cjs';

const serviceFile = (name) =>
  path.join('expo-audio', 'android', 'src', 'main', 'java', 'expo', 'modules', 'audio', 'service', name);

const TARGET = serviceFile('MetadataInjectingPlayer.kt');
const SERVICE_TARGET = serviceFile('AudioControlsService.kt');

/**
 * How long a paused player keeps the audio notice in the foreground, where it
 * can't be swiped away: 10 minutes, Media3's own default and its upper limit
 * (`MediaSessionService.DEFAULT_FOREGROUND_SERVICE_TIMEOUT_MS`).
 */
const PAUSED_AUDIO_TIMEOUT_MS = 10 * 60 * 1000;
const PAUSED_AUDIO_TIMEOUT_VARIABLE = 'ANDROID_PAUSED_AUDIO_TIMEOUT_MS';
const MIN_PAUSED_AUDIO_TIMEOUT_MS = 1000;

/**
 * The timeout to build with: PAUSED_AUDIO_TIMEOUT_MS, or a shorter one from
 * ANDROID_PAUSED_AUDIO_TIMEOUT_MS for a test build. A store build refuses one,
 * so a test value can't ship.
 */
const pausedAudioTimeoutMs = (env = process.env, { storeBuild = false } = {}) => {
  const requested = env[PAUSED_AUDIO_TIMEOUT_VARIABLE];
  if (requested === undefined || requested === '') return PAUSED_AUDIO_TIMEOUT_MS;
  if (storeBuild) {
    throw new Error(
      `${PAUSED_AUDIO_TIMEOUT_VARIABLE} is for test builds. Unset it for a store build, ` +
        `which keeps paused audio's notice for ${PAUSED_AUDIO_TIMEOUT_MS / 60000} minutes.`,
    );
  }
  const value = Number(requested);
  if (!Number.isInteger(value) || value < MIN_PAUSED_AUDIO_TIMEOUT_MS || value > PAUSED_AUDIO_TIMEOUT_MS) {
    throw new Error(
      `${PAUSED_AUDIO_TIMEOUT_VARIABLE} must be whole milliseconds from ${MIN_PAUSED_AUDIO_TIMEOUT_MS} ` +
        `to ${PAUSED_AUDIO_TIMEOUT_MS}, Media3's limit. Got: ${requested}`,
    );
  }
  return value;
};

// The end of expo-audio 58's listener: its last override, then the class's
// closing brace. The forwarding methods go between them.
const ANCHOR = `    override fun onEvents(player: Player, events: Player.Events) {
      listener.onEvents(this@MetadataInjectingPlayer, events)
    }
  }`;

const CLASS_HEADER = `  private inner class MetadataForwardingListener(
    private val listener: Player.Listener
  ) : Player.Listener by listener {`;

// Every Player.Listener callback in Media3 1.9.1 other than the two expo-audio
// already overrides, as [signature, call]. Types are written in full, so the
// file needs no new imports; `Metadata` there is expo-audio's own class.
const FORWARDED = [
  ['onTimelineChanged(timeline: androidx.media3.common.Timeline, reason: Int)', 'onTimelineChanged(timeline, reason)'],
  ['onMediaItemTransition(mediaItem: androidx.media3.common.MediaItem?, reason: Int)', 'onMediaItemTransition(mediaItem, reason)'],
  ['onTracksChanged(tracks: androidx.media3.common.Tracks)', 'onTracksChanged(tracks)'],
  ['onPlaylistMetadataChanged(mediaMetadata: MediaMetadata)', 'onPlaylistMetadataChanged(mediaMetadata)'],
  ['onIsLoadingChanged(isLoading: Boolean)', 'onIsLoadingChanged(isLoading)'],
  ['onLoadingChanged(isLoading: Boolean)', 'onLoadingChanged(isLoading)'],
  ['onAvailableCommandsChanged(availableCommands: Player.Commands)', 'onAvailableCommandsChanged(availableCommands)'],
  ['onTrackSelectionParametersChanged(parameters: androidx.media3.common.TrackSelectionParameters)', 'onTrackSelectionParametersChanged(parameters)'],
  ['onPlayerStateChanged(playWhenReady: Boolean, playbackState: Int)', 'onPlayerStateChanged(playWhenReady, playbackState)'],
  ['onPlaybackStateChanged(playbackState: Int)', 'onPlaybackStateChanged(playbackState)'],
  ['onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int)', 'onPlayWhenReadyChanged(playWhenReady, reason)'],
  ['onPlaybackSuppressionReasonChanged(playbackSuppressionReason: Int)', 'onPlaybackSuppressionReasonChanged(playbackSuppressionReason)'],
  ['onIsPlayingChanged(isPlaying: Boolean)', 'onIsPlayingChanged(isPlaying)'],
  ['onRepeatModeChanged(repeatMode: Int)', 'onRepeatModeChanged(repeatMode)'],
  ['onShuffleModeEnabledChanged(shuffleModeEnabled: Boolean)', 'onShuffleModeEnabledChanged(shuffleModeEnabled)'],
  ['onPlayerError(error: androidx.media3.common.PlaybackException)', 'onPlayerError(error)'],
  ['onPlayerErrorChanged(error: androidx.media3.common.PlaybackException?)', 'onPlayerErrorChanged(error)'],
  ['onPositionDiscontinuity(reason: Int)', 'onPositionDiscontinuity(reason)'],
  ['onPositionDiscontinuity(oldPosition: Player.PositionInfo, newPosition: Player.PositionInfo, reason: Int)', 'onPositionDiscontinuity(oldPosition, newPosition, reason)'],
  ['onPlaybackParametersChanged(playbackParameters: androidx.media3.common.PlaybackParameters)', 'onPlaybackParametersChanged(playbackParameters)'],
  ['onSeekBackIncrementChanged(seekBackIncrementMs: Long)', 'onSeekBackIncrementChanged(seekBackIncrementMs)'],
  ['onSeekForwardIncrementChanged(seekForwardIncrementMs: Long)', 'onSeekForwardIncrementChanged(seekForwardIncrementMs)'],
  ['onMaxSeekToPreviousPositionChanged(maxSeekToPreviousPositionMs: Long)', 'onMaxSeekToPreviousPositionChanged(maxSeekToPreviousPositionMs)'],
  ['onAudioSessionIdChanged(audioSessionId: Int)', 'onAudioSessionIdChanged(audioSessionId)'],
  ['onAudioAttributesChanged(audioAttributes: androidx.media3.common.AudioAttributes)', 'onAudioAttributesChanged(audioAttributes)'],
  ['onVolumeChanged(volume: Float)', 'onVolumeChanged(volume)'],
  ['onSkipSilenceEnabledChanged(skipSilenceEnabled: Boolean)', 'onSkipSilenceEnabledChanged(skipSilenceEnabled)'],
  ['onDeviceInfoChanged(deviceInfo: androidx.media3.common.DeviceInfo)', 'onDeviceInfoChanged(deviceInfo)'],
  ['onDeviceVolumeChanged(volume: Int, muted: Boolean)', 'onDeviceVolumeChanged(volume, muted)'],
  ['onVideoSizeChanged(videoSize: androidx.media3.common.VideoSize)', 'onVideoSizeChanged(videoSize)'],
  ['onSurfaceSizeChanged(width: Int, height: Int)', 'onSurfaceSizeChanged(width, height)'],
  ['onRenderedFirstFrame()', 'onRenderedFirstFrame()'],
  ['onCues(cues: List<androidx.media3.common.text.Cue>)', 'onCues(cues)'],
  ['onCues(cueGroup: androidx.media3.common.text.CueGroup)', 'onCues(cueGroup)'],
  ['onMetadata(metadata: androidx.media3.common.Metadata)', 'onMetadata(metadata)'],
];

const forwardingMethods = () => [
  '',
  `    // ${MARKER} (#804): Kotlin's \`by listener\` doesn't delegate`,
  "    // Player.Listener's default methods, so each one is passed on here.",
  ...FORWARDED.map(([signature, call]) => `    override fun ${signature} = listener.${call}`),
].join('\n');

/**
 * Returns `source` with the forwarding methods added, the same text if they
 * are already there, or null if it isn't the listener this patch knows.
 */
const patchMetadataInjectingPlayer = (source) => {
  if (source.includes(MARKER)) return source;
  const header = source.indexOf(CLASS_HEADER);
  const anchor = source.indexOf(ANCHOR, header);
  if (header < 0 || anchor < 0) return null;
  const end = anchor + ANCHOR.length - '\n  }'.length;
  const suppress = '  @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")\n';
  return (
    source.slice(0, header) +
    suppress +
    source.slice(header, end) +
    '\n' +
    forwardingMethods() +
    source.slice(end)
  );
};

const TIMEOUT_CALL = /setForegroundServiceTimeoutMs\(\d+L\)/;

// expo-audio 58.0.12's AudioControlsService, as [what's there, what it becomes].
// Each must be found exactly once.
const serviceEdits = (timeoutMs) => [
  [
    `  override fun onCreate() {
    super.onCreate()
`,
    `  override fun onCreate() {
    super.onCreate()
    // ${MARKER} (#804): how long a paused player keeps the
    // service in the foreground, where its notice can't be swiped away.
    setForegroundServiceTimeoutMs(${timeoutMs}L)
`,
  ],
  [
    `  override fun onUpdateNotification(session: MediaSession, startInForegroundRequired: Boolean) {
    postOrStartForegroundNotification(startInForegroundRequired)
  }
`,
    `  override fun onUpdateNotification(session: MediaSession, startInForegroundRequired: Boolean) {
    postOrStartForegroundNotification(startInForegroundRequired)
    // ${MARKER} (#804): Media3 stops asking for the foreground
    // once a paused player's timeout runs out. Leave it then, as Media3's own service
    // does, so the notice can be swiped away. The media session stays, so the earbuds'
    // Play still reaches the player, and playing comes back to the foreground.
    if (!startInForegroundRequired) {
      appContext?.let {
        it.mainQueue.launch { leaveForegroundIfPaused(session) }
      } ?: leaveForegroundIfPaused(session)
    }
  }

  private fun leaveForegroundIfPaused(session: MediaSession) {
    val playable = currentPlayable ?: return
    // Only once the listener has paused. A player waiting out a dead zone or an error
    // still wants to play, and one a call paused (isPaused) plays again after it: both
    // keep the foreground they'll need to. A replaced session's last update isn't a pause.
    val listenerPaused = !playable.player.playWhenReady && !playable.isPaused
    if (session == mediaSession && isSessionAdded(session) && listenerPaused) {
      stopForeground(STOP_FOREGROUND_DETACH)
    }
  }
`,
  ],
  [
    `    playable?.assignBasicMediaSession()
    currentPlayable = null
    stopForeground(STOP_FOREGROUND_REMOVE)
`,
    `    playable?.assignBasicMediaSession()
    // ${MARKER} (#804): a notice left after leaving the
    // foreground isn't the service's, so stopForeground no longer removes it.
    hideNotification()
    currentPlayable = null
    stopForeground(STOP_FOREGROUND_REMOVE)
`,
  ],
  [
    `  override fun onDestroy() {
    super.onDestroy()
`,
    `  // ${MARKER} (#804): closing the app from the recent apps
  // screen, or the service ending, takes a paused notice with it, as it did when the
  // service never left the foreground.
  override fun onTaskRemoved(rootIntent: Intent?) {
    super.onTaskRemoved(rootIntent)
    // Queued behind the updates super just made, which can leave the foreground first.
    appContext?.let {
      it.mainQueue.launch { hideNotificationUnlessPlaying() }
    } ?: hideNotificationUnlessPlaying()
  }

  private fun hideNotificationUnlessPlaying() {
    if (currentPlayable?.player?.isPlaying != true) hideNotification()
  }

  override fun onDestroy() {
    super.onDestroy()
    hideNotification()
`,
  ],
];

/**
 * Returns `source` with the paused-notice edits made, with the timeout updated
 * if they are already there, or null if it isn't the service this patch knows.
 */
const patchAudioControlsService = (source, timeoutMs = PAUSED_AUDIO_TIMEOUT_MS) => {
  if (source.includes(MARKER)) {
    return TIMEOUT_CALL.test(source)
      ? source.replace(TIMEOUT_CALL, `setForegroundServiceTimeoutMs(${timeoutMs}L)`)
      : null;
  }
  let patched = source;
  for (const [original, replacement] of serviceEdits(timeoutMs)) {
    if (patched.split(original).length !== 2) return null;
    patched = patched.replace(original, () => replacement);
  }
  return patched;
};

const defaultNodeModules = path.join(__dirname, '..', 'node_modules');

const patchFile = (file, patch) => {
  if (!fs.existsSync(file)) return { status: 'missing', file };
  const source = fs.readFileSync(file, 'utf8');
  const patched = patch(source);
  if (patched === null) return { status: 'unknown', file };
  if (patched === source) return { status: 'already', file };
  fs.writeFileSync(file, patched);
  return { status: 'patched', file };
};

/** Patches the installed expo-audio. Returns what it did to each file. */
const patchInstalledExpoAudio = ({
  nodeModules = defaultNodeModules,
  pausedTimeoutMs = PAUSED_AUDIO_TIMEOUT_MS,
} = {}) => [
  patchFile(path.join(nodeModules, TARGET), patchMetadataInjectingPlayer),
  patchFile(path.join(nodeModules, SERVICE_TARGET), (source) => patchAudioControlsService(source, pausedTimeoutMs)),
];

/** Patches the installed expo-audio, or throws if it can't. */
const ensureExpoAudioPatched = (options = {}) => {
  for (const { status, file } of patchInstalledExpoAudio(options)) {
    if (status === 'patched') {
      console.log(`Patched expo-audio's media session for the notification: ${file}`);
    } else if (status !== 'already') {
      throw new Error(
        `scripts/patch-expo-audio.cjs doesn't fit the installed expo-audio (${status}: ${file}). ` +
          "Without it, Android's media notification doesn't follow chapter changes, and a paused one " +
          "can't be swiped away (#804). See the script for what to check.",
      );
    }
  }
  const timeoutMs = options.pausedTimeoutMs ?? PAUSED_AUDIO_TIMEOUT_MS;
  if (timeoutMs !== PAUSED_AUDIO_TIMEOUT_MS) {
    console.log(`Test build: paused audio's notice can be swiped away after ${timeoutMs} ms.`);
  }
};

if (require.main === module) {
  ensureExpoAudioPatched({ pausedTimeoutMs: pausedAudioTimeoutMs() });
}

module.exports = {
  MARKER,
  FORWARDED,
  TARGET,
  SERVICE_TARGET,
  PAUSED_AUDIO_TIMEOUT_MS,
  PAUSED_AUDIO_TIMEOUT_VARIABLE,
  pausedAudioTimeoutMs,
  patchMetadataInjectingPlayer,
  patchAudioControlsService,
  patchInstalledExpoAudio,
  ensureExpoAudioPatched,
};
