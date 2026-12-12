import { Newsreader_400Regular } from '@expo-google-fonts/newsreader/400Regular';
import { Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader/400Regular_Italic';
import { Newsreader_500Medium } from '@expo-google-fonts/newsreader/500Medium';
import { useFonts } from 'expo-font';
import { DefaultTheme, type Href, router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import { useNotificationTaps } from '@/lib/notifications';
import { StoreProvider } from '@/lib/store';

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: Colors.background, card: Colors.background },
};

// A tapped notification opens the screen it is about: the feed for a reminder, the inbox for a verse.
const openFromNotification = (url: string) => {
  if (url === '/inbox') router.push('/inbox' as Href);
};

export default function RootLayout() {
  const reduced = useReducedMotion();
  useNotificationTaps(openFromNotification);
  const [fontsLoaded, fontError] = useFonts({ Newsreader_400Regular, Newsreader_400Regular_Italic, Newsreader_500Medium });
  // Hold the first frame until the reading face is ready, so text never swaps fonts on screen.
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.background }}>
      <StoreProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="dark" />
          {/* Screen transitions stay native; reduced motion swaps slides for a fade. */}
          <Stack screenOptions={{ headerShown: false, animation: reduced ? 'fade' : 'default' }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="study/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="note/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="comments/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="send/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="snapshot/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="verse/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="library" options={{ presentation: 'modal' }} />
            <Stack.Screen name="inbox" options={{ presentation: 'modal' }} />
            <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
            <Stack.Screen name="account" options={{ presentation: 'modal' }} />
            <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
            <Stack.Screen name="badge/[id]" options={{ presentation: 'modal' }} />
          </Stack>
        </ThemeProvider>
      </StoreProvider>
    </GestureHandlerRootView>
  );
}
