import React from 'react';
import {Platform} from 'react-native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';

import HomeScreen from '../screens/main/HomeScreen';
import ResultsScreen from '../screens/main/ResultsScreen';
import {useTheme} from '../context/ThemeContext';

export type HomeStackParamList = {
  HomeMain: undefined;
  Results: undefined;
};

const Stack = createNativeStackNavigator<HomeStackParamList>();

function HomeStackNavigator() {
  const {colors} = useTheme();

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: {backgroundColor: colors.background},
      }}>
      <Stack.Screen component={HomeScreen} name="HomeMain" options={{headerBackTitle: '', title: ''}} />
      <Stack.Screen
        component={ResultsScreen}
        name="Results"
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
    </Stack.Navigator>
  );
}

export default HomeStackNavigator;
