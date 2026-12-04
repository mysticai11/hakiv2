const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Strictly quarantine legacy-reference from Metro bundler resolution
const legacyPattern = new RegExp(
  `${path.resolve(__dirname, 'legacy-reference').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[/\\\\].*`
);

const existingBlockList = config.resolver.blockList;
config.resolver.blockList = Array.isArray(existingBlockList)
  ? [...existingBlockList, legacyPattern]
  : existingBlockList
    ? [existingBlockList, legacyPattern]
    : [legacyPattern];

module.exports = config;
