import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import * as authApi from '../api/auth';
import * as devotionsApi from '../api/devotions';
import * as feelingsApi from '../api/feelings';
import {forgetThisDevice, usePushNotifications} from '../notifications/push';
import {feelingsFromIds, normalizeFeelingName, parseFeelingNames} from '../utils/feelings';
import {ApiError} from '../api/types';
import storage from '../cache/storage';
import CACHE_KEYS from '../cache/keys';
import {ensureKjvDownloaded} from '../bible/bibleRepo';
import {buildDevotions} from '../data/devotions';
import {
  AuthMessageTone,
  AuthUser,
  DevotionCard,
  FeelingItem,
  FeelingOption,
} from '../types/app';

type AppContextValue = {
  currentUser: AuthUser | null;
  authToken: string | null;
  isInitialising: boolean;
  isCatalogLoading: boolean;
  isSavedLoading: boolean;
  authMessage: string;
  authMessageTone: AuthMessageTone;
  selectedFeelings: FeelingOption[];
  feelingsCatalog: FeelingItem[];
  devotionCards: DevotionCard[];
  savedCards: DevotionCard[];
  login: (email: string, password: string) => Promise<boolean>;
  loginAsGuest: () => Promise<void>;
  signup: (fullName: string, email: string, password: string, confirmPassword?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshProfile: () => void;
  clearAuthMessage: () => void;
  toggleFeeling: (feeling: FeelingOption) => void;
  clearSelectedFeelings: () => void;
  generateDevotions: () => Promise<boolean>;
  toggleSavedCard: (card: DevotionCard) => Promise<void>;
  isSaved: (cardId: string) => boolean;
};

const AppContext = createContext<AppContextValue | undefined>(undefined);

function AppProvider({children}: {children: ReactNode}) {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isInitialising, setIsInitialising] = useState(true);
  const [isCatalogLoading, setIsCatalogLoading] = useState(false);
  const [isSavedLoading, setIsSavedLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authMessageTone, setAuthMessageTone] = useState<AuthMessageTone>('error');
  const [selectedFeelings, setSelectedFeelings] = useState<FeelingOption[]>([]);
  const [feelingsCatalog, setFeelingsCatalog] = useState<FeelingItem[]>([]);
  const [lastCheckId, setLastCheckId] = useState<number | null>(null);
  const [devotionCards, setDevotionCards] = useState<DevotionCard[]>([]);
  const [savedCards, setSavedCards] = useState<DevotionCard[]>([]);

  usePushNotifications(authToken);

  // ── Session restore ──────────────────────────────────────────────────────

  useEffect(() => {
    async function restoreSession() {
      const [token, profile, cachedCatalog] = await Promise.all([
        storage.get<string>(CACHE_KEYS.AUTH_TOKEN),
        storage.get<AuthUser>(CACHE_KEYS.USER_PROFILE),
        storage.get<FeelingItem[]>(CACHE_KEYS.FEELINGS_CATALOG),
      ]);

      if (cachedCatalog) {
        setFeelingsCatalog(cachedCatalog);
      }

      if (token && profile) {
        setAuthToken(token);
        setCurrentUser(profile);
        loadUserData(token, !!cachedCatalog);
        ensureKjvDownloaded(); // ensure KJV is present on every app start

        refreshProfile(token);
      }

      setIsInitialising(false);
    }

    restoreSession();
  }, []);

  async function loadUserData(token: string, silentCatalog = false) {
    if (!silentCatalog) {
      setIsCatalogLoading(true);
    }
    setIsSavedLoading(true);

    try {
      const [catalogResult, savedResult] = await Promise.allSettled([
        feelingsApi.getFeelingsCatalog(token),
        devotionsApi.getSavedDevotions(token),
      ]);

      if (catalogResult.status === 'fulfilled' && Array.isArray(catalogResult.value)) {
        const catalog: FeelingItem[] = catalogResult.value.map(f => ({
          id: f.id,
          name: f.name,
          kind: f.kind,
          category: f.category,
          subcategory: f.subcategory,
        }));
        setFeelingsCatalog(catalog);
        storage.set(CACHE_KEYS.FEELINGS_CATALOG, catalog);
      }

      if (savedResult.status === 'fulfilled' && Array.isArray(savedResult.value)) {
        const catalogItems =
          catalogResult.status === 'fulfilled' && Array.isArray(catalogResult.value)
            ? catalogResult.value.map(f => ({id: f.id, name: f.name}))
            : [];

        const cards: DevotionCard[] = savedResult.value.flatMap(saved => {
          const checkFeelings = feelingsFromIds(saved.feeling_ids, catalogItems);
          return saved.cards.map(c => {
            const cardFeelings = parseFeelingNames([c.feeling]);
            return {
              id: `saved-${saved.id}-${c.id ?? c.title}`,
              title: c.title,
              encouragement: c.encouragement,
              verse: c.verse,
              reference: c.reference,
              feelings: cardFeelings.length > 0 ? cardFeelings : checkFeelings,
            };
          });
        });
        setSavedCards(cards);
      }
    } finally {
      setIsCatalogLoading(false);
      setIsSavedLoading(false);
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  // Refresh profile (incl. streak) silently from /users/me
  function refreshProfile(token: string | null = authToken) {
    if (!token) {
      return;
    }
    authApi.getMe(token).then(me => {
      const refreshed: AuthUser = {
        id: me.id,
        fullName: me.full_name,
        email: me.email,
        role: me.role,
        createdAt: me.created_at,
        currentStreak: me.current_streak ?? 0,
        longestStreak: me.longest_streak ?? 0,
      };
      setCurrentUser(refreshed);
      storage.set(CACHE_KEYS.USER_PROFILE, refreshed);
    }).catch(() => {});
  }

  const clearAuthMessage = () => setAuthMessage('');
  // Must stay the same function between renders: ResultsScreen's focus effect depends on it.
  const clearSelectedFeelings = useCallback(() => setSelectedFeelings([]), []);

  async function persistSession(token: string, user: AuthUser) {
    setAuthToken(token);
    setCurrentUser(user);
    await Promise.all([
      storage.set(CACHE_KEYS.AUTH_TOKEN, token),
      storage.set(CACHE_KEYS.USER_PROFILE, user),
    ]);
    loadUserData(token);
    refreshProfile(token);
    ensureKjvDownloaded(); // fire-and-forget — downloads KJV offline on first login
  }

  // ── Auth ─────────────────────────────────────────────────────────────────

  const login = async (email: string, password: string): Promise<boolean> => {
    clearAuthMessage();
    if (!email.trim() || !password.trim()) {
      setAuthMessageTone('error');
      setAuthMessage('Enter your email and password.');
      return false;
    }
    try {
      const res = await authApi.login(email.trim().toLowerCase(), password);
      const user: AuthUser = {id: res.id, fullName: res.full_name, email: res.email, role: 'user', createdAt: new Date().toISOString()};
      await persistSession(res.auth_token, user);
      setAuthMessageTone('success');
      setAuthMessage('Welcome back.');
      return true;
    } catch (err) {
      setAuthMessageTone('error');
      setAuthMessage(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
      return false;
    }
  };

  const loginAsGuest = async (): Promise<void> => {
    clearAuthMessage();
    try {
      const res = await authApi.guestLogin();
      const user: AuthUser = {id: res.id, fullName: res.full_name || 'Guest User', email: res.email, role: 'guest', createdAt: new Date().toISOString()};
      await persistSession(res.auth_token, user);
      setAuthMessageTone('success');
      setAuthMessage('Continuing as guest.');
    } catch (err) {
      setAuthMessageTone('error');
      setAuthMessage(err instanceof ApiError ? err.message : 'Could not start guest session.');
    }
  };

  const signup = async (
    fullName: string,
    email: string,
    password: string,
    confirmPassword?: string,
  ): Promise<boolean> => {
    clearAuthMessage();
    if (!fullName.trim() || !email.trim() || !password.trim() || !confirmPassword?.trim()) {
      setAuthMessageTone('error');
      setAuthMessage('Complete all fields to create your account.');
      return false;
    }
    if (password !== confirmPassword) {
      setAuthMessageTone('error');
      setAuthMessage('Passwords do not match.');
      return false;
    }
    try {
      const res = await authApi.register(fullName.trim(), email.trim().toLowerCase(), password);
      const user: AuthUser = {id: res.id, fullName: res.full_name, email: res.email, role: 'user', createdAt: new Date().toISOString()};
      await persistSession(res.auth_token, user);
      setAuthMessageTone('success');
      setAuthMessage('Account created successfully.');
      return true;
    } catch (err) {
      setAuthMessageTone('error');
      setAuthMessage(err instanceof ApiError ? err.message : 'Could not create account. Try again.');
      return false;
    }
  };

  const logout = async (): Promise<void> => {
    forgetThisDevice();
    setCurrentUser(null);
    setAuthToken(null);
    setFeelingsCatalog([]);
    setSavedCards([]);
    setLastCheckId(null);
    clearAuthMessage();
    await storage.clearKeys([
      CACHE_KEYS.AUTH_TOKEN,
      CACHE_KEYS.USER_PROFILE,
      CACHE_KEYS.FEELINGS_CATALOG,
      CACHE_KEYS.SAVED_DEVOTIONS,
    ]);
  };

  const deleteAccount = async (): Promise<void> => {
    if (authToken) {
      await authApi.deleteAccount(authToken);
    }
    await logout();
  };

  // ── Feelings ─────────────────────────────────────────────────────────────

  const toggleFeeling = (feeling: FeelingOption) => {
    setSelectedFeelings(current => {
      if (current.includes(feeling)) {
        return current.filter(f => f !== feeling);
      }
      if (current.length >= 1) {
        setAuthMessageTone('error');
        setAuthMessage('Choose only one feeling or struggle at a time.');
        return current;
      }
      return [feeling];
    });
  };

  // ── Devotions ─────────────────────────────────────────────────────────────

  const generateDevotions = async (): Promise<boolean> => {
    if (selectedFeelings.length === 0) {
      setAuthMessageTone('error');
      setAuthMessage('Pick at least one feeling to continue.');
      return false;
    }

    clearAuthMessage();

    if (!authToken) {
      setDevotionCards(buildDevotions(selectedFeelings));
      return true;
    }

    try {
      if (feelingsCatalog.length === 0) {
        setAuthMessageTone('error');
        setAuthMessage('The feelings list is still loading. Please try again in a moment.');
        return false;
      }

      const catalogIndex = new Map(
        feelingsCatalog.map(item => [normalizeFeelingName(item.name), item.id]),
      );

      const feelingIds = selectedFeelings
        .map(name => catalogIndex.get(normalizeFeelingName(name)))
        .filter((id): id is number => typeof id === 'number');

      if (feelingIds.length !== selectedFeelings.length) {
        const missing = selectedFeelings.filter(
          name => !catalogIndex.has(normalizeFeelingName(name)),
        );

        console.warn('[feelings] could not map selected feelings to catalog IDs', {
          selectedFeelings,
          missing,
          catalog: feelingsCatalog.map(item => ({id: item.id, name: item.name})),
        });

        setAuthMessageTone('error');
        setAuthMessage('We could not match your selected feeling to the latest catalog. Please try again.');
        return false;
      }

      const res = await devotionsApi.getRecommendations(feelingIds, authToken);
      setLastCheckId(res.check_id);

      const cards: DevotionCard[] = res.cards.map(c => ({
        id: String(c.id),
        title: c.title,
        encouragement: c.encouragement,
        verse: c.verse,
        reference: c.reference,
        feelings: selectedFeelings,
      }));

      setDevotionCards(cards.length > 0 ? cards : buildDevotions(parseFeelingNames(selectedFeelings)));

      // Log each selected feeling (fire-and-forget)
      selectedFeelings.forEach(name => {
        const item = feelingsCatalog.find(f => normalizeFeelingName(f.name) === normalizeFeelingName(name));
        if (item) {
          feelingsApi.logUserFeeling(item.id, authToken).catch(() => {});
        }
      });

      return true;
    } catch (error) {
      console.warn('[feelings] recommendation request failed', error);
      setAuthMessageTone('error');
      setAuthMessage(
        error instanceof ApiError
          ? error.message
          : 'We could not fetch recommendations for that feeling. Please try again.',
      );
      return false;
    }
  };

  const toggleSavedCard = async (card: DevotionCard): Promise<void> => {
    const exists = savedCards.some(c => c.id === card.id);

    if (exists) {
      setSavedCards(current => current.filter(c => c.id !== card.id));
      return;
    }

    // Optimistic add
    setSavedCards(current => [card, ...current]);

    if (authToken && lastCheckId) {
      try {
        await devotionsApi.saveDevotionCheck(lastCheckId, authToken);
      } catch {
        // fail silently — card stays saved locally
      }
    }
  };

  const isSaved = (cardId: string) => savedCards.some(c => c.id === cardId);

  // ── Context value ─────────────────────────────────────────────────────────

  const value = useMemo(
    () => ({
      currentUser,
      authToken,
      isInitialising,
      isCatalogLoading,
      isSavedLoading,
      authMessage,
      authMessageTone,
      selectedFeelings,
      feelingsCatalog,
      devotionCards,
      savedCards,
      login,
      loginAsGuest,
      signup,
      logout,
      deleteAccount,
      refreshProfile,
      clearAuthMessage,
      toggleFeeling,
      clearSelectedFeelings,
      generateDevotions,
      toggleSavedCard,
      isSaved,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [authMessage, authMessageTone, authToken, currentUser, devotionCards, feelingsCatalog, isCatalogLoading, isInitialising, isSavedLoading, savedCards, selectedFeelings],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within AppProvider');
  }
  return context;
}

export {AppProvider, useAppContext};
