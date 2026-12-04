import {Platform} from 'react-native';

import request from './client';

export function registerDevice(deviceToken: string, token: string) {
  return request<void>('/push-devices', {
    method: 'POST',
    body: JSON.stringify({token: deviceToken, platform: Platform.OS}),
  }, token);
}

export function reportNotificationOpened(notificationId: string, token: string) {
  return request<void>(`/push-notifications/${notificationId}/opened`, {method: 'POST'}, token);
}

export type NotificationGroup = {id: string; name: string; subscribed: boolean};

export function getNotificationGroups(token: string) {
  return request<NotificationGroup[]>('/notification-groups', {}, token);
}

export function setGroupSubscription(groupId: string, subscribed: boolean, token: string) {
  return request<void>(`/notification-groups/${groupId}`, {
    method: 'PATCH',
    body: JSON.stringify({subscribed}),
  }, token);
}
