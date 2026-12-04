# HAKI — Health Connect & Wearable Integration Architecture

## 1. Executive Strategy

HAKI is a precision-oriented fitness application. In accordance with the core design foundation:
> **Hard Invariant:** No UI for any integration that does not return real data. No placeholder tiles, no invented values, no speculative recovery predictions.

This document defines the technical interface and permission architecture for integrating Google Health Connect on Android.

---

## 2. Platform Assessment: Google Health Connect

Health Connect is Google's unified on-device health data hub for Android (built into Android 14+; standalone system app on Android 9–13).

### Target Capabilities
| Metric | Health Connect Record Type | Purpose in HAKI |
| :--- | :--- | :--- |
| **Daily Step Count** | `androidx.health.connect.client.records.StepsRecord` | Baseline daily physical activity tracking |
| **Resting Heart Rate** | `androidx.health.connect.client.records.RestingHeartRateRecord` | Long-term cardiovascular recovery baseline |
| **Sleep Duration** | `androidx.health.connect.client.records.SleepSessionRecord` | Sleep quality and duration context |
| **Active Energy** | `androidx.health.connect.client.records.ActiveCaloriesBurnedRecord` | Energy expenditure context (TDEE verification) |

---

## 3. Data Source Interface (`DataSourceAdapter`)

All external health data ingested into HAKI must implement the strict TypeScript/JavaScript interface below:

```typescript
export interface HealthDataRecord {
  id: string;                         // Canonical GUID
  metricType: 'steps' | 'resting_hr' | 'sleep' | 'active_energy';
  value: number;                      // Canonical value (steps, bpm, minutes, kcal)
  unit: string;                       // 'steps' | 'bpm' | 'min' | 'kcal'
  startTime: string;                  // ISO 8601 UTC timestamp
  endTime: string;                    // ISO 8601 UTC timestamp
  sourceApp: string;                  // Package name (e.g. 'com.google.android.apps.fitness')
  sourceLabel: string;                // User-facing source (e.g. 'Health Connect', 'Google Fit')
  classification: 'recorded';         // Always strictly 'recorded'
  syncedAt: string;                   // ISO 8601 UTC timestamp
}

export interface HealthSyncStatus {
  provider: 'health_connect' | 'manual';
  status: 'synced' | 'syncing' | 'permission_required' | 'unavailable' | 'error';
  lastSyncTimestamp: string | null;
  errorMessage?: string;
  grantedPermissions: string[];
}
```

---

## 4. Permission Model & Graceful Degradation

### Android 14 Permission Contract
```xml
<!-- AndroidManifest.xml -->
<uses-permission android:name="android.permission.health.READ_STEPS"/>
<uses-permission android:name="android.permission.health.READ_RESTING_HEART_RATE"/>
<uses-permission android:name="android.permission.health.READ_SLEEP"/>
<uses-permission android:name="android.permission.health.READ_ACTIVE_CALORIES_BURNED"/>
```

### Flow Lifecycle
```mermaid
flowchart TD
    A["User triggers 'Connect Health Data' in Profile"] --> B{"Health Connect Installed?"}
    B -- No --> C["Direct user to Google Play to install Health Connect"]
    B -- Yes --> D["Request HealthPermissions Contract"]
    D --> E{"Permissions Granted?"}
    E -- Denied --> F["Graceful fallback: Status remains 'manual', no UI noise"]
    E -- Granted --> G["Fetch last 7 days of records"]
    G --> H["Ingest with explicit 'RECORDED' tag & Source Label"]
```

### Invariants
1. **Never block app launch:** Health Connect checks run asynchronously off the main thread.
2. **Never invent data:** If permission is denied or a wearable is disconnected, HAKI shows nothing for that metric. Never show `0 steps` when data was simply not granted.
3. **Canonical storage:** All external data is stored in the local SQLite/durable store alongside its source metadata.

