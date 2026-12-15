import React from 'react';
import {
  Banknote,
  Car,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  Home,
  LineChart,
  LucideIcon,
  PawPrint,
  ShoppingBag,
  Tag,
  Utensils,
  Zap,
} from 'lucide-react';

export interface CategoryIconOption {
  value: string;
  label: string;
  Component: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { value: 'utensils', label: 'Alimentação (Talheres)', Component: Utensils },
  { value: 'house', label: 'Moradia (Casa)', Component: Home },
  { value: 'car', label: 'Transporte (Carro)', Component: Car },
  { value: 'gamepad', label: 'Lazer (Controle)', Component: Gamepad2 },
  { value: 'heart-pulse', label: 'Saúde (Coração)', Component: HeartPulse },
  { value: 'graduation-cap', label: 'Educação (Chapéu)', Component: GraduationCap },
  { value: 'money-bill-wave', label: 'Salário (Dinheiro)', Component: Banknote },
  { value: 'chart-line', label: 'Investimentos (Gráfico)', Component: LineChart },
  { value: 'bag-shopping', label: 'Compras (Sacola)', Component: ShoppingBag },
  { value: 'paw', label: 'Pets (Pata)', Component: PawPrint },
  { value: 'bolt', label: 'Contas/Energia (Raio)', Component: Zap },
  { value: 'tag', label: 'Geral (Etiqueta)', Component: Tag },
];

const ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  'fa-utensils': Utensils,
  house: Home,
  'fa-house': Home,
  car: Car,
  'fa-car': Car,
  gamepad: Gamepad2,
  'fa-gamepad': Gamepad2,
  'heart-pulse': HeartPulse,
  'fa-heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap,
  'fa-graduation-cap': GraduationCap,
  'money-bill-wave': Banknote,
  'fa-money-bill-wave': Banknote,
  'chart-line': LineChart,
  'fa-chart-line': LineChart,
  'bag-shopping': ShoppingBag,
  'fa-bag-shopping': ShoppingBag,
  paw: PawPrint,
  'fa-paw': PawPrint,
  bolt: Zap,
  'fa-bolt': Zap,
  tag: Tag,
  'fa-tag': Tag,
};

export function normalizeCategoryIconKey(raw?: string): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return 'tag';
  const stripped = clean.startsWith('fa-') ? clean.slice(3) : clean;
  return ICON_MAP[stripped] ? stripped : 'tag';
}

export const CategoryIcon: React.FC<{ icon?: string; className?: string }> = ({
  icon,
  className = 'w-4 h-4',
}) => {
  const clean = String(icon || '').trim().toLowerCase();
  const IconComp = ICON_MAP[clean] || ICON_MAP[clean.replace(/^fa-/, '')] || Tag;
  return <IconComp className={className} aria-hidden="true" />;
};

export const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="currentColor"
      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
    />
  </svg>
);

export const PixIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
    <path d="M12 2.5L21.5 12L12 21.5L2.5 12L12 2.5Z" />
    <path d="M8.5 9.5L12 13L15.5 9.5" />
    <path d="M8.5 14.5L12 11L15.5 14.5" />
  </svg>
);
