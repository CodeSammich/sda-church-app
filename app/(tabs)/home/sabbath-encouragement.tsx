import SabbathEncouragementScreen from '../explore/sabbath-encouragement';

// The bulletin and the Fellowship page open the reading in the Home stack, so
// Back returns to them; the Library opens the same screen in its own stack.
// The screen sets its own options, as HymnalScreen does.
export default function HomeSabbathEncouragementScreen() {
  return <SabbathEncouragementScreen />;
}
