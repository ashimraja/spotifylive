import { Platform } from 'react-native';

/**
 * Address of the Express backend. After deploying, put your Vercel URL in
 * PRODUCTION_API_URL and rebuild. It can also be changed in the app under
 * Settings > Server address, which wins over the values here.
 *
 * Nothing secret belongs in this file: the YouTube key stays on the server.
 */
const PRODUCTION_API_URL = '';

/** The Android emulator reaches the development machine through 10.0.2.2. */
const DEVELOPMENT_API_URL = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';

export const DEFAULT_API_URL = PRODUCTION_API_URL || (__DEV__ ? DEVELOPMENT_API_URL : '');
