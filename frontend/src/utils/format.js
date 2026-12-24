const numberFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 20 });
const longDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});

export const formatNumber = (value) => numberFormatter.format(value);
export const formatToday = () => longDateFormatter.format(new Date());
// Kỳ thu dạng YYYY-MM theo giờ địa phương.
export const currentPeriod = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
export function previousPeriod(period) {
  const [year, month] = period.split('-').map(Number);
  return currentPeriod(new Date(year, month - 2, 1));
}
export const formatBirthDate = (value) => value.split('-').reverse().join('/');

export function searchText(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('đ', 'd');
}
