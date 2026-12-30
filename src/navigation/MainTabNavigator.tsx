import React, {useEffect, useRef, useState} from 'react';
import {Linking, Platform, View} from 'react-native';
import TabView, {SceneMap} from 'react-native-bottom-tabs';
import {useBibleNav} from '../context/BibleNavContext';
import {TAB, useTabNav} from '../context/TabNavContext';
import {resolveReferenceToBibleTarget} from '../utils/verseNavigation';

import HomeStackNavigator from './HomeStackNavigator';
import BibleHomeScreen from '../screens/bible/BibleHomeScreen';
import PlansScreen from '../screens/plans/PlansScreen';
import ProfileScreen from '../screens/main/ProfileScreen';
import SavedScreen from '../screens/main/SavedScreen';
import {useTheme} from '../context/ThemeContext';
import FloatingJournalButton from '../components/FloatingJournalButton';
import JournalListModal from '../screens/journal/JournalListModal';
import JournalEntrySheet from '../screens/journal/JournalEntrySheet';
import {Journal} from '../types/app';

const renderScene = SceneMap({
  home: HomeStackNavigator,
  saved: SavedScreen,
  plans: PlansScreen,
  bible: BibleHomeScreen,
  profile: ProfileScreen,
});

const isIOS = Platform.OS === 'ios';

const routes = [
  {
    key: 'home',
    title: 'Home',
    focusedIcon: isIOS ? {sfSymbol: 'house.fill'} : {uri: 'ic_home_filled'},
    unfocusedIcon: isIOS ? {sfSymbol: 'house'} : {uri: 'ic_home'},
  },
  {
    key: 'saved',
    title: 'Saved',
    focusedIcon: isIOS ? {sfSymbol: 'bookmark.fill'} : {uri: 'ic_bookmark_filled'},
    unfocusedIcon: isIOS ? {sfSymbol: 'bookmark'} : {uri: 'ic_bookmark'},
  },
  {
    key: 'plans',
    title: 'Plans',
    focusedIcon: isIOS ? {sfSymbol: 'calendar'} : {uri: 'ic_plans_filled'},
    unfocusedIcon: isIOS ? {sfSymbol: 'calendar'} : {uri: 'ic_plans'},
  },
  {
    key: 'bible',
    title: 'Bible',
    focusedIcon: isIOS ? {sfSymbol: 'book.fill'} : {uri: 'ic_book_filled'},
    unfocusedIcon: isIOS ? {sfSymbol: 'book'} : {uri: 'ic_book'},
  },
  {
    key: 'profile',
    title: 'You',
    focusedIcon: isIOS ? {sfSymbol: 'person.fill'} : {uri: 'ic_person_filled'},
    unfocusedIcon: isIOS ? {sfSymbol: 'person'} : {uri: 'ic_person'},
  },
];


function MainTabNavigator() {
  const [index, setIndex] = useState(0);
  const [journalOpen, setJournalOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Journal | null>(null);
  const pendingEntry = useRef<{entry: Journal | null} | null>(null);
  const {colors} = useTheme();
  const {pending, navigateTo} = useBibleNav();
  const {registerJump} = useTabNav();

  useEffect(() => {
    registerJump(setIndex);
  }, [registerJump]);

  useEffect(() => {
    if (pending) setIndex(TAB.bible);
  }, [pending]);

  useEffect(() => {
    // new URL() is unreliable with custom schemes in Hermes — parse manually.
    function parseWidgetUrl(raw: string): {route: string; params: Record<string, string>} | null {
      const match = raw.match(/^godsplace:\/\/([^?]*)(?:\?(.*))?$/i);
      if (!match) {
        return null;
      }
      const route = (match[1] ?? '').toLowerCase().replace(/^\/+|\/+$/g, '');
      const queryStr = match[2] ?? '';
      const params: Record<string, string> = {};
      queryStr.split('&').filter(Boolean).forEach(part => {
        const eqIdx = part.indexOf('=');
        if (eqIdx === -1) {
          return;
        }
        const key = decodeURIComponent(part.slice(0, eqIdx));
        const val = decodeURIComponent(part.slice(eqIdx + 1));
        params[key] = val;
      });
      return {route, params};
    }

    const handleWidgetLink = async (url: string) => {
      const parsed = parseWidgetUrl(url);
      if (!parsed) {
        return;
      }

      const {route, params} = parsed;

      if (route === 'home') {
        setIndex(TAB.home);
        return;
      }

      if (route === 'saved') {
        setIndex(TAB.saved);
        return;
      }

      if (route === 'plans') {
        setIndex(TAB.plans);
        return;
      }

      if (route === 'bible') {
        setIndex(TAB.bible);
        return;
      }

      if (route === 'journal/new') {
        setIndex(TAB.home);
        setJournalOpen(true);
        return;
      }

      if (route === 'verse') {
        const reference = params.reference;
        if (!reference) {
          return;
        }
        const target = await resolveReferenceToBibleTarget(reference);
        if (target) {
          navigateTo(target);
          setIndex(TAB.bible);
        }
      }
    };

    Linking.getInitialURL().then(initial => {
      if (initial) {
        void handleWidgetLink(initial);
      }
    });

    const sub = Linking.addEventListener('url', event => {
      void handleWidgetLink(event.url);
    });

    return () => {
      sub.remove();
    };
  }, [navigateTo]);

  const handleNewEntry = () => {
    pendingEntry.current = {entry: null};
    setJournalOpen(false);
  };

  const handleEditEntry = (entry: Journal) => {
    pendingEntry.current = {entry};
    setJournalOpen(false);
  };

  const handleListDismiss = () => {
    setJournalOpen(false);
    if (pendingEntry.current !== null) {
      const p = pendingEntry.current;
      pendingEntry.current = null;
      setEditingEntry(p.entry);
      setEntryOpen(true);
    }
  };

  const handleEntryClose = () => {
    setEntryOpen(false);
    setJournalOpen(true);
  };

  // The profile tab has its own journal entry point.
  const showFab = index !== TAB.profile;

  return (
    <View style={{flex: 1}}>
      <TabView
        navigationState={{index, routes}}
        renderScene={renderScene}
        onIndexChange={setIndex}
        minimizeBehavior="onScrollDown"
        hapticFeedbackEnabled
        tabBarActiveTintColor={colors.primaryDark}
        // Android's labelled tabs need more contrast than the iOS glass bar.
        tabBarInactiveTintColor={isIOS ? colors.tabIdle : colors.muted}
        tabBarStyle={isIOS ? undefined : {backgroundColor: colors.surfaceStrong}}
        // Android (Material 3): label every tab, and show the soft pill behind the active icon.
        labeled={isIOS ? undefined : true}
        activeIndicatorColor={isIOS ? undefined : colors.badgeBg}
        rippleColor={isIOS ? undefined : colors.backgroundAccentSoft}
        tabLabelStyle={isIOS ? undefined : {fontSize: 12, fontWeight: '600'}}
      />
      {showFab && (
        <FloatingJournalButton onPress={() => setJournalOpen(true)} />
      )}
      <JournalListModal
        visible={journalOpen}
        onClose={() => setJournalOpen(false)}
        onDismiss={handleListDismiss}
        onNewEntry={handleNewEntry}
        onEditEntry={handleEditEntry}
      />
      <JournalEntrySheet
        visible={entryOpen}
        entry={editingEntry}
        onClose={handleEntryClose}
      />
    </View>
  );
}

export default MainTabNavigator;
