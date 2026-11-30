import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme';
import { saloMark } from '@/theme/salo-mark';

export function SaloMark({ size, color = colors.ink }: { size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox={saloMark.viewBox} aria-hidden>
      {saloMark.paths.map((path) => <Path key={path} d={path} fill={color} />)}
    </Svg>
  );
}
