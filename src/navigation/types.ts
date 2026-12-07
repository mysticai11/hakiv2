export type MainTabParamList = {
  Train: undefined;
  Programs: undefined;
  History: undefined;
};

export type RootStackParamList = {
  Onboarding: undefined;
  MainTabs: undefined;
  ActiveWorkoutModal: undefined;
  SplitSimulator: undefined;
  MesocyclePlanner: undefined;
  ExerciseLibrary: undefined;
  LiftDossier: { readonly exerciseId: string };
  WorkoutDetail: { readonly workoutId: string };
  PosterStudio: {
    readonly scope: 'day' | 'week' | 'month';
    readonly workoutId?: string;
    readonly anchorDateKey?: string;
    readonly monthKey?: string;
  };
  BodyTrend: undefined;
  IronPassport: undefined;
  SettingsVault: undefined;
  DevGallery: undefined;
};
