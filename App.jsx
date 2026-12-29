import * as React from "react";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Provider as PaperProvider, MD3LightTheme } from "react-native-paper";
import { ActivityIndicator, View } from "react-native";
import { useFonts, Poppins_400Regular, Poppins_600SemiBold, Poppins_700Bold } from "@expo-google-fonts/poppins";
import { CattleColors } from "./styles/colors";
import { cattlePaperTheme } from "./styles/paperTheme";
import { SafeAreaProvider } from "react-native-safe-area-context";
import LoginScreen from "./screens/LoginScreen";
import VerifyUserScreen from "./screens/VerifyUserScreen";
import RematesListScreen from "./screens/RematesListScreen";
import RemateDetailScreen from "./screens/RemateDetailScreen";
import LoteListScreen from "./screens/LoteListScreen";
import HomeScreen from "./screens/HomeScreen";
import PendingApprovalScreen from "./screens/PendingApprovalScreen";
import AdminPanelScreen from "./screens/AdminPanelScreen";
import RemateEnVivoScreen from "./modules/remateEnVivo/screens/RemateEnVivoScreen";
import MisLotesGanadosScreen from "./screens/MisLotesGanadosScreen";
import LiquidacionScreen from "./screens/LiquidacionScreen";
import MisLotesGanadosDetalleScreen from "./screens/MisLotesGanadosDetalleScreen";
import BitacoraAdjudicacionScreen from "./screens/BitacoraAdjudicacionScreen";
import useOutbidWatcher from "./hook/useOutbidWatcher";
import usePushNotifications from "./hook/usePushNotifications";
import { navigationRef } from "./services/navigationRef";

const Stack = createNativeStackNavigator();

const paperTheme = {
  ...cattlePaperTheme,
  fonts: {
    ...MD3LightTheme.fonts,
    displayLarge: { ...MD3LightTheme.fonts.displayLarge, fontFamily: "Poppins_700Bold" },
    displayMedium: { ...MD3LightTheme.fonts.displayMedium, fontFamily: "Poppins_700Bold" },
    displaySmall: { ...MD3LightTheme.fonts.displaySmall, fontFamily: "Poppins_700Bold" },
    headlineLarge: { ...MD3LightTheme.fonts.headlineLarge, fontFamily: "Poppins_700Bold" },
    headlineMedium: { ...MD3LightTheme.fonts.headlineMedium, fontFamily: "Poppins_700Bold" },
    headlineSmall: { ...MD3LightTheme.fonts.headlineSmall, fontFamily: "Poppins_700Bold" },
    titleLarge: { ...MD3LightTheme.fonts.titleLarge, fontFamily: "Poppins_600SemiBold" },
    titleMedium: { ...MD3LightTheme.fonts.titleMedium, fontFamily: "Poppins_600SemiBold" },
    titleSmall: { ...MD3LightTheme.fonts.titleSmall, fontFamily: "Poppins_600SemiBold" },
    labelLarge: { ...MD3LightTheme.fonts.labelLarge, fontFamily: "Poppins_600SemiBold" },
    labelMedium: { ...MD3LightTheme.fonts.labelMedium, fontFamily: "Poppins_600SemiBold" },
    labelSmall: { ...MD3LightTheme.fonts.labelSmall, fontFamily: "Poppins_600SemiBold" },
    bodyLarge: { ...MD3LightTheme.fonts.bodyLarge, fontFamily: "Poppins_400Regular" },
    bodyMedium: { ...MD3LightTheme.fonts.bodyMedium, fontFamily: "Poppins_400Regular" },
    bodySmall: { ...MD3LightTheme.fonts.bodySmall, fontFamily: "Poppins_400Regular" },
  },
};

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: CattleColors.primary,
    background: CattleColors.neutral,
    card: CattleColors.white,
    text: CattleColors.black,
    border: CattleColors.mediumLightGray,
    notification: CattleColors.accent,
  },
};

function AppServicesHost() {
  useOutbidWatcher();
  usePushNotifications();
  return null;
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color={CattleColors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <PaperProvider theme={paperTheme}>
        <NavigationContainer ref={navigationRef} theme={navTheme}>
          <AppServicesHost />
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="VerifyUser" component={VerifyUserScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="RematesList" component={RematesListScreen} />
            <Stack.Screen name="RemateDetail" component={RemateDetailScreen} />
            <Stack.Screen name="LotesList" component={LoteListScreen} />
            <Stack.Screen name="LoteDetail" component={LoteDetailScreenWrapper} />
            <Stack.Screen name="RemateEnVivo" component={RemateEnVivoScreen} />
            <Stack.Screen name="MisLotesGanados" component={MisLotesGanadosScreen} />
            <Stack.Screen name="Liquidacion" component={LiquidacionScreen} />
            <Stack.Screen
              name="MisLotesGanadosDetalle"
              component={MisLotesGanadosDetalleScreen}
            />
            <Stack.Screen name="PendingApproval" component={PendingApprovalScreen} />
            <Stack.Screen name="AdminPanel" component={AdminPanelScreen} />
            <Stack.Screen
              name="BitacoraAdjudicacion"
              component={BitacoraAdjudicacionScreen}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

function LoteDetailScreenWrapper(props) {
  return <HomeScreen {...props} />;
}
