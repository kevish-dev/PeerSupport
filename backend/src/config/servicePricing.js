import { rupees, serviceError, toMinor } from './cashfree.js';

// Temporary low-value listings are still normal, paid services.
export function servicePriceRanges() {
  const standard = { min: 50, max: 2000 };
  return (process.env.LOW_VALUE_SERVICES_ENABLED ?? 'true') === 'true'
    ? [{ min: 1, max: 10 }, standard]
    : [standard];
}

export function assertServicePrice(price) {
  const ranges = servicePriceRanges();
  if (!Number.isFinite(price) || rupees(toMinor(price)) !== price ||
      !ranges.some(({ min, max }) => price >= min && price <= max)) {
    const choices = ranges.map(({ min, max }) => `₹${min}–₹${max}`).join(' or ');
    throw serviceError(400, `Enter a price of ${choices} with up to two decimal places.`);
  }
}
