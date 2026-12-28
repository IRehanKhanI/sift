import React from "react";
import { StyleSheet } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CategoriesScreen } from "../screens/CategoriesScreen";
import { CategoryItemsScreen } from "../screens/CategoryItemsScreen";
import { ContactsScreen } from "../screens/ContactsScreen";
import { ReportScreen, type ReportStackParamList } from "../screens/ReportScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { colors, typography } from "../theme/tokens";

const Tab = createBottomTabNavigator();
const ReportStack = createNativeStackNavigator<ReportStackParamList>();

function ReportNavigator() {
  return (
    <ReportStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.canvas },
        headerTintColor: colors.ink,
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
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.inkTertiary,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarIcon: ({ color, size }) => {
          const iconName =
            route.name === "Report"
              ? "clipboard-list-outline"
              : route.name === "Contacts"
                ? "account-check-outline"
                : "tag-multiple-outline";
          return <MaterialCommunityIcons name={iconName} size={size} color={color} />;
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
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    height: 64,
    paddingTop: 6,
    paddingBottom: 8
  },
  tabLabel: {
    ...typography.label,
    fontSize: 11
  }
});
