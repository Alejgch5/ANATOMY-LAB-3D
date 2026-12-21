import type { ReactNode } from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

import { FONT, usePalette } from '../theme';

export type TextVariant = 'title' | 'heading' | 'body' | 'muted' | 'small' | 'label';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: 'default' | 'brand' | 'danger' | 'success' | 'warning';
  children?: ReactNode;
}

/** Texto con los tamaños y colores del tema; respeta el tamaño de letra del sistema. */
export function AppText({ variant = 'body', tone = 'default', style, ...props }: AppTextProps) {
  const palette = usePalette();
  const color =
    tone === 'default'
      ? variant === 'muted' || variant === 'small'
        ? palette.fgMuted
        : palette.fg
      : palette[tone];
  return (
    <Text
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      style={[styles[variant], { color }, style]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  title: { fontSize: FONT.xxl, fontWeight: '700', lineHeight: 34 },
  heading: { fontSize: FONT.lg, fontWeight: '700', lineHeight: 24 },
  body: { fontSize: FONT.md, lineHeight: 22 },
  muted: { fontSize: FONT.sm, lineHeight: 20 },
  small: { fontSize: FONT.xs, lineHeight: 16 },
  label: { fontSize: FONT.sm, fontWeight: '600', lineHeight: 20 },
});
