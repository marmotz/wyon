import { describe, expect, it } from 'vitest';
import { autoColor, isStatusColor, STATUS_COLORS } from './status-colors';

describe('status colours', () => {
  it('knows its hues', () => {
    expect(STATUS_COLORS).toContain('orange');
    expect(isStatusColor('green')).toBe(true);
    expect(isStatusColor('#ff0000')).toBe(false);
    expect(isStatusColor(3)).toBe(false);
  });

  it('picks the first unused hue', () => {
    expect(autoColor([])).toBe(STATUS_COLORS[0]);
    expect(autoColor(['orange', 'blue'])).toBe('green');
  });

  it('cycles once every hue is used', () => {
    expect(autoColor([...STATUS_COLORS])).toBe(STATUS_COLORS[0]);
    expect(autoColor([...STATUS_COLORS, 'orange'])).toBe(STATUS_COLORS[1]);
  });
});
