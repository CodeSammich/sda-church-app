import { getContentSafeInset } from '@/constants/Layout';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Side padding for a page whose text starts right under the floating header,
 * where a status bar down the side of the screen (iPhone Duo's, #432) would
 * cover the ends of its first lines. `padding` is the page's own side padding,
 * kept as the least. Null on every device with no side safe area, so their
 * layout never changes.
 */
export function useContentSafePadding(padding: number) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const columnScale = useContentColumnScale();
  const left = getContentSafeInset(insets.left, width, columnScale);
  const right = getContentSafeInset(insets.right, width, columnScale);
  return useMemo(
    () =>
      left > 0 || right > 0
        ? {
            paddingLeft: left > 0 ? Math.max(padding, left + 8) : padding,
            paddingRight: right > 0 ? Math.max(padding, right + 8) : padding,
          }
        : null,
    [left, padding, right],
  );
}
