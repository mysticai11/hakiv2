import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Today: undefined;
  Train: undefined;
  History: { initialSection?: 'sessions' | 'body' } | undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  WorkoutLogger: { id: string };
  ComponentGallery: undefined;
};
