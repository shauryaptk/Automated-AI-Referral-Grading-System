import { useCallback, useRef } from 'react';

/**
 * Hook that debounces a callback function by delaying execution until after the specified delay.
 * Useful for search inputs, API calls, and other operations that shouldn't fire on every keystroke.
 */
export function useDebouncedCallback<T extends (...args: any[]) => any>(
  callback: T,
  delay: number
): T {
  const timeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);

  return useCallback(
    ((...args) => {
      // Clear existing timeout if callback is called again before delay expires
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      
      // Set new timeout to execute callback after delay
      timeoutRef.current = setTimeout(() => {
        callback(...args);
      }, delay);
    }) as T,
    [callback, delay]
  );
}