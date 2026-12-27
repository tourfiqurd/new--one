import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleButtonProps {
  variant?: 'default' | 'glass' | 'compact';
  showLabel?: boolean;
  className?: string;
}

export function ThemeToggleButton({
  variant = 'default',
  showLabel = false,
  className = '',
}: ThemeToggleButtonProps) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন';

  const variantClass =
    variant === 'glass'
      ? 'border border-white/25 bg-white/12 text-white backdrop-blur-md hover:bg-white/22'
      : variant === 'compact'
        ? 'border border-[#CFE0D6] bg-white text-[#064526] hover:bg-[#EDF8F1] dark:border-[#244234] dark:bg-[#13241D] dark:text-[#A7E6C1] dark:hover:bg-[#1B3429]'
        : 'border border-[#DCE5DF] bg-white text-[#1B2B25] hover:bg-[#EDF7F0] hover:text-[#064526] dark:border-[#254033] dark:bg-[#13241D] dark:text-[#DCEBE2] dark:hover:bg-[#1C3328] dark:hover:text-[#7CE0A8]';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      data-testid="theme-toggle-btn"
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118248] ${
        showLabel ? 'h-9 px-3 text-[13px] font-semibold' : 'h-9 w-9'
      } ${variantClass} ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 shrink-0" strokeWidth={2.2} />
      ) : (
        <Moon className="h-4 w-4 shrink-0" strokeWidth={2.2} />
      )}
      {showLabel && <span className="whitespace-nowrap">{isDark ? 'লাইট' : 'ডার্ক'}</span>}
    </button>
  );
}
