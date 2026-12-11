import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, View } from 'react-native';
import { useState } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AgeQuestionScreen } from '../../components/AgeGate';
import { CoachTermsSheet } from '../../components/CoachTerms';
import YourChoices, { DEFAULT_CHOICES, GENERAL_CHOICES } from '../../components/YourChoices';
import { colors, fonts, H1, Icon, Screen, Text } from '../../components/ui';
import type { AgeAnswer } from '../../lib/age';
import { backend } from '../../lib/backend';
import { useStore } from '../../lib/store';
import { useTeams } from '../../lib/team';
import { useGeneralView } from '../../lib/useGeneral';

/**
 * Tabs: Lift (training), Fuel (nutrition), Plan (season/week), Progress (touch height and strength).
 * Route files keep their original names; only the labels changed.
 */
export default function TabsLayout() {
  const { data, setProfile, block, mutate } = useStore();
  const { account, checked, accountUnknown, deleteAccount, signOut, refresh, teams, setMyChoices } = useTeams();
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const general = useGeneralView();
  if (!data.profile) return <Redirect href="/onboarding" />;
  // 2.2.1 §9: a device that was signed in and whose session expired goes straight to Log in (not when offline).
  if (checked && !account && !accountUnknown && data.profile.hasAccount) return <Redirect href="/sign-in" />;

  // Set up before 2.1 with no birth year on file: ask once, before anything else.
  const needsAge = data.profile.birthYear == null && account?.birthYear == null;
  if (needsAge) {
    if (!checked) return null;
    const profile = data.profile;
    const answer = async (a: AgeAnswer) => {
      if (a.under13) {
        setBusy(true);
        if (account) {
          // Request deletion of the account (S5's RPC); if that fails, at least sign out.
          await deleteAccount().catch(() => signOut().catch(() => {}));
        }
        block();
        return;
      }
      setProfile({ ...profile, birthYear: a.birthYear, isMinor: a.isMinor });
      // Team sync also sends it when the account loads; do it now so consent applies right away.
      if (account) backend.setBirthYear(a.birthYear, a.isMinor).then(refresh, () => {});
    };
    return <AgeQuestionScreen onAnswer={answer} busy={busy} />;
  }

  // P1.4 / F8: adults choose boxes 2–6 once after joining a team (and once for existing adult members).
  const needsChoices = data.profile.role === 'athlete' && account?.isMinor === false && teams.some((t) => t.myConsentVersion == null);
  // 2.3.0 F33: clients of a general team choose with everything off (compliance T5/T6), and see the trainer rows.
  const generalChoices = teams.some((t) => t.myConsentVersion == null && t.kind === 'general');
  if (needsChoices && generalChoices) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <Screen>
          <H1>Your choices</H1>
          <Text style={{ fontSize: 15, color: colors.muted }}>
            Choose what Approach Strength does for you. You can change these later in Settings → Privacy.
          </Text>
          <YourChoices general initial={GENERAL_CHOICES} onSave={setMyChoices} />
        </Screen>
      </SafeAreaView>
    );
  }
  if (needsChoices) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <Screen>
          <H1>Your choices</H1>
          <Text style={{ fontSize: 15, color: colors.muted }}>
            Choose what Approach Strength does for you on your team. You can change these later in Settings → Privacy.
          </Text>
          <YourChoices initial={DEFAULT_CHOICES} onSave={setMyChoices} />
        </Screen>
      </SafeAreaView>
    );
  }
  const coach = data.profile.role === 'coach';
  // 2.2.1 §8: existing coach accounts see the Coach Terms sheet once on this device; until accepted, recording consent
  // and starting strength checks stay blocked with a reason line.
  const termsPrompt = !!account && account.role === 'coach' && account.coachTermsAccepted === false && !(data.coachTermsPrompted ?? []).includes(account.id);
  const closeTerms = () =>
    account &&
    mutate((d) => ({
      ...d,
      coachTermsPrompted: [...new Set([...(d.coachTermsPrompted ?? []), account.id])],
    }));

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.ink,
          tabBarInactiveTintColor: colors.faint,
          tabBarStyle: {
            backgroundColor: colors.bg,
            borderTopColor: colors.line,
            // Browsers: give icon + label room, plus the iPhone home-bar area.
            ...(Platform.OS === 'web'
              ? {
                  height: 66 + insets.bottom,
                  paddingTop: 4,
                  paddingBottom: 4 + insets.bottom,
                }
              : null),
          },
          tabBarLabelStyle: {
            fontFamily: fonts.medium,
            fontSize: 12,
            lineHeight: 16,
          },
          sceneStyle: { backgroundColor: colors.bg },
          ...(colors.redesign
            ? {
                tabBarLabel: ({ focused, color, children }: { focused: boolean; color: unknown; children: string }) => (
                  <Text style={{ fontFamily: focused ? fonts.semibold : fonts.medium, fontSize: 12, lineHeight: 16, color: color as string }}>{children}</Text>
                ),
              }
            : null),
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: coach ? (general ? 'Clients' : 'Team') : general ? 'Today' : 'Lift',
            tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} name={coach ? 'person.3' : 'dumbbell'} color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="fuel"
          options={{
            title: 'Fuel',
            // 2.3.0 F34: no Fuel in general teams.
            href: general ? null : undefined,
            tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} name="fork.knife" color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="program"
          options={{
            title: coach && general ? 'Program' : 'Plan',
            tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} name="calendar" color={color as string} />,
          }}
        />
        <Tabs.Screen
          name="progress"
          options={{
            title: 'Progress',
            href: coach ? null : undefined,
            tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} name="volleyball" color={color as string} />,
          }}
        />
      </Tabs>
      {termsPrompt ? <CoachTermsSheet onClose={closeTerms} /> : null}
    </>
  );
}

/** 2.5.0 F70d: a 3 px indicator above the active tab's icon (shape, not only colour). Flag off: the icon alone. */
function TabIcon({ name, color, focused }: { name: Parameters<typeof Icon>[0]['name']; color: string; focused: boolean }) {
  if (!colors.redesign) return <Icon name={name} color={color} />;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ position: 'absolute', top: -8, width: 28, height: 3, borderRadius: 2, backgroundColor: focused ? colors.ink : 'transparent' }} />
      <Icon name={name} color={color} />
    </View>
  );
}
