import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { Team } from '../lib/backend';
import { backend } from '../lib/backend';
import { dateKey, today } from '../lib/calendar';
import { showAlert } from '../lib/dialog';
import { FLAGS } from '../lib/flags';
import { isGeneral } from '../lib/general';
import StationControls from './StationControls';
import { Button, Row } from './ui';

export const RESET_TITLE = "Reset today's workout?";
export const RESET_BODY = "This stops the rotation or stations and clears today's live board. Logged sets aren't affected.";
export const RESET_DONE = 'Workout reset. The board starts fresh.';

/**
 * 2.4.3 (coachTools243): today's tools on the Team / Clients screen. The station or rotation controls (as built), then
 * "View workout" (today's whole session) and "Reset workout" (stops today's run and clears today's live board rows; logged
 * sets stay). With the flag off: the controls only, as in 2.4.2.
 */
export default function TodayTools({ team }: { team: Team }) {
  const [gen, setGen] = useState(0);
  const [busy, setBusy] = useState(false);
  if (!FLAGS.coachTools243) return <StationControls team={team} />;
  const reset = async () => {
    setBusy(true);
    const day = dateKey(today());
    try {
      await backend.clearStationRun(team.id, day);
      await backend.clearLiveProgress(team.id, day);
      setGen((n) => n + 1); // remount the controls so they read the cleared run
      showAlert(RESET_DONE);
    } catch (e) {
      showAlert("Couldn't reset the workout", e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <Button title="Start workout" icon="play.fill" onPress={() => router.push({ pathname: '/start/[teamId]', params: { teamId: team.id } })} />
      <StationControls key={gen} team={team} />
      <Row style={{ gap: 8, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 150 }}>
          <Button kind="secondary" title="View workout" onPress={() => router.push({ pathname: '/today/[teamId]', params: { teamId: team.id } })} />
        </View>
        <View style={{ flex: 1, minWidth: 150 }}>
          <Button
            kind="ghost"
            title="Reset workout"
            disabled={busy}
            accessibilityLabel={`Reset today's workout for ${team.name}${isGeneral(team) ? ' (class)' : ''}`}
            onPress={() =>
              showAlert(RESET_TITLE, RESET_BODY, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Reset', style: 'destructive', onPress: () => void reset() },
              ])
            }
          />
        </View>
      </Row>
    </View>
  );
}
