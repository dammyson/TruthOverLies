import {useEffect} from 'react';
import {Alert, PermissionsAndroid, Platform} from 'react-native';
import {getApps} from '@react-native-firebase/app';
import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  type RemoteMessage,
} from '@react-native-firebase/messaging';

import {registerDevice, reportNotificationOpened} from '../api/notifications';

// False until the Firebase config files are added to the native projects.
const isConfigured = () => getApps().length > 0;

async function askPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Before Android 13, notifications are allowed by default.
    if (Number(Platform.Version) < 33) return true;
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  const status = await requestPermission(getMessaging());
  return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
}

/** While someone is signed in, lets this phone receive the notifications sent from the admin. */
export function usePushNotifications(authToken: string | null) {
  useEffect(() => {
    if (!authToken || !isConfigured()) return;
    const messaging = getMessaging();
    let signedIn = true;
    let allowed = false;

    const save = (deviceToken: string) => {
      // iOS hands out tokens even to people who said no to notifications.
      if (signedIn && allowed) registerDevice(deviceToken, authToken).catch(() => {});
    };
    const opened = (message: RemoteMessage | null) => {
      const id = message?.data?.notification_id;
      if (id) reportNotificationOpened(String(id), authToken).catch(() => {});
    };

    askPermission()
      .then(async granted => {
        allowed = granted;
        if (allowed && signedIn) save(await getToken(messaging));
      })
      .catch(error => console.warn('[push] could not register this device', error));
    getInitialNotification(messaging).then(opened).catch(() => {});

    const unsubscribe = [
      onTokenRefresh(messaging, save),
      onNotificationOpenedApp(messaging, opened),
      onMessage(messaging, message => {
        // iOS shows its own banner while the app is open (see firebase.json); Android shows nothing.
        if (Platform.OS === 'android' && message.notification) {
          Alert.alert(message.notification.title ?? '', message.notification.body);
        }
      }),
    ];
    return () => {
      signedIn = false;
      unsubscribe.forEach(stop => stop());
    };
  }, [authToken]);
}

/** Stops notifications to this phone after signing out. The API drops the dead token on its next send. */
export function forgetThisDevice() {
  if (isConfigured()) deleteToken(getMessaging()).catch(() => {});
}
