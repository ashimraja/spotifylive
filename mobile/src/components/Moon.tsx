import Svg, { Circle, Path } from 'react-native-svg';
import { moonPath } from '../lib/moon';

export function Moon(props: { phase: number; size: number; lit: string; shade: string; outlined?: boolean }) {
  const { phase, size, lit, shade, outlined } = props;
  const r = size / 2;
  return (
    <Svg width={size} height={size}>
      <Circle cx={r} cy={r} r={r} fill={shade} />
      <Path d={moonPath(phase, r)} fill={lit} />
      {outlined && <Circle cx={r} cy={r} r={r - 0.75} stroke={lit} strokeWidth={1.5} fill="none" />}
    </Svg>
  );
}
