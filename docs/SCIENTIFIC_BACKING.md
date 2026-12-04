# HAKI / PEAK — Scientific & Mathematical Foundations

This document details the mathematical, biological, and algorithmic foundations implemented across HAKI's core engines (`src/backend/engines/` and `src/backend/lib/`).

---

## 1. Adaptive Energy Balance & Extended Kalman Filter (EKF) TDEE Estimation

Traditional fitness applications rely on static predictive equations (Harris-Benedict, Mifflin-St Jeor, Katch-McArdle) that fail to capture individual metabolic adaptation, non-exercise physical activity (NEAT) fluctuations, and endocrine downregulation during caloric restriction.

HAKI implements a dynamic state-space model that treats Total Daily Energy Expenditure ($\text{TDEE}_t$) as a latent, time-varying parameter inferred via an Extended Kalman Filter (EKF).

### 1.1 State-Space Formulation

The state vector at day $t$ is:
$$x_t = \begin{bmatrix} W_t \\ \text{TDEE}_t \end{bmatrix}$$
where:
- $W_t$ is true underlying body mass (kg), stripped of transient water weight fluctuations.
- $\text{TDEE}_t$ is true daily metabolic expenditure (kcal/day).

#### State Transition (Process Model)
$$W_{t+1} = W_t + \frac{C_t - \text{TDEE}_t}{\kappa} + w_{W,t}$$
$$\text{TDEE}_{t+1} = \text{TDEE}_t + w_{\text{TDEE},t}$$

where:
- $C_t$ is logged dietary caloric intake on day $t$.
- $\kappa \approx 7700\ \text{kcal/kg}$ is the energy density constant of human tissue change (Wishnofsky constant adjusted for adipose/lean composition).
- $w_{W,t} \sim \mathcal{N}(0, \sigma_W^2)$ represents process noise in bodyweight (intracellular hydration, glycogen storage, digestive transit).
- $w_{\text{TDEE},t} \sim \mathcal{N}(0, \sigma_{\text{TDEE}}^2)$ represents metabolic drift and thermic adaptation.

#### Measurement Model
Scale weight measurements $z_t$ are corrupted by high-frequency water noise:
$$z_t = W_t + v_t, \quad v_t \sim \mathcal{N}(0, R)$$

### 1.2 Kalman Update Equations

1. **Prediction Step:**
   $$\hat{x}_{t|t-1} = F x_{t-1|t-1} + B u_t$$
   $$P_{t|t-1} = F P_{t-1|t-1} F^T + Q$$

2. **Kalman Gain:**
   $$K_t = P_{t|t-1} H^T (H P_{t|t-1} H^T + R)^{-1}$$

3. **Measurement Correction:**
   $$\hat{x}_{t|t} = \hat{x}_{t|t-1} + K_t (z_t - H \hat{x}_{t|t-1})$$
   $$P_{t|t} = (I - K_t H) P_{t|t-1}$$

This eliminates wild daily swings caused by sodium, carbohydrate loading, or cortisol-induced fluid retention, providing a mathematically robust estimate of true metabolic output.

---

## 2. Autoregulatory Double Progression Model (DPM)

HAKI employs an evidence-based Double Progression Model with Reps-in-Reserve (RIR) autoregulation (`src/backend/engines/progression.js` and `src/backend/lib/progression.js`).

### 2.1 Progression Mechanics

For an exercise with designated target rep range $[R_{\min}, R_{\max}]$, target sets $S$, target RIR $\tau_{\text{RIR}}$, and minimum load increment $\Delta m$:

1. **Rep Progression Phase:**
   When working at load $L$:
   $$\forall s \in \{1, \dots, S\}, \quad R_s \ge R_{\min}$$
   If any set $s$ achieves $R_s < R_{\max}$, the algorithm prescribes adding repetitions:
   $$R_{s,\text{target}} = \min(R_s + 1, R_{\max})$$

2. **Load Progression Phase:**
   Load increment is triggered **if and only if**:
   $$\left( \forall s \in \{1, \dots, S\}, \quad R_s \ge R_{\max} \right) \land \left( \text{RIR}_S \ge \tau_{\text{RIR}} \right)$$
   Upon satisfaction:
   $$L_{\text{next}} = L + \Delta m$$
   $$R_{\text{next}} = R_{\min}$$

