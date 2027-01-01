type AppEnv = 'local' | 'dev' | 'prod';

const APP_ENV: AppEnv = 'local';

const BASE_URLS: Record<AppEnv, string> = {
  local: 'http://127.0.0.1:8000',
  dev: 'https://test-api.truthoverlies.cloud',
  prod: 'https://api.truthoverlies.cloud',
};

// Shown on the login screen, so it's clear which server the app is using.
const ENV_LABELS: Record<AppEnv, string | null> = {
  local: 'LOCAL',
  dev: 'TEST',
  prod: null,
};

export const ENV_LABEL = ENV_LABELS[APP_ENV];
export const BASE_URL = BASE_URLS[APP_ENV];
export const API_BASE = `${BASE_URL}/api`;
