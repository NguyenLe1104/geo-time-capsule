import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { Card, Point } from '@/domain/capsule';
import { pinDiagram } from '@/domain/journal';
import { font, palette } from './ui';

export function PinDiagram({ center, cards }: { center?: Point; cards: Card[] }) {
  const pins = center ? pinDiagram(center, cards) : [];
  return <View style={styles.chart}>
    <Svg width="100%" height={224} viewBox="0 0 320 224" accessible={false}>
      <Circle cx={160} cy={111} r={94} stroke="#9AC6E5" strokeDasharray="4 4" fill="#DDEFFB" />
      <Circle cx={160} cy={111} r={47} stroke="#9AC6E5" fill="#C9E5FA" />
      <Path d="M160 17V205M66 111H254" stroke="#B1D3ED" strokeDasharray="3 3" />
      {pins.map(({ card, x, y }) => <Circle key={card.id} cx={160 + x * 94} cy={111 + y * 94} r={7}
        fill={palette.primary} stroke={palette.white} strokeWidth={2} />)}
      <Circle cx={160} cy={111} r={16} fill={palette.primary} opacity={0.13} />
      <Circle cx={160} cy={111} r={7} fill={palette.coral} stroke={palette.white} strokeWidth={3} />
    </Svg>
    <Text style={styles.north}>Bắc ↑</Text>
    <Text style={styles.radius}>2 km</Text>
  </View>;
}

const styles = StyleSheet.create({
  chart: { borderRadius: 20, backgroundColor: palette.soft },
  north: { position: 'absolute', left: 15, top: 13, fontFamily: font.bold, color: palette.primary },
  radius: { position: 'absolute', right: 15, bottom: 13, fontFamily: font.bold, color: palette.muted },
});
