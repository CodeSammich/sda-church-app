// Scratch only (#888): holds back the size Android's sheet sends React Native.
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '..', 'node_modules', 'react-native-screens', 'android', 'src', 'main', 'java',
  'com', 'swmansion', 'rnscreens', 'gamma', 'modals', 'formsheet', 'FormSheetHost.kt');
const source = fs.readFileSync(file, 'utf8');
const anchor = `        shadowStateProxy.updateStateIfNeeded(
            density = resources.displayMetrics.density,
            frameWidth = width,
            frameHeight = height,
        )
        flushPendingStateUpdates()
`;
if (source.split(anchor).length !== 2) throw new Error('FormSheetHost.kt has changed');
fs.writeFileSync(file, source.replace(anchor, `        android.util.Log.i("ReactNativeJS", "T900 native size known: " + width + "x" + height + " px, held back 30000 ms")
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
            android.util.Log.i("ReactNativeJS", "T900 native size sent: " + width + "x" + height + " px")
            shadowStateProxy.updateStateIfNeeded(
                density = resources.displayMetrics.density,
                frameWidth = width,
                frameHeight = height,
            )
            flushPendingStateUpdates()
        }, 30000L)
`));
console.log('The sheet\'s size is held back 30000 ms');
