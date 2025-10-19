/**
 * Format ISO date string to readable date-time format (e.g., "Jan 15, 2025, 14:30:45").
 */
const formatDate = (dateString: string): string => {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  };
  return new Date(dateString).toLocaleString('en-US', options);
};

/**
 * Format number with thousand separators (e.g., 1000 -> "1,000").
 */
const formatNumber = (num: number): string => {
  return num.toLocaleString();
};

/**
 * Calculate and format percentage with 2 decimal places.
 */
const formatPercentage = (num: number, total: number): string => {
  if (total === 0) return '0%';
  return `${((num / total) * 100).toFixed(2)}%`;
};

export { formatDate, formatNumber, formatPercentage };