import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** The gap between the cards, across and down. */
export const GRID_MENU_CARD_GAP = 8;

/**
 * Cards two a row, at every text size and in every window (#387).
 *
 * Each pair has a row of its own, with no wrapping, so no more than two cards
 * can ever share one. Until 2.1.1 all six sat in one wrapping row, each 47.5%
 * wide by `flexBasis`, and Home could turn into six thin columns that stayed
 * until the app restarted (#1011). Yoga, React Native's layout engine, works a
 * percentage `flexBasis` out once and keeps it (computeFlexBasisForChild in
 * CalculateLayout.cpp), and React Native doesn't clear it when the row's width
 * or the text size changes. Laid out once while Home was narrow, or had no
 * width yet, the cards kept that width, so all six fit on one row.
 *
 * So a cell's share of its row is a `width`, which Yoga works out again at
 * each layout. test/percentage-flex-basis.test.ts keeps percentage flexBasis
 * out of the app, and the home-card-sweep key screen lays these cards out on a
 * phone at every text size, after starting them at widths like those.
 */
export function GridMenuCardGrid({ children }: Readonly<{ children: ReactNode }>) {
  const cards = Children.toArray(children);
  const rows = cards.flatMap((_, index) => (index % 2 === 0 ? [cards.slice(index, index + 2)] : []));
  return (
    <View style={styles.grid} testID="grid-menu-card-grid">
      {rows.map((row, index) => (
        <View key={index} style={styles.row} testID="grid-menu-card-row">
          {row.map((card, column) => (
            <View key={column} style={styles.cell}>
              {card}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: GRID_MENU_CARD_GAP,
    marginBottom: GRID_MENU_CARD_GAP,
  },
  row: {
    alignItems: 'stretch',
    flexDirection: 'row',
    gap: GRID_MENU_CARD_GAP,
  },
  // Half the row each, less half the gap: both give up the same for it.
  cell: {
    flexShrink: 1,
    minWidth: 0,
    width: '50%',
  },
});
