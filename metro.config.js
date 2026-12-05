const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

const existingBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : config.resolver.blockList
    ? [config.resolver.blockList]
    : [];

config.resolver.blockList = [
  ...existingBlockList,
  // Exclude Jest test/spec files so Expo Router's require.context on app/ never bundles test dependencies
  /\.(?:test|spec)\.[jt]sx?$/,
];

module.exports = config;
