import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { useT } from '../../src/i18n';
import { usePalette } from '../../src/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function icon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return (
      <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />
    );
  }
  return TabIcon;
}

export default function TabsLayout() {
  const t = useT();
  const palette = usePalette();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: palette.brand,
        tabBarInactiveTintColor: palette.fgMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.atlas'),
          tabBarIcon: icon('book-outline'),
          tabBarButtonTestID: 'tab-atlas',
        }}
      />
      <Tabs.Screen
        name="models"
        options={{
          title: t('tabs.models'),
          tabBarIcon: icon('body-outline'),
          tabBarButtonTestID: 'tab-models',
        }}
      />
      <Tabs.Screen
        name="learn"
        options={{
          title: t('tabs.learning'),
          tabBarIcon: icon('school-outline'),
          tabBarButtonTestID: 'tab-learn',
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: t('tabs.progress'),
          tabBarIcon: icon('stats-chart-outline'),
          tabBarButtonTestID: 'tab-progress',
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: t('tabs.account'),
          tabBarIcon: icon('person-circle-outline'),
          tabBarButtonTestID: 'tab-account',
        }}
      />
    </Tabs>
  );
}