3. **Failure Guard & Fatigue Disqualification:**
   If a user completes the top repetition count but reports $\text{RIR} = 0$ (muscular failure) when prescribed $\text{RIR} \ge 2$, load progression is disqualified to prevent premature CNS fatigue accumulation.

4. **Deload / Regression Trigger:**
   If for two consecutive microcycles $k$ and $k+1$:
   $$\sum_{s=1}^S R_{s,k} < S \times R_{\min} \quad \text{and} \quad \sum_{s=1}^S R_{s,k+1} < S \times R_{\min}$$
   The engine triggers a proactive deload:
   $$L_{\text{deload}} = L \times 0.90 \quad (-10\%)$$

---

## 3. Dynamic Catchup & Adaptive Volume Redistribution

When a scheduled training session is missed, rigid static programs either drop the volume entirely or condense two full days into an injurious mega-session.

HAKI's Catchup Engine (`src/backend/lib/catchup.js`) redistributes missed volume across the remaining training days of the microcycle subject to strict biomechanical boundary constraints:

### 3.1 Redistribution Constraints
Let $D_{\text{rem}}$ be remaining training days in the current week, $V_{\text{missed}}$ be the missed set volume, and $V_{\text{sched}}(d)$ be the existing scheduled volume on day $d \in D_{\text{rem}}$.

1. **Volume Ceiling per Session:**
   $$V_{\text{sched}}(d) + \Delta V(d) \le V_{\max} \quad (V_{\max} = 20\ \text{sets})$$

2. **Exercise Count Ceiling:**
   $$E_{\text{sched}}(d) + \Delta E(d) \le E_{\max} \quad (E_{\max} = 7\ \text{exercises})$$

3. **Compound Deduplication:**
   When allocating compound vs isolation volume, compound movements are credited fractionally across primary and secondary agonists (e.g. Leg Press credits both Quads and Glutes without artificially doubling the systemic fatigue burden).

4. **Full-Body Fallback Mode:**
   If $\ge 2$ consecutive days are missed and $|D_{\text{rem}}| \le 2$, the engine automatically converts remaining days into full-body preservation sessions targeting Minimum Effective Volume (MEV) for all major muscle groups.

---

## 4. Macronutrient Partitioning & Caloric Target Math

Implemented in `src/backend/engines/nutrition.js`:

### 4.1 Protein Allocation
Derived from Fat-Free Mass (FFM) or total body weight depending on adiposity:
$$P = \begin{cases} 
2.2 \times \text{FFM}_{\text{kg}} & \text{if body fat known} \\
\text{clamp}(1.8 \times M, 2.4 \times M) & \text{hypocaloric phase (cut)} \\
\text{clamp}(1.6 \times M, 2.0 \times M) & \text{hypercaloric phase (bulk)}
\end{cases}$$

### 4.2 Essential Fatty Acids Floor
Hormonal and cellular membrane integrity requires a non-negotiable dietary fat floor:
$$\text{Fat}_{\min} = \max(0.7 \times M_{\text{kg}}, \ 45\ \text{g/day})$$
$$\text{Fat}_{\text{kcal}} = \text{Fat}_{\text{grams}} \times 9\ \text{kcal/g}$$

### 4.3 Carbohydrate Loading
Remaining caloric budget after protein and fat allocations is dedicated to glycogen replenishment and glycolytic training performance:
$$\text{Carbs}_{\text{grams}} = \frac{\text{Target Calories} - (P \times 4 + \text{Fat} \times 9)}{4}$$

---

## 5. Clinical Safety & Rate-of-Loss Guards

Implemented in `src/backend/lib/orchestrator.js` and `src/backend/engines/energy.js`:

1. **Safe Weekly Rate of Weight Loss:**
   $$\Delta W_{\text{week}} \le 0.010 \times W \quad (\le 1.0\%\ \text{bodyweight/week})$$
   Exceeding this boundary triggers safety alerts and caloric floor enforcement to prevent lean mass catabolism and metabolic adaptation.

2. **Medical Clamping:**
   If renal impairment / chronic kidney disease is indicated in user health flags:
   $$\text{Protein}_{\text{target}} \le 2.0\ \text{g/kg}$$
   The orchestrator strictly enforces this limit and flags any conflicting user targets with `MACRO_CONFLICT`.

