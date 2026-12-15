// The iOS Google OAuth callback is tied to the public client ID for this build.
module.exports = function configure({ config }) {
  const iosClientId = process.env.EXPO_PUBLIC_GMAIL_IOS_CLIENT_ID?.trim();
  const plugins = [...(config.plugins ?? []), "expo-background-task"];
  if (iosClientId) {
    plugins.push([
      "@react-native-google-signin/google-signin",
      {
        iosUrlScheme: iosClientId.split(".").reverse().join("."),
      },
    ]);
  }
  return { ...config, plugins };
};
