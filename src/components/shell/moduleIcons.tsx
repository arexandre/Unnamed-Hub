import React from 'react';
import {
  BookOpen,
  CheckSquare,
  Dumbbell,
  Home,
  Layers,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { ModuleId } from '@/core/types';

export function ModuleIcon({
  id,
  size = 18,
}: {
  id: ModuleId;
  size?: number;
}) {
  const props = { size, strokeWidth: 1.75, 'aria-hidden': true as const };
  switch (id) {
    case 'companero':
      return <Utensils {...props} />;
    case 'academia':
      return <Dumbbell {...props} />;
    case 'leitura':
      return <BookOpen {...props} />;
    case 'avenca':
      return <CheckSquare {...props} />;
    case 'inara':
      return <Home {...props} />;
    case 'layers':
      return <Layers {...props} />;
    case 'financas':
      return <Wallet {...props} />;
  }
}
