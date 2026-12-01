import { ContrastStep } from '@/components/ContrastChoice';
import { SetupAction } from '@/components/SetupAction';
import { getSetupWords, SetupScreen } from '@/components/SetupScreen';
import { WhatsNewFeatures } from '@/components/WhatsNewFeatures';
import { LanguageContext } from '@/constants/LanguageContext';
import { ThemeContext } from '@/constants/Themes';
import { getWhatsNewSteps } from '@/constants/WhatsNew';
import { isKeyScreensBuild, SCREENSHOT_WHATS_NEW_STEP_KEY } from '@/services/ScreenshotRoute';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useContext, useEffect, useState } from 'react';

/**
 * "What's new" (#669), once, for members who set up an earlier version. It
 * ends with this version's features (WhatsNewFeatures). Members who haven't
 * seen 1.7.0's are first asked the contrast question setup asks, for light mode
 * and then dark mode, each with its two pictures. It's setup's own full screen
 * and contrast steps (#708), not a popup, so both pictures and the buttons
 * show without a scroll, where a popup's height limit hid Standard. As in
 * setup, a tap on a picture only chooses it, and Next goes on. The last page
 * has Done, and every page but the first has Back. High contrast starts chosen: when a tap on a picture went on,
 * a tap on the one already chosen seemed to do nothing. Each button saves the
 * choice shown, so high contrast kept is saved. It asks questions, so it has
 * no X and can't be dismissed.
 */
export function WhatsNewDialog({
  onDone,
  seen,
}: Readonly<{
  onDone: () => void;
  /** The newest "What's new" the member has seen, if any. */
  seen: string | null;
}>) {
  const { language } = useContext(LanguageContext);
  const { contrastModes, setContrastMode } = useContext(ThemeContext);
  const words = getSetupWords(language);
  const steps = getWhatsNewSteps(seen);
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;

  // A key-screens build can open the second question, since the capture
  // can't press the first.
  useEffect(() => {
    if (!isKeyScreensBuild()) return;
    void AsyncStorage.getItem(SCREENSHOT_WHATS_NEW_STEP_KEY).then((saved) => {
      if (saved === 'dark') setIndex(Math.max(0, getWhatsNewSteps(seen).indexOf('dark')));
    });
  }, [seen]);

  return (
    <SetupScreen
      scrollKey={step}
      step={index}
      steps={steps.length}
      actions={
        <>
          {index > 0 && (
            <SetupAction
              kind="outlined"
              label={words.back}
              onPress={() => setIndex(index - 1)}
              placement="fill"
            />
          )}
          <SetupAction
            label={last ? words.done : words.next}
            onPress={() => {
              if (step !== 'features') void setContrastMode(step, contrastModes[step]);
              if (last) onDone();
              else setIndex(index + 1);
            }}
            placement="fill"
          />
        </>
      }
    >
      {step === 'features' ? (
        <WhatsNewFeatures language={language} />
      ) : (
        <ContrastStep
          key={step}
          kind={step}
          language={language}
          onChoose={(mode) => void setContrastMode(step, mode)}
          value={contrastModes[step]}
        />
      )}
    </SetupScreen>
  );
}
