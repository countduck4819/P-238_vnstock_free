import { PriceAlertDirection } from 'src/shared';
import { isAlertReached } from './price-alerts.service';

describe('isAlertReached', () => {
  const { ABOVE, BELOW } = PriceAlertDirection;

  it.each([
    [ABOVE, 100, 99.95, false],
    [ABOVE, 100, 100, true],
    [ABOVE, 100, 100.05, true],
    [BELOW, 100, 100.05, false],
    [BELOW, 100, 100, true],
    [BELOW, 100, 99.95, true],
  ])('%s %d at %d -> %s', (direction, target, price, expected) => {
    expect(isAlertReached(direction, target, price)).toBe(expected);
  });
});
