import React from "react";
import { StyleSheet, View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CategoriesScreen } from "../screens/CategoriesScreen";
import { CategoryItemsScreen } from "../screens/CategoryItemsScreen";
import { ContactsScreen } from "../screens/ContactsScreen";
import { ReportScreen, type ReportStackParamList } from "../screens/ReportScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { colors, radii, typography } from "../theme/tokens";

const Tab = createBottomTabNavigator();
const ReportStack = createNativeStackNavigator<ReportStackParamList>();

function ReportNavigator() {
  return (
    <ReportStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.canvas },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontWeight: "700", fontSize: 19 },
        headerShadowVisible: false
      }}
    >
      <ReportStack.Screen
        name="ReportHome"
        component={ReportScreen}
        options={{ headerShown: false }}
      />
      <ReportStack.Screen
        name="CategoryItems"
        component={CategoryItemsScreen}
        options={({ route }) => ({
          title: route.params.categoryName
        })}
      />
      <ReportStack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: "Settings" }}
      />
    </ReportStack.Navigator>
  );
}

export function RootNavigator() {
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accentOnSoft,
        tabBarInactiveTintColor: colors.inkSecondary,
        tabBarStyle: [
          styles.tabBar,
          { height: 68 + insets.bottom, paddingBottom: Math.max(insets.bottom, 10) }
        ],
        tabBarLabelStyle: styles.tabLabel,
        tabBarIcon: ({ color, focused }) => {
          const iconName =
            route.name === "Report"
              ? focused
                ? "clipboard-text"
                : "clipboard-text-outline"
              : route.name === "Contacts"
                ? focused
                  ? "account-check"
                  : "account-check-outline"
                : focused
                  ? "tag-multiple"
                  : "tag-multiple-outline";
          return (
            <View style={[styles.iconPill, focused && styles.iconPillActive]}>
              <MaterialCommunityIcons name={iconName} size={22} color={color} />
            </View>
          );
        }
      })}
    >
      <Tab.Screen name="Report" component={ReportNavigator} />
      <Tab.Screen name="Contacts" component={ContactsScreen} />
      <Tab.Screen name="Categories" component={CategoriesScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surfaceLow,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
    elevation: 0
  },
  tabLabel: {
    ...typography.label,
    fontSize: 12,
    marginTop: 2
  },
  iconPill: {
    width: 60,
    height: 32,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center"
  },
  iconPillActive: {
    backgroundColor: colors.accentSoft
  }
});
