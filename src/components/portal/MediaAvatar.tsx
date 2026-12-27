import { useEffect, useState } from 'react';
import { isRenderableImageSrc } from '../../utils/imageUpload';

export function SchoolLogoImage({
  src,
  schoolName,
  size = 'md',
  className = '',
}: {
  src?: string;
  schoolName: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const dims =
    size === 'sm'
      ? 'h-9 w-9 text-[15px]'
      : size === 'lg'
        ? 'h-16 w-16 text-[26px]'
        : 'h-12 w-12 text-[22px]';

  const valid = isRenderableImageSrc(src) && !failed;
  const fallbackChar = (schoolName || 'এ').trim().slice(0, 1) || 'এ';

  if (valid) {
    return (
      <div
        className={`flex ${dims} shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#DCE5DF] bg-white p-0.5 ${className}`}
      >
        <img
          src={src!.trim()}
          alt={`${schoolName || 'প্রতিষ্ঠানের'} লোগো`}
          onError={() => setFailed(true)}
          className="h-full w-full rounded-[10px] object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex ${dims} shrink-0 items-center justify-center rounded-xl bg-[#064526] font-display font-extrabold text-white ${className}`}
      aria-label={`${schoolName || 'প্রতিষ্ঠানের'} প্রতীক`}
    >
      {fallbackChar}
    </div>
  );
}

export function UserAvatarPhoto({
  src,
  name,
  size = 'md',
  tone = 'emerald',
  className = '',
}: {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'emerald' | 'mint';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const dims =
    size === 'xs'
      ? 'h-8 w-8 text-[11px] rounded-lg'
      : size === 'sm'
        ? 'h-10 w-10 text-[13px] rounded-xl'
        : size === 'lg'
          ? 'h-16 w-16 text-[22px] rounded-2xl'
          : 'h-14 w-14 text-[20px] rounded-2xl';

  const toneCls =
    tone === 'mint'
      ? 'bg-[#E1F3E7] text-[#064526]'
      : 'bg-[#064526] text-white';

  const valid = isRenderableImageSrc(src) && !failed;
  const initials = (name || 'ব').trim().slice(0, 2) || 'ব';

  if (valid) {
    return (
      <img
        src={src!.trim()}
        alt={name}
        onError={() => setFailed(true)}
        className={`${dims} shrink-0 border border-[#DCE5DF] bg-white object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex ${dims} shrink-0 items-center justify-center font-display font-bold ${toneCls} ${className}`}
      aria-label={name}
    >
      {initials}
    </div>
  );
}
