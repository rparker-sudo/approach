import AsyncStorage from '@react-native-async-storage/async-storage';
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { FLAGS } from '../lib/flags';
import { MOTION } from '../lib/motion';
import { colors } from '../lib/theme';

/**
 * 2.5.0 F71 effects E1–E8 (brand guide §6). Every component here renders plain, unanimated content when
 * `uiRedesign250` is off, so no Reanimated component mounts (spec D5). Reduced motion shows each final state.
 * Never used under src/app/board/.
 */
const ease = Easing.bezier(...MOTION.easing);
const on = FLAGS.uiRedesign250;

/** E1 press feedback: scale 0.98 and opacity 0.85 while pressed, 100 ms; no layout shift. */
export function PressFx({ style, children, disabled, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (!on) return <Pressable {...rest} disabled={disabled} style={style}>{children}</Pressable>;
  return <PressAnimated {...rest} disabled={disabled} style={style}>{children}</PressAnimated>;
}
function PressAnimated({ style, children, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  const a = useAnimatedStyle(() => ({
    opacity: 1 - p.value * (1 - MOTION.pressOpacity),
    transform: [{ scale: reduced ? 1 : 1 - p.value * (1 - MOTION.pressScale) }],
  }));
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        p.value = withTiming(1, { duration: MOTION.press, easing: ease });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        p.value = reduced ? withTiming(0, { duration: MOTION.press }) : withSpring(0, MOTION.spring);
        onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, a]}>{children}</Animated.View>
    </Pressable>
  );
}

/** E3 number ticker: rolls from the last shown value to `value` in 450 ms. Never for countdowns or input fields. */
export function Ticker({ value, render }: { value: number; render: (n: number) => ReactNode }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(on && !reduced ? 0 : value);
  useEffect(() => {
    if (!on || reduced) {
      const t = setTimeout(() => setShown(value), 0);
      return () => clearTimeout(t);
    }
    let raf = 0;
    const from = shown;
    const t0 = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / MOTION.ticker);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(from + (value - from) * e));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduced]);
  return <>{render(on ? shown : value)}</>;
}

/** E4 skeleton: shows only after 300 ms of waiting; one 1.4 s sweep; static under reduced motion. */
export function Skeleton({ height = 72, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), MOTION.skeletonDelay);
    return () => clearTimeout(t);
  }, []);
  if (!show) return <View style={[{ height }, style]} />;
  const block = [{ height, borderRadius: 12, backgroundColor: colors.raised, overflow: 'hidden' as const }, style];
  if (!on) return <View style={block} />;
  return (
    <View style={block}>
      <Sweep />
    </View>
  );
}
function Sweep() {
  const reduced = useReducedMotion();
  const x = useSharedValue(-1);
  useEffect(() => {
    if (!reduced) x.value = withTiming(1, { duration: MOTION.shimmer, easing: Easing.linear });
  }, [reduced, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: `${x.value * 100}%` }], opacity: reduced ? 0 : 0.35 }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '100%', backgroundColor: colors.card }, a]} />;
}

/** E5 border beam: a one-shot light sweep around the Today Start card, first appearance each day. */
export function Beam({ day, play: can = true, children, style }: { day: string; play?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!on || !can) return;
    let alive = true;
    const key = 'approach/beam-day/v1';
    AsyncStorage.getItem(key)
      .then((v) => {
        if (!alive || v === day) return;
        setPlay(true);
        AsyncStorage.setItem(key, day).catch(() => {});
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [day, can]);
  if (!play) return <View style={style}>{children}</View>;
  // The sweep sits behind the card; the card's solid fill covers all but a 1.5 px rim (margin cancels the padding).
  return (
    <View style={[style, { margin: -1.5, padding: 1.5 }]}>
      <BeamSweep />
      {children}
    </View>
  );
}
function BeamSweep() {
  const reduced = useReducedMotion();
  const k = useSharedValue(0);
  useEffect(() => {
    if (!reduced) k.value = withSequence(withTiming(1, { duration: MOTION.beam, easing: ease }), withTiming(2, { duration: 200 }));
  }, [reduced, k]);
  const a = useAnimatedStyle(() => ({ opacity: k.value <= 0 || k.value >= 2 ? 0 : k.value < 1 ? 0.9 : 2 - k.value, transform: [{ rotate: `${k.value * 360}deg` }] }));
  if (reduced) return null;
  // A bright edge that travels once round the card: a rotating highlight behind the card, seen only in the rim.
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 17.5, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', top: '-50%', left: '-50%', width: '200%', height: '200%' }, a]}>
        <View style={{ position: 'absolute', top: 0, left: '45%', width: '10%', height: '50%', backgroundColor: colors.ink, opacity: 0.5 }} />
      </Animated.View>
    </View>
  );
}

/** E6 rest ring: 60 segments, linear depletion, the clock always inside. Frozen while paused. */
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

/** E7 set-complete check: draws in 160 ms while the chip fills (instant under reduced motion). */
export function CheckDraw({ done, children }: { done: boolean; children: ReactNode }) {
  if (!on) return <>{done ? children : null}</>;
  return <CheckAnimated done={done}>{children}</CheckAnimated>;
}
function CheckAnimated({ done, children }: { done: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const v = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    v.value = reduced ? (done ? 1 : 0) : withTiming(done ? 1 : 0, { duration: MOTION.check, easing: ease });
  }, [done, reduced, v]);
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.6 + 0.4 * v.value }] }));
  return <Animated.View style={a}>{children}</Animated.View>;
}

const seenTabs = new Set<string>();
/** E8 stagger in: on the first open of a tab per session, items fade and rise 8 px, 30 ms apart, 6 at most. */
export function StaggerIn({ tab, index, children }: { tab: string; index: number; children: ReactNode }) {
  const [first] = useState(() => !seenTabs.has(tab));
  useEffect(() => {
    seenTabs.add(tab);
  }, [tab]);
  if (!on || !first || index >= MOTION.stagger.max) return <>{children}</>;
  return <StaggerAnimated index={index}>{children}</StaggerAnimated>;
}
function StaggerAnimated({ index, children }: { index: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const v = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) v.value = withDelay(index * MOTION.stagger.gap, withTiming(1, { duration: MOTION.enter, easing: ease }));
  }, [index, reduced, v]);
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * MOTION.stagger.rise }] }));
  return <Animated.View style={a}>{children}</Animated.View>;
}
