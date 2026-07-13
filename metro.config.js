const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// Make sure input matches the exact path to your global.css
module.exports = withNativeWind(config, { input: "./src/global.css" });