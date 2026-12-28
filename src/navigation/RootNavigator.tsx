import React from 'react';
import {Platform} from 'react-native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';

import MainTabNavigator from './MainTabNavigator';
import SavedDetailScreen from '../screens/main/SavedDetailScreen';
import AppearanceScreen from '../screens/main/AppearanceScreen';
import AboutScreen from '../screens/main/AboutScreen';
import PrivacyScreen from '../screens/main/PrivacyScreen';
import ChapterGridScreen from '../screens/bible/ChapterGridScreen';
import ReaderScreen from '../screens/bible/ReaderScreen';
import SermonNoteDetailScreen from '../screens/sermon/SermonNoteDetailScreen';
import SermonNoteListScreen from '../screens/sermon/SermonNoteListScreen';
import MoreScreen from '../screens/main/MoreScreen';
import PlanDetailScreen from '../screens/plans/PlanDetailScreen';
import PlanProgressScreen from '../screens/plans/PlanProgressScreen';
import PlanDayScreen from '../screens/plans/PlanDayScreen';
import GlassBackButton from '../components/GlassBackButton';
import {DevotionCard} from '../types/app';
import {useTheme} from '../context/ThemeContext';

export type RootStackParamList = {
  MainTabs: undefined;
  SavedDetail: {card: DevotionCard};
  Settings: undefined;
  Appearance: undefined;
  About: undefined;
  Privacy: undefined;
  ChapterGrid: {
    bookId: string;
    bookName: string;
    chapterCount: number;
    translation: string;
  };
  Reader: {
    bookId: string;
    bookName: string;
    chapter: number;
    chapterCount: number;
    translation: string;
  };
  SermonNoteList: undefined;
  SermonNoteDetail: {
    noteId?: number;
  };
  PlanDetail: {planId: number};
  PlanProgress: {enrollmentId: number};
  PlanDay: {enrollmentId: number; dayNumber: number};
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function RootNavigator() {
  const {colors} = useTheme();

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: {backgroundColor: colors.background},
      }}>
      <Stack.Screen name="MainTabs" component={MainTabNavigator} options={{title: ''}} />
      <Stack.Screen
        name="SavedDetail"
        component={SavedDetailScreen}
        options={({navigation}) => ({
          headerShown: true,
          headerTitle: '',
          headerBackVisible: false,
          headerLeft: () => <GlassBackButton overPhoto onPress={() => navigation.goBack()} />,
          headerTransparent: true,
          // The photo runs behind the status bar, so keep the buttons below it on Android.
          statusBarTranslucent: true,
          headerShadowVisible: false,
        })}
      />
      <Stack.Screen
        name="Appearance"
        component={AppearanceScreen}
        options={({navigation}) => ({
          headerShown: true,
          headerTitle: 'Appearance',
          headerBackVisible: false,
          headerLeft: () => <GlassBackButton onPress={() => navigation.goBack()} />,
          headerShadowVisible: false,
          headerStyle: {backgroundColor: colors.background},
        })}
      />
      <Stack.Screen
        name="About"
        component={AboutScreen}
        options={({navigation}) => ({
          headerShown: true,
          headerTitle: 'About',
          headerBackVisible: false,
          headerLeft: () => <GlassBackButton onPress={() => navigation.goBack()} />,
          headerShadowVisible: false,
          headerStyle: {backgroundColor: colors.background},
        })}
      />
      <Stack.Screen
        name="Privacy"
        component={PrivacyScreen}
        options={({navigation}) => ({
          headerShown: true,
          headerTitle: 'Privacy',
          headerBackVisible: false,
          headerLeft: () => <GlassBackButton onPress={() => navigation.goBack()} />,
          headerShadowVisible: false,
          headerStyle: {backgroundColor: colors.background},
        })}
      />
      <Stack.Screen
        name="ChapterGrid"
        component={ChapterGridScreen}
        options={{
          headerShown: true,
          headerTitle: '',
          headerBackTitle: '',
          headerTintColor: colors.primaryDark,
          // Only iOS moves the content below a transparent header.
          headerTransparent: Platform.OS === 'ios',
          headerStyle: Platform.OS === 'ios' ? undefined : {backgroundColor: colors.background},
          headerShadowVisible: false,
        }}
      />
      <Stack.Screen
        name="Reader"
        component={ReaderScreen}
        options={{
          headerShown: true,
          headerTitle: '',
          headerBackTitle: '',
          headerTintColor: colors.primaryDark,
          headerShadowVisible: false,
          headerStyle: {backgroundColor: colors.background},
        }}
      />
      <Stack.Screen
        name="SermonNoteList"
        component={SermonNoteListScreen}
        options={({navigation}) => ({
          headerShown: true,
          headerTitle: 'Sermon Notes',
          headerBackVisible: false,
          headerLeft: () => <GlassBackButton onPress={() => navigation.goBack()} />,
          headerShadowVisible: false,
          headerStyle: {backgroundColor: colors.background},
        })}
      />
      <Stack.Screen
        name="SermonNoteDetail"
        component={SermonNoteDetailScreen}
        options={({navigation}) => ({
          headerShown: true,
          headerTitle: 'Sermon Note',
          headerBackVisible: false,
          headerLeft: () => <GlassBackButton onPress={() => navigation.goBack()} />,
          headerShadowVisible: false,
          headerStyle: {backgroundColor: colors.background},
        })}
      />
      {(
        [
          ['Settings', MoreScreen, ''],
          ['PlanDetail', PlanDetailScreen, ''],
          ['PlanProgress', PlanProgressScreen, ''],
          ['PlanDay', PlanDayScreen, ''],
        ] as const
      ).map(([name, component, title]) => (
        <Stack.Screen
          key={name}
          name={name}
          component={component as React.ComponentType<any>}
          options={({navigation}) => ({
            headerShown: true,
            headerTitle: title,
            // These open with a full-bleed cover that runs under the header.
            headerTransparent: name === 'PlanDetail' || name === 'PlanProgress',
            headerBackVisible: false,
            headerLeft: () => <GlassBackButton onPress={() => navigation.goBack()} />,
            headerShadowVisible: false,
            headerStyle: {
              backgroundColor: name === 'PlanDetail' || name === 'PlanProgress' ? 'transparent' : colors.background,
            },
          })}
        />
      ))}
    </Stack.Navigator>
  );
}

export default RootNavigator;
