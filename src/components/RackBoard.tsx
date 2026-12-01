import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { PanResponder, Platform, Pressable, View, type GestureResponderHandlers } from 'react-native';
import { LEVEL_NAME } from '../lib/athlete';
import type { Member } from '../lib/backend';
import { dropTarget, moveAthlete, swapAthletes, type RackDraft, type Rect } from '../lib/rackMoves';
import { colors, Field, Icon, Text } from './ui';

/** Mutable holder for gesture/layout bookkeeping that is never read to render (event handlers only). */
class Bag<T extends object> {
  constructor(public v: T) {}
  patch(p: Partial<T>) {
    Object.assign(this.v, p);
  }
}

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };

const tick = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

/**
 * 2.4.3 (coachTools243): racks as side-by-side columns (Unassigned first). Drag an athlete onto a rack to move them, or
 * onto another athlete to swap the two. Tap fallback: tap an athlete, then "Move here" on a rack (or tap another
 * athlete to swap); screen readers get a "Move to …" action per rack. Levels and positions show only here, to the coach.
 * `onChange` gets the new draft; the screen decides whether it saves right away.
 */
export default function RackBoard({
  racks,
  roster,
  general,
  onChange,
  onRename,
}: {
  racks: RackDraft[];
  roster: Member[];
  general: boolean;
  onChange: (next: RackDraft[], label: string) => void;
  onRename: (index: number, name: string) => void;
}) {
  const [moving, setMoving] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null); // 'col:<i>' | 'col:u' | 'chip:<id>'
  const [editing, setEditing] = useState<number | null>(null);
  // 2.4.4: the floating copy of the dragged name. It follows the pointer at the spot it was grabbed (offX/offY) and sits
  // above every rack: absolute inside this board at the pointer's window position minus the board's window origin.
  const [ghost, setGhost] = useState<{ userId: string; x: number; y: number; offX: number; offY: number; w: number; h: number; ox: number; oy: number } | null>(null);
  // Layout bookkeeping for hit-testing drops (mutable; never read to render).
  const [bag] = useState(
    () =>
      new Bag({
        cols: new Map<string, Measurable | null>(),
        chips: new Map<string, Measurable | null>(),
        rects: { cols: [] as { index: number | null; rect: Rect }[], chips: [] as { userId: string; rect: Rect }[] },
        root: null as Measurable | null,
      }),
  );
  const geo = bag.v;

  const word = general ? 'client' : 'athlete';
  const aWord = general ? 'a client' : 'an athlete';
  const member = (u: string) => roster.find((m) => m.userId === u);
  const nameOf = (u: string) => member(u)?.name ?? (general ? 'Client' : 'Athlete');
  const placed = new Set(racks.flatMap((r) => r.userIds));
  const unassigned = roster.filter((m) => !placed.has(m.userId)).map((m) => m.userId);
  const rackName = (i: number | null) => (i == null ? 'Unassigned' : racks[i]?.name || `Rack ${i + 1}`);

  const measureAll = () => {
    const cols: typeof geo.rects.cols = [];
    const chips: typeof geo.rects.chips = [];
    // Web: the DOM rect right away; native: measureInWindow (done before the first move arrives).
    const measure = (v: Measurable | null, done: (r: Rect) => void) => {
      const el = v as unknown as { getBoundingClientRect?: () => DOMRect } | null;
      if (el?.getBoundingClientRect) {
        const r = el.getBoundingClientRect();
        done({ x: r.left, y: r.top, w: r.width, h: r.height });
      } else v?.measureInWindow((x, y, w, h) => done({ x, y, w, h }));
    };
    geo.cols.forEach((v, k) => measure(v, (rect) => cols.push({ index: k === 'u' ? null : Number(k), rect })));
    geo.chips.forEach((v, k) => measure(v, (rect) => chips.push({ userId: k, rect })));
    bag.patch({ rects: { cols, chips } });
  };

  /** Web: the board's top-left in window coordinates, right now. Native: null (measured async). */
  const rootOrigin = () => {
    const el = geo.root as unknown as { getBoundingClientRect?: () => DOMRect } | null;
    if (!el?.getBoundingClientRect) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top };
  };

  const commit = (userId: string, t: ReturnType<typeof dropTarget>) => {
    if (!t) return;
    if (t.kind === 'swap') {
      const next = swapAthletes(racks, userId, t.userId);
      if (next !== racks) onChange(next, `${nameOf(userId)} and ${nameOf(t.userId)} swapped`);
    } else {
      const next = moveAthlete(racks, userId, t.index);
      if (next !== racks) onChange(next, `${nameOf(userId)} moved to ${rackName(t.index)}`);
    }
    tick();
  };

  const tapChip = (u: string) => {
    if (moving && moving !== u) {
      commit(moving, { kind: 'swap', userId: u });
      setMoving(null);
    } else setMoving(moving === u ? null : u);
  };

  const column = (index: number | null, ids: string[]) => {
    const key = index == null ? 'u' : String(index);
    const hot = over === `col:${key}`;
    const canDropHere = moving && (index == null ? placed.has(moving) : !racks[index]?.userIds.includes(moving));
    return (
      <View
        key={key}
        ref={((v: Measurable | null) => {
          geo.cols.set(key, v);
        }) as never}
        accessibilityLabel={`${rackName(index)}, ${ids.length} ${word}${ids.length === 1 ? '' : 's'}`}
        style={{
          flexGrow: 1,
          flexBasis: 200,
          maxWidth: 360,
          minHeight: 140,
          gap: 6,
          padding: 10,
          borderRadius: 14,
          borderWidth: hot ? 2 : 1,
          borderStyle: index == null ? 'dashed' : 'solid',
          borderColor: hot ? colors.ink : colors.line,
          backgroundColor: index == null ? 'transparent' : colors.card,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 }}>
          {index != null && editing === index ? (
            <View style={{ flex: 1 }}>
              <Field
                label={`Rack ${index + 1} name`}
                value={racks[index].name}
                maxLength={20}
                autoFocus
                onChangeText={(v) => onRename(index, v.slice(0, 20))}
                onBlur={() => setEditing(null)}
                onSubmitEditing={() => setEditing(null)}
              />
            </View>
          ) : (
            <>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
                {`${rackName(index)} · ${ids.length}`}
              </Text>
              {index != null ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${rackName(index)}`} onPress={() => setEditing(index)} hitSlop={10} style={{ padding: 6 }}>
                  <Icon name="pencil" size={14} color={colors.muted} />
                </Pressable>
              ) : null}
            </>
          )}
        </View>
        {ids.map((u) => (
          <Chip
            key={u}
            userId={u}
            name={nameOf(u)}
            level={member(u)?.level ? LEVEL_NAME[member(u)!.level!] : null}
            position={member(u)?.position ?? null}
            selected={moving === u}
            dragging={dragging === u}
            hot={over === `chip:${u}`}
            setRef={(v) => geo.chips.set(u, v)}
            onTap={() => tapChip(u)}
            actions={[...racks.map((_, i) => i), null].filter((i) => i !== index).map((i) => ({ name: `move:${i ?? 'u'}`, label: `Move to ${rackName(i)}` }))}
            onAction={(a) => {
              const k = a.slice(5);
              commit(u, { kind: 'move', index: k === 'u' ? null : Number(k) });
            }}
            onDragStart={(x, y) => {
              measureAll();
              setMoving(null);
              setDragging(u);
              const r = geo.rects.chips.find((c) => c.userId === u)?.rect;
              const start = { userId: u, x, y, offX: r ? x - r.x : 24, offY: r ? y - r.y : 22, w: r?.w ?? 220, h: r?.h ?? 52, ox: 0, oy: 0 };
              // The ghost is absolute inside this board: subtract the board's own window origin (web: read now; native: measured).
              const o = rootOrigin();
              setGhost(o ? { ...start, ox: o.x, oy: o.y } : start);
              if (!o) geo.root?.measureInWindow((ox, oy) => setGhost((gh) => (gh ? { ...gh, ox, oy } : gh)));
              tick();
            }}
            onDragMove={(x, y) => {
              // Web: re-read the origin each move, so scrolling mid-drag keeps the name under the pointer.
              const o = rootOrigin();
              setGhost((gh) => (gh ? { ...gh, x, y, ...(o ? { ox: o.x, oy: o.y } : null) } : gh));
              const t = dropTarget({ x, y }, geo.rects.cols, geo.rects.chips, u);
              setOver(t ? (t.kind === 'swap' ? `chip:${t.userId}` : `col:${t.index == null ? 'u' : t.index}`) : null);
            }}
            onDragEnd={(x, y) => {
              const t = dropTarget({ x, y }, geo.rects.cols, geo.rects.chips, u);
              setDragging(null);
              setOver(null);
              setGhost(null);
              commit(u, t);
            }}
          />
        ))}
        {!ids.length ? <Text style={{ fontSize: 13, color: colors.muted }}>{index == null ? `Everyone has a rack.` : `Drop ${word}s here.`}</Text> : null}
        {canDropHere ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              commit(moving!, { kind: 'move', index });
              setMoving(null);
            }}
            style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.ink }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600' }}>{`Move ${nameOf(moving!).split(' ')[0]} here`}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const gm = ghost ? member(ghost.userId) : null;
  return (
    <View
      ref={((v: Measurable | null) => bag.patch({ root: v })) as never}
      style={{ gap: 8, ...(ghost && Platform.OS === 'web' ? ({ userSelect: 'none', cursor: 'grabbing' } as object) : null) }}
    >
      <Text style={{ fontSize: 13, color: colors.muted }}>
        {Platform.OS === 'web'
          ? `Drag ${aWord} to another rack, or onto someone to swap. Or tap a name, then a rack.`
          : `Press and hold ${aWord}, then drag to another rack or onto someone to swap. Or tap a name, then a rack.`}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {/* 2.4.4: Unassigned is always there, so nothing shifts when a drag starts. */}
        {column(null, unassigned)}
        {racks.map((r, i) => column(i, r.userIds))}
      </View>
      {ghost ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: ghost.x - ghost.offX - ghost.ox,
            top: ghost.y - ghost.offY - ghost.oy,
            width: ghost.w,
            zIndex: 9999,
            elevation: 12,
            shadowColor: '#000',
            shadowOpacity: 0.35,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            transform: [{ scale: 1.04 }, { rotate: '-1.5deg' }],
          }}
        >
          <ChipFace name={nameOf(ghost.userId)} level={gm?.level ? LEVEL_NAME[gm.level] : null} position={gm?.position ?? null} selected highlight />
        </View>
      ) : null}
    </View>
  );
}

/** What a chip looks like (the chip itself and the floating copy while dragging). */
function ChipFace({ name, level, position, selected, highlight }: { name: string; level: string | null; position: string | null; selected: boolean; highlight: boolean }) {
  return (
    <View
      style={{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
        borderWidth: selected || highlight ? 2 : 1,
        borderColor: selected || highlight ? colors.ink : colors.line,
        backgroundColor: colors.raised,
      }}
    >
      <Text style={{ color: colors.faint, fontSize: 14 }}>⠿</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: selected ? '700' : '500' }} numberOfLines={1}>
          {name}
        </Text>
        {level || position ? (
          <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>
            {[level, position].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Chip({
  userId,
  name,
  level,
  position,
  selected,
  dragging,
  hot,
  setRef,
  onTap,
  actions,
  onAction,
  onDragStart,
  onDragMove,
  onDragEnd,
}: {
  userId: string;
  name: string;
  level: string | null;
  position: string | null;
  selected: boolean;
  dragging: boolean;
  hot: boolean;
  setRef: (v: Measurable | null) => void;
  onTap: () => void;
  actions: { name: string; label: string }[];
  onAction: (name: string) => void;
  onDragStart: (x: number, y: number) => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number) => void;
}) {
  const web = Platform.OS === 'web';
  // Gesture state (mutable; never read to render). `armed`: native long press; `active`: a drag is on.
  const [sb] = useState(() => new Bag({ armed: false, active: false, cb: { onDragStart, onDragMove, onDragEnd } }));
  const st = sb.v;
  useEffect(() => {
    sb.patch({ cb: { onDragStart, onDragMove, onDragEnd } });
  });
  const [responder] = useState(() => {
    const want = (g: { dx: number; dy: number }) => (web ? Math.abs(g.dx) + Math.abs(g.dy) > 6 : st.armed);
    const stop = () => sb.patch({ active: false, armed: false });
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => want(g),
      onMoveShouldSetPanResponderCapture: (_, g) => want(g),
      onPanResponderGrant: (_, g) => {
        sb.patch({ active: true });
        st.cb.onDragStart(g.x0, g.y0);
      },
      onPanResponderMove: (_, g) => st.cb.onDragMove(g.moveX, g.moveY),
      onPanResponderRelease: (_, g) => {
        stop();
        st.cb.onDragEnd(g.moveX, g.moveY);
      },
      onPanResponderTerminate: () => {
        stop();
        st.cb.onDragEnd(-1, -1);
      },
      onPanResponderTerminationRequest: () => false,
    });
  });
  // Web: plain pointer events (mouse, pen and touch in the browser). Native: the responder above (long press, then drag).
  const webHandlers = {
    onPointerDown: (ev: unknown) => {
      // react-native-web hands over the DOM pointer event (nativeEvent on some versions).
      const e = ((ev as { nativeEvent?: PointerEvent }).nativeEvent ?? ev) as PointerEvent;
      if (e.button != null && e.button !== 0) return;
      const x0 = e.clientX;
      const y0 = e.clientY;
      let dragging = false;
      const move = (m: PointerEvent) => {
        const dx = m.clientX - x0;
        const dy = m.clientY - y0;
        if (!dragging) {
          if (Math.abs(dx) + Math.abs(dy) <= 6) return;
          dragging = true;
          sb.patch({ active: true });
          st.cb.onDragStart(x0, y0);
        }
        m.preventDefault();
        st.cb.onDragMove(m.clientX, m.clientY);
      };
      const up = (u: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!dragging) return;
        st.cb.onDragEnd(u.type === 'pointercancel' ? -1 : u.clientX, u.type === 'pointercancel' ? -1 : u.clientY);
        // Let the click that follows a drag pass without selecting the chip.
        setTimeout(() => sb.patch({ active: false }), 0);
      };
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  };
  const handlers = (web ? webHandlers : responder.panHandlers) as GestureResponderHandlers;
  return (
    <View
      ref={setRef as never}
      {...handlers}
      style={{
        // The original stays put, faded, while its floating copy follows the pointer.
        opacity: dragging ? 0.3 : 1,
        ...(web ? ({ cursor: dragging ? 'grabbing' : 'grab', userSelect: 'none', touchAction: 'none' } as object) : null),
      }}
      testID={`rack-chip-${userId}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}${selected ? ', selected' : ''}`}
        accessibilityActions={actions}
        onAccessibilityAction={(e) => onAction(e.nativeEvent.actionName)}
        onPress={() => {
          if (!st.active) onTap();
        }}
        onLongPress={() => {
          if (!web) {
            sb.patch({ armed: true });
            tick();
          }
        }}
        delayLongPress={250}
      >
        <ChipFace name={name} level={level} position={position} selected={selected} highlight={hot} />
      </Pressable>
    </View>
  );
}
