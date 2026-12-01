import { usePathname } from 'expo-router';
import { type ComponentRef, useLayoutEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';

/**
 * A ref for a tab's own ScrollView, so the tab opens at its top after another
 * tab (#799). It keeps its place after one of its own pages, whose paths start
 * with `tab` too, such as /you/audio-downloads.
 */
export function useTopAfterOtherTabs(tab: string) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const pathname = usePathname();
  const here = pathname === tab || pathname.startsWith(`${tab}/`);
  const left = useRef(false);
  // As it's left, and again as it's opened, in case it couldn't scroll while
  // it was out of sight.
  useLayoutEffect(() => {
    if (here && !left.current) return;
    left.current = !here;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [here]);
  return scrollRef;
}
