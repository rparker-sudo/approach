import AsyncStorage from '@react-native-async-storage/async-storage';
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, View, type ViewStyle } from 'react-native';
import { FLAGS } from '../lib/flags';
import { MOTION } from '../lib/motion';
import { colors } from '../lib/theme';

/**
 * 2.5.0 F71 web fallback (spec D5): Reanimated grew the web JS by 29%, over the 25% line, so web uses CSS only.
 * E1, E2, E4, E7 and E8 are CSS; E3, E5 and E6 are instant. Native uses fx.tsx with the full set.
 * Same exports as fx.tsx. Never used under src/app/board/.
 */
const on = FLAGS.uiRedesign250;
const ease = `cubic-bezier(${MOTION.easing.join(',')})`;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// RN-web passes these CSS props through; RN's types don't list them.
const css = (s: Record<string, unknown>) => s as ViewStyle;

/** E1: scale 0.98 (opacity only under reduced motion) and opacity 0.85 while pressed, 100 ms. */
export function PressFx({ style, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (!on) return <Pressable {...rest} style={style}>{children}</Pressable>;
  const still = reducedMotion();
  return (
    <Pressable
      {...rest}
      style={({ pressed }) => [
        style,
        css({ transitionProperty: 'transform, opacity', transitionDuration: `${MOTION.press}ms`, transitionTimingFunction: ease }),
        pressed ? { opacity: MOTION.pressOpacity, transform: still ? [] : [{ scale: MOTION.pressScale }] } : null,
      ]}
    >
      {children}
    </Pressable>
  );
}

/** E3 is instant on web. */
export function Ticker({ value, render }: { value: number; render: (n: number) => ReactNode }) {
  return <>{render(value)}</>;
}

/** E4: shown after 300 ms; one 1.4 s sweep; static under reduced motion. */
export function Skeleton({ height = 72, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), MOTION.skeletonDelay);
    return () => clearTimeout(t);
  }, []);
  if (!show) return <View style={[{ height }, style]} />;
  return (
    <View style={[{ height, borderRadius: 12, backgroundColor: colors.raised, overflow: 'hidden' }, style]}>
      {on && !reducedMotion() ? (
        <View
          pointerEvents="none"
          style={css({
            position: 'absolute', top: 0, bottom: 0, left: 0, width: '100%', backgroundColor: colors.card, opacity: 0.35,
            animationKeyframes: [{ from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(100%)' } }],
            animationDuration: `${MOTION.shimmer}ms`, animationTimingFunction: 'linear', animationIterationCount: 1, animationFillMode: 'forwards',
          })}
        />
      ) : null}
    </View>
  );
}

/** E5 is off on web (instant). Keeps the once-a-day record so native and web agree. */
export function Beam({ day, play: can = true, children, style }: { day: string; play?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  useEffect(() => {
    if (on && can) AsyncStorage.setItem('approach/beam-day/v1', day).catch(() => {});
  }, [day, can]);
  return <View style={style}>{children}</View>;
}

/** E6 on web: the ring updates with the clock, no easing. */
export function RestRing({ fraction, size = 72, children }: { fraction: number; size?: number; children: ReactNode }) {
  const n = 60;
  const lit = Math.round(Math.max(0, Math.min(1, fraction)) * n);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: n }, (_, i) => (
        <View
          key={i}
          style={{ position: 'absolute', width: 3, height: size / 2, top: 0, left: size / 2 - 1.5, transform: [{ translateY: size / 4 }, { rotate: `${(i * 360) / n}deg` }, { translateY: -size / 4 }] }}
        >
          <View style={{ width: 3, height: 6, borderRadius: 1.5, backgroundColor: i < lit ? colors.ink : colors.line }} />
        </View>
      ))}
      {children}
    </View>
  );
}

/** E7: the check fades and grows in over 160 ms. */
export function CheckDraw({ done, children }: { done: boolean; children: ReactNode }) {
  if (!done) return null;
  if (!on || reducedMotion()) return <>{children}</>;
  return (
    <View
      style={css({
        animationKeyframes: [{ from: { opacity: 0, transform: 'scale(0.6)' }, to: { opacity: 1, transform: 'scale(1)' } }],
        animationDuration: `${MOTION.check}ms`, animationTimingFunction: ease, animationFillMode: 'both',
      })}
    >
      {children}
    </View>
  );
}

const seenTabs = new Set<string>();
/** E8: CSS fade and 8 px rise, 30 ms apart, 6 items at most, first open of a tab per session. */
export function StaggerIn({ tab, index, children }: { tab: string; index: number; children: ReactNode }) {
  const [first] = useState(() => !seenTabs.has(tab));
  useEffect(() => {
    seenTabs.add(tab);
  }, [tab]);
  if (!on || !first || index >= MOTION.stagger.max || reducedMotion()) return <>{children}</>;
  return (
    <View
      style={css({
        animationKeyframes: [{ from: { opacity: 0, transform: `translateY(${MOTION.stagger.rise}px)` }, to: { opacity: 1, transform: 'translateY(0)' } }],
        animationDuration: `${MOTION.enter}ms`, animationDelay: `${index * MOTION.stagger.gap}ms`, animationTimingFunction: ease, animationFillMode: 'both',
      })}
    >
      {children}
    </View>
  );
}
