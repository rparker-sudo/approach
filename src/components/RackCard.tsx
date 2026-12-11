import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { backend, MyRack } from '../lib/backend';
import type { RackCount } from '../lib/backend/types';
import { useStore } from '../lib/store';
import { useTeams } from '../lib/team';
import { Card, colors, H2, Text } from './ui';
import { dateKey, today } from '../lib/calendar';
import { FLAGS } from '../lib/flags';

/**
 * R5: "You're on Rack 2" on Today. Partners show as a count ("with 2 teammates") until Legal confirms names (B5);
 * the server flag rack_partner_names() turns names on without a new build. Hidden or non-consented partners are only
 * ever counted ("1 more teammate"). Solo athletes: no racks.
 * 2.5.0 F67 (rackPick): `canPick` (a weight-room day on this team's program, volleyball team) turns it into "Pick your
 * rack" until the athlete is on a rack, with Change while picking is open. Never called check-in; a pick never marks
 * Who's here.
 */
export default function RackCard({ teamId, canPick = false }: { teamId: string; canPick?: boolean }) {
  const { data, mutate } = useStore();
  const { syncing, teams } = useTeams();
  const [rack, setRack] = useState<MyRack | null>(null);
  const general = teams.find((x) => x.id === teamId)?.kind === 'general';
  const team = teams.find((x) => x.id === teamId);
  // Settled Dec 10: no consent recorded (participation off) = no pick card; the coach places them.
  const consented = team?.myPerms?.participation !== false;
  const pickOn = FLAGS.rackPick && canPick && !general;
  const day = dateKey(today());
  const [counts, setCounts] = useState<RackCount[] | null>(null);
  const [closed, setClosed] = useState(false);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ groupId?: string; text: string } | null>(null);
  const [online, setOnline] = useState(() => Platform.OS !== 'web' || typeof navigator === 'undefined' || navigator.onLine);
  const [stale, setStale] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, c, run] = await Promise.all([backend.myRack(teamId, day), pickOn ? backend.rackCounts(teamId, day) : Promise.resolve(null), pickOn ? backend.getStationRun(teamId, day) : Promise.resolve(null)]);
      setRack(r);
      setCounts(c);
      setClosed(!!run);
      setStale(false);
    } catch {
      setStale(true);
    }
  }, [teamId, day, pickOn]);
  useEffect(() => {
    if (syncing) return;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load, syncing]);
  useEffect(() => {
    // shortcut: web only (navigator.onLine); native has no network module installed, so it never shows offline.
    if (!pickOn || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [pickOn]);

  const last = data.lastRack?.[teamId];
  useEffect(() => {
    if (!rack || last === rack.rackName) return;
    // Remember it after a short delay so the "Moved to" note shows once.
    const t = setTimeout(() => mutate((d) => ({ ...d, lastRack: { ...(d.lastRack ?? {}), [teamId]: rack.rackName } })), 30000);
    return () => clearTimeout(t);
  }, [rack, last, teamId, mutate]);

  async function pick(c: RackCount) {
    setBusy(true);
    setNote(null);
    try {
      await backend.pickMyRack(teamId, c.groupId);
      // A pick is the athlete's own choice: no "Moved to" note for it.
      mutate((d) => ({ ...d, lastRack: { ...(d.lastRack ?? {}), [teamId]: c.name } }));
      setChanging(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (/full/i.test(msg)) setNote({ groupId: c.groupId, text: `${c.name} just filled. Pick another.` });
      else if (/set for today/i.test(msg)) setClosed(true);
      else setNote({ text: "Couldn't save your rack. Try again." });
    } finally {
      setBusy(false);
      await load();
    }
  }

  // F67: today's racks exist, so the athlete picks (or changes) one.
  if (pickOn && counts && counts.length && !rack && !consented) {
    return (
      <Card>
        <Text style={{ fontSize: 14 }}>You&apos;re not on a rack yet. Your coach will place you.</Text>
      </Card>
    );
  }
  if (pickOn && counts && counts.length && (!rack || changing) && !closed && consented) {
    const allFull = counts.every((c) => !c.mine && c.members >= c.rackSize);
    return (
      <Card>
        <H2>Pick your rack</H2>
        <Text style={{ fontSize: 14, color: colors.muted }}>Choose where you&apos;ll lift today.</Text>
        {allFull ? <Text style={{ fontSize: 14 }}>All racks are full. Your coach will place you.</Text> : null}
        {!online ? <Text style={{ fontSize: 13, color: colors.muted }}>Connect to pick a rack.</Text> : null}
        {note && !note.groupId ? <Text style={{ fontSize: 13, color: colors.errorText }}>{note.text}</Text> : null}
        <View accessibilityRole="radiogroup" style={{ gap: 0 }}>
          {counts.map((c) => {
            const full = !c.mine && c.members >= c.rackSize;
            const shown = c.names.slice(0, 3);
            const more = c.names.length - shown.length;
            return (
              <View key={c.groupId}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: c.mine, disabled: full || busy || !online }}
                  accessibilityLabel={c.mine ? 'Your rack.' : full ? `${c.name}, full, can't be picked.` : `${c.name}, ${c.members} of ${c.rackSize} filled, double-tap to pick.`}
                  disabled={full || c.mine || busy || !online}
                  onPress={() => pick(c)}
                  style={{ minHeight: 56, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.line, opacity: !online ? 0.5 : 1 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 16, fontWeight: '600' }}>{c.name}</Text>
                    <Text style={{ fontSize: 14, color: full ? colors.muted : colors.ink, fontVariant: ['tabular-nums'] }}>{c.mine ? 'Yours' : full ? 'Full' : `${c.members} / ${c.rackSize}`}</Text>
                  </View>
                  {shown.length ? (
                    <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={1}>
                      {`${shown.join(', ')}${more ? ` +${more}` : ''}`}
                    </Text>
                  ) : null}
                </Pressable>
                {note?.groupId === c.groupId ? <Text style={{ fontSize: 13, color: colors.errorText, paddingVertical: 4 }}>{note.text}</Text> : null}
              </View>
            );
          })}
        </View>
      </Card>
    );
  }

  if (!rack) {
    // Closed and not on a rack (neutral; never shown as absence).
    return pickOn && counts && counts.length && closed ? (
      <Card>
        <Text style={{ fontSize: 14 }}>You&apos;re not on a rack yet. Your coach will place you.</Text>
      </Card>
    ) : null;
  }
  const names = rack.partnerNames;
  const n = rack.partners;
  let partners: string;
  if (names && names.length) {
    const more = rack.others ?? 0;
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    partners = `with ${list}${more ? ` and ${more} more ${general ? 'other client' : 'teammate'}${more === 1 ? '' : 's'}` : ''}`;
  } else partners = n ? (general ? `with ${n} other client${n === 1 ? '' : 's'}` : `with ${n} teammate${n === 1 ? '' : 's'}`) : 'Just you for now';
  return (
    <Card>
      <View accessibilityLiveRegion="polite">
        <H2>{`You're on ${rack.rackName}`}</H2>
      </View>
      <Text style={{ fontSize: 14, color: colors.muted }}>{partners}</Text>
      {last && last !== rack.rackName ? <Text style={{ fontSize: 13 }}>{`Moved to ${rack.rackName}`}</Text> : null}
      {pickOn && stale ? <Text style={{ fontSize: 13, color: colors.muted }}>May have changed.</Text> : null}
      {pickOn && closed ? <Text style={{ fontSize: 13, color: colors.muted }}>Racks are set for today.</Text> : null}
      {pickOn && !closed && counts && counts.length > 1 ? (
        <Pressable accessibilityRole="button" onPress={() => setChanging(true)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' }}>Change</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}
