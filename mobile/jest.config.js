module.exports = {
  preset: '@react-native/jest-preset',
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)'],
  setupFiles: ['./__tests__/helpers/nativeMocks.js'],
  // Jest does not run the package's .mjs files.
  moduleNameMapper: { '^lucide-react-native/icons/(.*)$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js' },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native|@react-navigation|@react-native-documents|@op-engineering|@dr\\.pogodin|lucide-react-native))',
  ],
};
