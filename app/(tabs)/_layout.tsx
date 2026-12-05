import { Redirect, Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { ChartLineUpIcon, ChatCircleDotsIcon, HouseIcon, UserIcon } from 'phosphor-react-native';
import { useTheme } from '@shopify/restyle';
import { Platform, View, StyleSheet } from 'react-native';
import { type Theme } from '@/theme/theme';
import { useAuthStore } from '@/stores/authStore';

// Phosphor glyphs as template PNGs (regenerate with `node scripts/build-tab-icons.mjs`).
const TAB_ICONS = {
  home: { default: require('../../assets/tab-icons/home.png'), selected: require('../../assets/tab-icons/home-fill.png') },
  chat: { default: require('../../assets/tab-icons/chat.png'), selected: require('../../assets/tab-icons/chat-fill.png') },
  track: { default: require('../../assets/tab-icons/track.png'), selected: require('../../assets/tab-icons/track-fill.png') },
  profile: { default: require('../../assets/tab-icons/profile.png'), selected: require('../../assets/tab-icons/profile-fill.png') },
};

export default function TabLayout() {
  const theme = useTheme<Theme>();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasCompletedOnboarding = useAuthStore((s) => s.hasCompletedOnboarding);

  // Auth guard: never render the authenticated tabs for a signed-out or
  // not-yet-onboarded user. Any sign-out / session loss bounces to login.
  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  if (!hasCompletedOnboarding) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  // iOS: the system tab bar (UITabBarController), which iOS 26 renders as Liquid Glass with
  // lensing and the morphing selection. Unselected colors are left to the system so they adapt
  // to whatever content is behind the glass.
  if (Platform.OS === 'ios') {
    return (
      <NativeTabs tintColor={theme.colors.primary}>
        {(Object.keys(TAB_ICONS) as (keyof typeof TAB_ICONS)[]).map((name) => (
          <NativeTabs.Trigger key={name} name={name}>
            <NativeTabs.Trigger.Icon src={TAB_ICONS[name]} renderingMode="template" />
            <NativeTabs.Trigger.Label>{TAB_LABELS[name]}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 68,
          paddingBottom: 10,
          paddingTop: 8,
          backgroundColor: theme.colors.surfaceFrosted,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          elevation: 8,
          shadowColor: theme.colors.shadow,
          shadowOpacity: 0.05,
          shadowOffset: { width: 0, height: -3 },
          shadowRadius: 10,
        },
        tabBarBackground: () => (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.surfaceFrosted }]} />
        ),
        tabBarLabelStyle: {
          fontFamily: 'Inter_600SemiBold',
          fontSize: 11,
          marginTop: 2,
          letterSpacing: 0.1,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: TAB_LABELS.home,
          tabBarIcon: ({ color, focused }) => (
            <HouseIcon size={24} color={typeof color === 'string' ? color : undefined} weight={focused ? 'fill' : 'regular'} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: TAB_LABELS.chat,
          tabBarIcon: ({ color, focused }) => (
            <ChatCircleDotsIcon size={24} color={typeof color === 'string' ? color : undefined} weight={focused ? 'fill' : 'regular'} />
          ),
        }}
      />
      <Tabs.Screen
        name="track"
        options={{
          title: TAB_LABELS.track,
          tabBarIcon: ({ color, focused }) => (
            <ChartLineUpIcon size={24} color={typeof color === 'string' ? color : undefined} weight={focused ? 'fill' : 'regular'} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: TAB_LABELS.profile,
          tabBarIcon: ({ color, focused }) => (
            <UserIcon size={24} color={typeof color === 'string' ? color : undefined} weight={focused ? 'fill' : 'regular'} />
          ),
        }}
      />
    </Tabs>
  );
}

const TAB_LABELS = { home: 'Home', chat: 'Chat', track: 'Track', profile: 'Profile' };
