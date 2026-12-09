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
    readonly scope: 'day' | 'week' | 'month' | 'quarter';
    readonly workoutId?: string;
    readonly anchorDateKey?: string;
    readonly monthKey?: string;
  };
  SmartImport: { readonly initialTab?: 'baselines' | 'history' | 'quick' } | undefined;
  BodyTrend: undefined;
  IronPassport: undefined;
  SettingsVault: undefined;
  DevGallery: undefined;
};
