/* eslint-env jest */
// Stand-ins for native modules. SQLite is real: the same SQL runs on Node's engine.

jest.mock('@op-engineering/op-sqlite', () => {
  const { openNodeDatabase } = require('./nodeSqlite');
  return { open: () => openNodeDatabase() };
});

jest.mock('react-native-nitro-player', () => require('react-native-nitro-player/mock'));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/documents',
  exists: jest.fn(async () => false),
  getFSInfo: jest.fn(async () => ({ freeSpace: 5e9, totalSpace: 6e10 })),
  mkdir: jest.fn(async () => {}),
  moveFile: jest.fn(async () => {}),
  readDir: jest.fn(async () => []),
  stat: jest.fn(async () => ({ size: 0 })),
  stopDownload: jest.fn(),
  unlink: jest.fn(async () => {}),
  downloadFile: jest.fn(() => ({ jobId: 1, promise: new Promise(() => {}) })),
}));

jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  keepLocalCopy: jest.fn(),
  types: { audio: 'audio/*' },
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: error => typeof error?.code === 'string',
}));

jest.mock('react-native-webview', () => {
  const { View } = require('react-native');
  return { WebView: props => require('react').createElement(View, { ...props, testID: 'webview' }) };
});

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../../specs/NativeAudioMetadata', () => ({ __esModule: true, default: { read: jest.fn() } }));
