import {
  Briefcase,
  Building2,
  Car,
  Circle,
  CircleEllipsis,
  Dumbbell,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  PiggyBank,
  Plane,
  Receipt,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  Utensils,
  Wifi,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/cn'

/** Mirrors CATEGORY_ICON_OPTIONS in packages/shared. */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  'shopping-bag': ShoppingBag,
  car: Car,
  receipt: Receipt,
  film: Film,
  'heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap,
  plane: Plane,
  house: House,
  wifi: Wifi,
  phone: Smartphone,
  dumbbell: Dumbbell,
  briefcase: Briefcase,
  laptop: Laptop,
  'building-2': Building2,
  'trending-up': TrendingUp,
  gift: Gift,
  'piggy-bank': PiggyBank,
  'circle-ellipsis': CircleEllipsis,
}

interface CategoryIconProps {
  name: string | null | undefined
  className?: string
  color?: string | null
}

export function CategoryIcon({ name, className, color }: CategoryIconProps) {
  const Icon = (name ? CATEGORY_ICONS[name] : undefined) ?? Circle
  return (
    <Icon
      className={cn('size-4', className)}
      style={color ? { color } : undefined}
      aria-hidden="true"
    />
  )
}
