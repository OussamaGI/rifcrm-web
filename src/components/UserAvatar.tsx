import { Avatar, type AvatarProps } from '@mui/material';

const COLORS = ['#1f5eff', '#7c3aed', '#0d9488', '#c2410c', '#be123c', '#4d7c0f', '#0369a1'];

export function UserAvatar({ user, size = 36, ...rest }: { user: { firstName: string; lastName: string; avatarUrl?: string | null; id?: string }; size?: number } & AvatarProps) {
  const initials = `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase();
  const seed = [...(user.id ?? initials)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <Avatar
      src={user.avatarUrl ?? undefined}
      alt={`${user.firstName} ${user.lastName}`}
      sx={{ width: size, height: size, fontSize: size * 0.4, bgcolor: COLORS[seed % COLORS.length] }}
      {...rest}
    >
      {initials}
    </Avatar>
  );
}
