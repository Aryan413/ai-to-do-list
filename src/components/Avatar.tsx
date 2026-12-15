import { getInitials } from '../data/store';

interface AvatarProps {
  name: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
};

export function Avatar({ name, color = '#0B132B', size = 'sm' }: AvatarProps) {
  return (
    <div
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold tracking-tight text-white select-none`}
      style={{ backgroundColor: color }}
      aria-label={name}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}
