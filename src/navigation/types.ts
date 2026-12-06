import type { NavigatorScreenParams } from '@react-navigation/native';
import type { CanonicalMuscleId } from '../domain/types';

export type HistorySubTab = 'workouts' | 'calendar' | 'stats';
export type BodySubTab = 'weight' | 'measure';

export type MainTabParamList = {
  Today: undefined;
  Train: undefined;
  History:
    | {
        initialTab?: HistorySubTab;
        focusMuscles?: boolean;
        focusMuscle?: CanonicalMuscleId;
        initialAtlasMode?: 'volume' | 'recovery';
      }
    | undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  WorkoutLogger: { id: string };
  WorkoutDetail: { workoutId: string };
  Body: { initialTab?: BodySubTab } | undefined;
  Profile: undefined;
  Onboarding: { isReplay?: boolean } | undefined;
  Settings: undefined;
  SplitManager: undefined;
  ExerciseLibrary: undefined;
  PRsList: undefined;
  ComponentGallery: undefined;
};
