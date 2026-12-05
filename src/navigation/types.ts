import type { NavigatorScreenParams } from '@react-navigation/native';

export type HistorySubTab = 'workouts' | 'calendar' | 'stats';
export type BodySubTab = 'weight' | 'measure';

export type MainTabParamList = {
  Today: undefined;
  Train: undefined;
  History: { initialTab?: HistorySubTab; focusMuscles?: boolean } | undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  WorkoutLogger: { id: string };
  WorkoutDetail: { workoutId: string };
  Body: { initialTab?: BodySubTab } | undefined;
  Settings: undefined;
  SplitManager: undefined;
  ExerciseLibrary: undefined;
  PRsList: undefined;
  ComponentGallery: undefined;
};
