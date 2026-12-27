/**
 * Format a number as Vietnamese Dong (VND) currency.
 * Vietnamese locale (vi-VN) is used as the default.
 * VND typically has no decimal places, so maximumFractionDigits: 0.
 *
 * Usage: formatCurrency(1234567) => "1.234.567 ₫" or "1.234.567 ₫" in browser
 * For display purposes, the native vi-VN Intl formatting produces Vietnamese patterns.
 */
export const formatCurrency = (val: number): string => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(val);
};

export default formatCurrency;