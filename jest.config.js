// The tests must fail when a day is taken from UTC, so they never run in UTC, not even on CI.
process.env.TZ = 'America/New_York';

module.exports = {
  preset: 'react-native',
  setupFiles: ['<rootDir>/jest.setup.js'],
  testPathIgnorePatterns: ['/node_modules/', '/macos/', '/build/'],
  // Under the React Native preset Jest picks uuid's ES module build, which it cannot run.
  moduleNameMapper: {'^uuid$': require.resolve('uuid')},
};
