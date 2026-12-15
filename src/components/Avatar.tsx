import { getAvatarColor, getInitials } from '../lib/formatters';

interface AvatarProps {
  name: string;
  seed?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
};

export function Avatar({ name, seed, size = 'sm' }: AvatarProps) {
  const bg = getAvatarColor(seed ?? name);
  return (
    <span
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight text-white select-none`}
      style={{ backgroundColor: bg }}
      title={name}
      aria-label={name}
    >
      {getInitials(name)}
    </span>
  );
}
