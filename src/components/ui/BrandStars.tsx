import React from 'react';
import { BrandMark, type BrandMarkProps } from './BrandMark';

export type BrandStarsProps = Omit<BrandMarkProps, 'icon'>;

export function BrandStars(props: BrandStarsProps) {
  return <BrandMark icon="stars" {...props} />;
}
