# Personalized Career Recommendation Engine: Architecture & Algorithm Design (Revised)

**Project:** AI-Based Education and Career Recommendation System  
**Module:** Module 4 — Hybrid Career Recommendation Engine  
**Document Status:** Revised Architecture & Algorithm Design Specification (Planning & Research Only)  
**Revision:** 2.0 (Task 7.3.5-R)  
**Date:** November 2026  
**Authors:** Final-Year Major Project Team  

---

## 1. Executive Summary & Project Context

Our major project develops an **AI-Based Education and Career Recommendation System** tailored for Indian students across three distinct academic stages:
1. **Class 10 (Secondary / Beginner):** Guiding foundational stream selection (Science, Commerce, Humanities, Vocational).
2. **Class 12 (Higher Secondary / Intermediate):** Guiding undergraduate degree choices, competitive entrance examinations (JEE, NEET, CLAT, CUET, NDA), and statutory eligibility pathways.
3. **College Students (Undergraduate / Advanced):** Guiding direct occupational entry, postgraduate specializations (GATE, CAT, UPSC, GRE), professional licensure, and industry certifications.

We have completed and verified:
- Student authentication and profile management (`Student.js`).
- Academic performance ML service (Colombian Saber Pro benchmark model via Flask).
- Official O\*NET Mini-IP 30 RIASEC interest assessment integration (`RiasecAssessment.js`, `onetService.js`).
- Complete 100-occupation Career Knowledge Base mapped to Indian National Classification of Occupations (NCO-2015) and US O\*NET-SOC (`Career.js`, `careers.json`).
- Seeded, audited, read-only Career REST API and React Career Explorer interface.

### Objective of this Revision (Task 7.3.5-R)
This revised document refines the algorithmic design and architectural blueprint for the **Personalized Career Recommendation Engine**. Specifically, this revision:
- **Decouples Educational Eligibility from Interest Matching:** Replaces arbitrary numeric pathway penalties with an **orthogonal multi-signal output** and discrete categorical pathway classifications.
- **Reframes Composite Weights as Provisional Heuristics:** Clearly distinguishes initial exploratory heuristic baselines from validated models, and proposes a tiered pathway-partitioned ranking paradigm alongside sensitivity analysis.
- **Critically Re-examines RIASEC Matching:** Details the psychometric utility and mathematical limitations of Pearson correlation and Cosine similarity for 6-dimensional vectors, defines degenerate/zero-variance handling, and positions hybrid formulations as experimental hypotheses.
- **Establishes a Transparent Strategy for Missing RIASEC Data:** Completely discards arbitrary secondary formulas for specialized Indian cadres (e.g. Civil Services, Armed Forces), presenting them via an authentic, transparent **Specialized Indian Cadre Protocol**.
- **Corrects All Mathematical Walkthroughs:** Provides exact, step-by-step arithmetic without hand-waving or unstated assumptions, using actual database records and synthetic student personas.
- **Strengthens the O\*NET Benchmarking Plan:** Formalizes benchmark comparison metrics (Spearman's $\rho$, Jaccard@K, NDCG@K) while clearly labeling target thresholds as planned experimental hypotheses.
- **Outlines Input Standardization (Design Only):** Proposes standardized educational stream taxonomies and request-level skill strategies without modifying application schemas.

> [!IMPORTANT]
> **Strict Scope Notice:** This document is **planning, algorithm design, and architectural research only**. In accordance with project governance, zero recommendation code is implemented, zero database schemas are altered, and zero existing application files are modified.

---

## 2. Phase 1 — Existing System Audit & Data Availability Analysis

To ensure an academically defensible and realistic design, we first inspect the actual state of the project's data models and services rather than relying on abstract assumptions.

```mermaid
flowchart TD
    subgraph Storage["MongoDB Collections"]
        S[("students\n(N=16)")]
        R[("riasecassessments\n(N=19)")]
        C[("careers\n(N=100)")]
    end

    subgraph Services["Current Backend Services"]
        AUTH["authService.js\nJWT Sessions"]
        RIASEC_SVC["riasecAssessmentService.js\nMini-IP 30"]
        CAR_SVC["careerService.js\nRead-only REST API"]
        ACAD_SVC["academicPredictionService.js\nProxy to Flask ML"]
    end

    subgraph External["External Systems"]
        FLASK["Flask ML Daemon (:5001)\nSaber Pro XGBoost/Ridge"]
        ONET["O*NET Web Services v2\nResults & Questions API"]
    end

    S --> AUTH
    S --> RIASEC_SVC
    R --> RIASEC_SVC
    RIASEC_SVC --> ONET
    C --> CAR_SVC
    ACAD_SVC --> FLASK
```

### 2.1 Audit of Existing MongoDB Models

#### 1. Student Model (`backend/models/Student.js`)
- **Existing Fields:** `fullName`, `email`, `passwordHash`, `dateOfBirth` (optional Date), `educationLevel` (`"Class 10"` | `"Class 12"` | `"College"`), `institutionName` (optional string), `courseOrStream` (optional string).
- **Critical Audit Finding:** The student model **lacks** structured subject marks/grades, target career domains, technical skills, entrance exam preferences, or standardized GPA. These cannot be assumed to exist in the database; they must be supplied via interactive recommendation request payloads or planned for future schema migrations.

#### 2. RIASEC Assessment Model (`backend/models/RiasecAssessment.js`)
- **Existing Fields:** `student` (ObjectId ref), `status` (`"in_progress"` | `"completed"` | `"abandoned"`), `responses` (array of 30 items with `questionIndex` 1–30, `responseValue` 1–5), `scores` (array of 6 dimension scores: `{ code, title, description, score }`), `resultMetadata`.
- **Score Scale:** For the 30-item Mini-IP (5 items per dimension), raw dimensional scores range from **5 to 25**.
- **Critical Audit Finding:** A student may have zero, one, or multiple assessments. The recommendation engine must resolve the student's *most recent completed assessment*.

#### 3. Academic Prediction Module (`backend/services/academicPredictionService.js` & `ml-service/app.py`)
- **Input Features (Configuration A):** 5 high school test scores (`CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, `ENG.HS` in range $[0, 100]$), `gender`, `birthyear`, and 4 socio-demographic indicators (`int.s`, `comp.s`, `wasm.s`, `car.s`).
- **Output:** Predicted Colombian Saber Pro national exam score (scale $0 - 300$).
- **Persistence:** **None**. Predictions are computed ephemerally via `POST /api/academic/predict`. No exam scores or predictions are stored in MongoDB.
- **Critical Audit Finding:** Saber Pro measures Colombian tertiary competency. It does **not** reflect Indian CBSE/ICSE board marks or Indian GPA. It **must not** be used as an Indian career gatekeeper.

#### 4. Career Knowledge Base (`backend/models/Career.js` & `backend/data/careers.json`)
- **Total Occupations:** Exactly 100 validated Indian and international occupations across 11 domains.
- **Occupational RIASEC Scores:** **93 occupations** contain official O\*NET continuous scores scaled **0 to 100** (`scores.realistic`, `scores.investigative`, etc.) and a primary Holland code (`riasecCode`).
- **Missing Occupational RIASEC Scores:** Exactly **7 occupations** have `scores = null` and `riasecCode = null`. These are authentic specialized Indian cadres:
  1. `university-professor` (Education & Research)
  2. `civil-services-ias-officer` (Law, Government & Public Administration)
  3. `diplomatic-foreign-service-officer` (Law, Government & Public Administration)
  4. `indian-army-commissioned-officer` (Defence, Security & Public Safety)
  5. `indian-air-force-flying-officer` (Defence, Security & Public Safety)
  6. `indian-navy-commissioned-officer` (Defence, Security & Public Safety)
  7. `capf-assistant-commandant` (Defence, Security & Public Safety)
- **Indian Classification (NCO-2015):** 92 occupations possess verified 8-digit NCO codes; 8 modern/emerging roles are classified under Unit Groups or pending formal DGE gazette publication.
- **Educational Pathways:** All 100 occupations have structured data for `class10`, `class12`, and `college`.
- **Verification Status:** 92 occupations are `verified`; 8 occupations are `pending_review`.

### 2.2 Data Availability Matrix

| Feature / Dimension | Available in Student Schema? | Available in RIASEC Assessment? | Available in Career Model? | Required for Recommendations? |
|---|---|---|---|---|
| **Educational Stage** | ✅ `educationLevel` | ❌ | ✅ `class10`, `class12`, `college` | **Mandatory** |
| **Current Stream / Degree** | ⚠️ `courseOrStream` (text) | ❌ | ✅ `relevantStreams`, `relevantDegrees` | **Mandatory** |
| **RIASEC Interest Profile** | ❌ | ✅ `scores` (6 items, 5–25) | ✅ `scores` (6 items, 0–100, 93/100) | **Core Matching** |
| **Subject Affinities** | ❌ (Missing) | ❌ | ✅ `relevantSchoolSubjects` | Highly Desirable |
| **Technical / Soft Skills** | ❌ (Missing) | ❌ | ✅ `skillsAndKnowledge` | Required for College |
| **Entrance Exam Aspirations**| ❌ (Missing) | ❌ | ✅ `entranceExaminations` | Required for Class 12 |
| **Domain Preferences** | ❌ (Missing) | ❌ | ✅ `domain` (11 domains) | Optional Filter |
| **Academic Performance** | ❌ (No DB record) | ❌ | ❌ | Decoupled Indicator |

---

## 3. Phase 2 — Definition of Student Educational Stages & Input Standardization

Because career guidance questions differ radically depending on educational maturity, the system defines three progressive stages.

```mermaid
flowchart LR
    A["Stage A: Class 10\n(Foundation)"] -->|Stream Selection| B["Stage B: Class 12\n(Intermediate)"]
    B -->|Undergrad & Entrance| C["Stage C: College\n(Advanced)"]
    
    subgraph FocusA["Stage A Focus"]
        FA1["Stream Suitability (PCM/PCB/Comm/Hum)"]
        FA2["Subject Interest Alignment"]
        FA3["Long-term Career Exposure"]
    end
    
    subgraph FocusB["Stage B Focus"]
        FB1["Degree Pathways (B.Tech, MBBS, CLAT)"]
        FB2["Competitive Exam Alignment"]
        FB3["Statutory Prerequisite Check"]
    end
    
    subgraph FocusC["Stage C Focus"]
        FC1["Direct Employment Fit"]
        FC2["Technical Skill Gap Analysis"]
        FC3["Postgrad & Licensure (GATE/CAT/UPSC)"]
    end

    A -.-> FocusA
    B -.-> FocusB
    C -.-> FocusC
```

### 3.1 Stage A: Class 10 Students (Beginner Guidance)
- **Decision Focus:** *"Which stream should I choose in Class 11, and which broad career trajectories does each stream unlock?"*
- **Required Inputs (Available Now):** `educationLevel` = `"Class 10"`, completed RIASEC assessment (6 raw scores $\in [5, 25]$).
- **Proposed Optional Interactive Inputs (Request Payload):** `favoriteSubjects` (e.g. `["Mathematics", "Science"]`), `preferredDomains`.
- **Recommendation Output:** Recommendations grouped by Class 11 stream suitability (`career.educationPathways.class10.streamChoices`).

### 3.2 Stage B: Class 12 Students (Intermediate Guidance)
- **Decision Focus:** *"Given my Class 12 stream and subjects, which undergraduate degrees, entrance exams, and professional careers am I eligible for?"*
- **Required Inputs (Available Now):** `educationLevel` = `"Class 12"`, `courseOrStream` (text), completed RIASEC assessment.
- **Proposed Optional Interactive Inputs (Request Payload):** `mandatorySubjects` (e.g. `["Physics", "Chemistry", "Mathematics"]`), `targetedExams` (e.g. `["JEE Main"]`).
- **Recommendation Output:** Clear pathway classification (Eligible vs Prerequisite Gap), entrance examination milestones, and degree pathways.

### 3.3 Stage C: College Students (Advanced Guidance)
- **Decision Focus:** *"Given my specific degree and skills, what career roles match my profile, what certifications do I need, and where are my skill gaps?"*
- **Required Inputs (Available Now):** `educationLevel` = `"College"`, `courseOrStream` (degree title), completed RIASEC assessment.
- **Proposed Optional Interactive Inputs (Request Payload):** `studentSkills` (array of technical/soft skills), `careerOrientation` (`"Corporate"` | `"Public Sector / Civil Services"` | `"Research"`).
- **Recommendation Output:** Direct occupational alignment, skill gap analysis, required statutory qualifications, and certifications.

### 3.4 Educational Stream Input Standardization (Design Only)
In `Student.js`, `courseOrStream` is currently a free-text string. To prevent ambiguity (e.g., distinguishing "Non-Medical Science" from "Medical Science"), we propose a standardized taxonomy for future UI/payload integration without modifying the database schema:

```json
{
  "standardClass12Streams": [
    { "code": "SCI_PCM", "label": "Science — Physics, Chemistry, Mathematics" },
    { "code": "SCI_PCB", "label": "Science — Physics, Chemistry, Biology" },
    { "code": "SCI_PCMB", "label": "Science — Physics, Chemistry, Mathematics, Biology" },
    { "code": "COMM_MATH", "label": "Commerce with Mathematics" },
    { "code": "COMM_NO_MATH", "label": "Commerce without Mathematics" },
    { "code": "ARTS_HUM", "label": "Arts / Humanities" },
    { "code": "VOCATIONAL", "label": "Vocational / Technical Stream" },
    { "code": "OTHER", "label": "Other / Interdisciplinary" },
    { "code": "NOT_SPECIFIED", "label": "Not Specified" }
  ]
}
```
*Handling Combinations & Fallbacks:* When a student provides free text, a simple keyword parser maps common variations (e.g., "PCM", "Non-Medical") to `SCI_PCM`. If unrecognized or omitted, the system falls back to `NOT_SPECIFIED`, marking pathway status as `verification_required_provisional` rather than guessing.

### 3.5 Skills Input Strategy (Design Only)
- **Design Principle:** Skills are accepted via the **recommendation request payload** (`POST /api/recommendations` with `{ declaredSkills: [...] }`) rather than stored permanently in `Student.js`.
- **Rationale:**
  1. High school students rarely have formal technical skills; requiring them in the profile creates unnecessary friction.
  2. College students' technical skills evolve rapidly; ephemeral request-level input enables interactive "what-if" testing (e.g. seeing how adding "React" shifts recommendations) without database mutations.
  3. Preserves database schema immutability during Module 4 development.

---

## 4. Phase 3 — Recommendation Pipeline Architecture (Revised)

We replace arbitrary blended scores with an **Orthogonal Multi-Signal Architecture**. The recommendation engine executes a 6-stage pipeline where psychometric interest matching and educational pathway analysis remain completely separate.

```mermaid
flowchart TD
    INPUT["Student Profile & Assessment State"] --> S1["Stage 1: Input & Completeness Check"]
    
    subgraph ParallelEvaluation["Orthogonal Evaluation Signals"]
        S2["Stage 2: Pathway & Eligibility Evaluation\n(Discrete Categorical Classification)"]
        S3["Stage 3: RIASEC Interest Congruence\n(Pearson r & Vector Metrics)"]
        SKILL["Skill Overlap Analysis\n(Jaccard Index on Request Skills)"]
        PREF["Domain Preference Match\n(Exact / Cross-Domain)"]
        ACAD["Academic Readiness Indicator\n(Decoupled Saber Pro ML Signal)"]
    end
    
    S1 --> ParallelEvaluation
    
    S2 --> S5["Stage 5: Tiered Pathway Ranking\n(or Configurable Composite)"]
    S3 --> S5
    SKILL --> S5
    PREF --> S5
    
    S5 --> S6["Stage 6: Deterministic Explanation Engine\n(Factual Database Mapping)"]
    ACAD -.->|Standalone Insight| S6
    
    S6 --> OUTPUT["Final Ranked Output with Orthogonal Signals"]
```

---

### Stage 1: Profile Completeness & Confidence Weighting
The engine calculates a **Data Completeness Index ($DCI \in [0, 1]$)**:
$$DCI = 0.40 \cdot I_{\text{riasec}} + 0.25 \cdot I_{\text{stream}} + 0.15 \cdot I_{\text{level}} + 0.10 \cdot I_{\text{institution}} + 0.10 \cdot I_{\text{dob}}$$
Where $I_x \in \{0, 1\}$ indicates the presence of valid data.
- If $I_{\text{riasec}} = 0$, the engine enters **Pathway Exploratory Mode**: $S_{\text{interest}}$ is reported as `null`, and careers are displayed strictly by pathway suitability and domain browsing, accompanied by a prominent prompt to take the RIASEC assessment.

---

### Stage 2: Educational Pathway & Statutory Eligibility Evaluation

> [!IMPORTANT]
> **Methodological Correction:** In the previous draft, arbitrary numeric values (100, 85, 70, 50, 15) were blended into the career interest score. This has been **completely eliminated**. Interest and legal eligibility are fundamentally orthogonal. A student with high interest in Cardiology who studied Commerce has high interest but zero current eligibility; blending them into a single score of "45%" corrupts both metrics.

The revised system assigns every occupation to one of **5 discrete categorical pathway states**, accompanied by verified regulatory evidence:

```mermaid
stateDiagram-v2
    [*] --> IncompleteData: Student stream unspecified / Career pending review
    [*] --> PathwayCheck: Valid student stream & verified career
    
    PathwayCheck --> eligible_direct_pathway: Baseline degree & prerequisites currently met
    PathwayCheck --> pathway_compatible_education_required: Current stream qualifies for required degree
    PathwayCheck --> exam_gated_open_stream: Open across streams via national competitive exam
    PathwayCheck --> prerequisite_gap_ineligible_stream: Current stream does not meet mandatory prerequisites
    PathwayCheck --> verification_required_provisional: Career data pending formal gazette verification
```

#### Definitions of the 5 Pathway States:
1. **`eligible_direct_pathway` (Directly Eligible):**
   - The student currently holds the required educational degree or qualification (e.g. a B.Tech graduate evaluating `software-engineer`, or a Class 10 student evaluating ITI vocational apprentice roles).
2. **`pathway_compatible_education_required` (Pathway-Compatible):**
   - The student is in the appropriate stream (e.g. Class 12 Science PCM) that qualifies them to enroll in the mandatory undergraduate degree (e.g. B.Tech / B.Arch).
3. **`exam_gated_open_stream` (Competitive Exam Open Across Streams):**
   - The occupation accepts graduates or Class 12 students of *any* academic stream, provided they clear a statutory competitive examination (e.g. UPSC CSE for `civil-services-ias-officer`, CLAT for `advocate-litigation-lawyer`, or NDA for defense cadres).
4. **`prerequisite_gap_ineligible_stream` (Prerequisite Gap):**
   - The student's current stream does not fulfill a mandatory statutory prerequisite (e.g. Class 12 Commerce evaluating `cardiologist`, which mandates Class 12 Physics, Chemistry, and Biology under National Medical Commission regulations).
   - *System Behavior:* The career is **never silently hidden**, but clearly labeled with the exact prerequisite gap and required bridge pathways.
5. **`verification_required_provisional` (Verification Required):**
   - Applied when career data is marked `pending_review` in the knowledge base, or student stream is ambiguous (`NOT_SPECIFIED`).
   - *Mandatory Cautious Wording:* *"Provisional pathway guidance based on preliminary occupational data. Authoritative statutory criteria must be verified via official regulatory notifications."*

---

### Stage 3: RIASEC Interest Matching Methodology

#### The Psychometric Challenge
- **Student Profile:** Vector $\mathbf{S} = [S_R, S_I, S_A, S_S, S_E, S_C]$ where $S_d \in [5, 25]$.
- **Occupational Profile:** Vector $\mathbf{O} = [O_R, O_I, O_A, O_S, O_E, O_C]$ where $O_d \in [0, 100]$.

#### Step 1: Min-Max Rescaling of Student Scores
We rescale the raw student score into a standard $[0, 100]$ interval:
$$\hat{S}_d = \frac{S_d - 5}{25 - 5} \times 100 = \frac{S_d - 5}{20} \times 100 \in [0, 100]$$

#### Step 2: Critical Evaluation of Matching Functions

##### 1. Pearson Correlation ($r$)
$$r(\mathbf{\hat{S}}, \mathbf{O}) = \frac{\sum_{d=1}^6 (\hat{S}_d - \bar{S})(O_d - \bar{O})}{\sqrt{\sum_{d=1}^6 (\hat{S}_d - \bar{S})^2 \cdot \sum_{d=1}^6 (O_d - \bar{O})^2}} \in [-1, 1]$$
- **Why it is useful:** Centering scores around the mean ($\hat{S}_d - \bar{S}$) subtracts the student's personal response bias (e.g., acquiescence bias where a student answers 4 or 5 to everything). It measures the *relative shape* of vocational interests.
- **Limitations for $N = 6$:** With only 6 data points, Pearson $r$ is sensitive to single-dimension shifts.
- **Zero Variance / Flat Profiles:** If a student gives the same response to all items (e.g., all 3s), the variance $\sigma_S^2 = 0$. In this case, Pearson correlation involves division by zero ($0/0$) and is **mathematically undefined**.

##### 2. Cosine Similarity ($\cos \theta$)
$$\cos(\theta) = \frac{\mathbf{\hat{S}} \cdot \mathbf{O}}{\|\mathbf{\hat{S}}\|_2 \|\mathbf{O}\|_2} = \frac{\sum_{d=1}^6 \hat{S}_d \cdot O_d}{\sqrt{\sum_{d=1}^6 \hat{S}_d^2} \cdot \sqrt{\sum_{d=1}^6 O_d^2}} \in [0, 1]$$
- **Why it is useful:** Measures angular alignment in 6-dimensional space. It is insensitive to uniform scalar magnification ($\mathbf{u} = c\mathbf{v} \implies \cos = 1$), but preserves magnitude differences across dimensions.
- **Limitations:** Because all rescaled scores are non-negative ($\ge 0$), cosine values in RIASEC space are restricted to the positive hyperoctant, clustering in a narrow band ($0.70 - 0.99$), which compresses differentiation between careers.

##### 3. The 60/40 Hybrid Combination
The previously proposed blend $S_{\text{interest}} = 0.60 \cdot ICS_{\text{pearson}} + 0.40 \cdot ICS_{\text{cosine}}$ was an intuitive attempt to combine shape sensitivity with vector alignment.
- **Methodological Status:** This 60/40 weighting is **provisional and unvalidated**. It is not established by psychometric literature and must be treated as an **experimental candidate** to be evaluated against pure Pearson, pure Cosine, and Standardized Euclidean distance in Task 7.3.7.

#### Recommended Starting Baseline for Implementation
We adopt **Centered Pearson Correlation as the Primary Baseline**, augmented with robust degenerate-case handling:
$$ICS_{\text{pearson}} = \left( \frac{r + 1}{2} \right) \times 100 \in [0, 100]$$

#### Degenerate & Zero-Variance Profile Handling:
1. **Flat Profile Detection ($\sigma_S < 1.0$):**
   - When a student's responses lack variance, Pearson correlation is bypassed.
   - The system switches to **Cosine Similarity** or Top-Letter matching, and appends an informational alert:
     *"Your assessment responses show equal interest across all areas. Consider retaking the assessment with greater distinction between activities you enjoy and dislike."*
2. **Missing Occupational Scores (7 Indian Cadres):**
   - Described in Section 5 below. $S_{\text{interest}}$ is set to `null` with zero fabrication.

---

### Stage 4: Official O\*NET Benchmark Integration

The official O\*NET API v2 provides a Matching Careers endpoint:
`GET /mnm/interestprofiler/careers?answers={30_char_string}&zone={1-5}`
or
`GET /mnm/interestprofiler/careers?realistic={r}&investigative={i}&...&zone={zone}`

#### Data Characteristics & Scope:
- **Input:** Requires the 30-character answer string or 6 interest scores, plus the mandatory `zone` parameter (Job Zone 1 to 5).
- **Output:** Returns matching US SOC occupations with categorical fit levels: `"Best"`, `"Great"`, or `"Good"`.
- **Coverage:** Covers 93 of our 100 occupations. It **does not cover** the 7 custom Indian cadres.

#### Role in System Architecture: Validation Oracle, Not Runtime Dependency
- **Why it is NOT a live runtime dependency:**
  1. Live HTTP requests introduce 500ms–2500ms latency.
  2. Susceptible to external API downtime, rate limits (HTTP 429), or network timeouts.
  3. Lacks awareness of Indian statutory stream prerequisites.
- **Architectural Role:**
  An **Offline Validation Oracle** used during system evaluation (Task 7.3.7) to benchmark our local algorithmic rankings against official US Department of Labor psychometric classifications.

---

### Stage 5: Career Ranking Paradigms & Provisional Heuristic Weights

We define two distinct ranking paradigms for implementation and evaluation:

```mermaid
flowchart TD
    subgraph ParadigmA["Paradigm A: Tiered Pathway Partitioning (Recommended)"]
        T1["Tier 1: Eligible & Pathway-Compatible Careers\n(Sorted purely by S_interest)"]
        T2["Tier 2: Exam-Gated Pathways (Open Across Streams)\n(Sorted by S_interest / Domain)"]
        T3["Tier 3: Prerequisite Gap (Informational)\n(Sorted by S_interest, flagged with required bridge)"]
        T4["Special Track: Specialized Indian Public/Defence Cadres\n(Sorted by Pathway Readiness & Domain Match)"]
    end

    subgraph ParadigmB["Paradigm B: Configurable Composite Index (Experimental Baseline)"]
        COMP["Composite Score = w_int*S_int + w_skill*S_skill + w_pref*S_pref\n(Subject to Sensitivity Analysis)"]
    end
```

#### Paradigm A: Tiered Pathway Partitioning (Recommended Primary Mode)
Instead of blending pathway eligibility into interest scores, the system partitions results into clean operational tiers:
- **Tier 1 (Directly Eligible & Pathway-Compatible):** Occupations where the student meets current or stream prerequisites. Ranked **100% by pure interest congruence ($S_{\text{interest}}$)**.
- **Tier 2 (Exam-Gated Pathways):** Occupations open across streams via national exams (e.g. UPSC, CLAT). Ranked by $S_{\text{interest}}$ and clearly flagged with exam requirements.
- **Tier 3 (Prerequisite Gap):** Occupations where the student has high interest but lacks stream prerequisites. Displayed with bridge pathway guidance.
- **Dedicated Track (Specialized Indian Cadres):** Displayed with pathway milestones (see Section 5).

#### Paradigm B: Configurable Multi-Attribute Index (Heuristic Baseline for Single-List Sorting)
If a single composite sorting index is requested by the UI, we specify:
$$Score_{\text{heuristic}} = w_{\text{int}} \cdot S_{\text{interest}} + w_{\text{skill}} \cdot S_{\text{skills}} + w_{\text{pref}} \cdot S_{\text{pref}}$$
Where $w_{\text{int}} + w_{\text{skill}} + w_{\text{pref}} = 1.0$.

> [!WARNING]
> **Provisional Status Notice:** All proposed weights are **unvalidated heuristic starting baselines**. They are not scientifically established and must not be presented as optimal.

##### Provisional Baseline Weights by Stage:
| Stage | $w_{\text{int}}$ (Interest) | $w_{\text{skill}}$ (Skills) | $w_{\text{pref}}$ (Preference) | Rationale for Variation |
|---|---|---|---|---|
| **Class 10** | **0.80** | **0.00** | **0.20** | High school students have no formal industry skills; interest and broad domain affinity dominate. |
| **Class 12** | **0.70** | **0.10** | **0.20** | Entrance exam alignment begins; basic skills may emerge. |
| **College** | **0.50** | **0.35** | **0.15** | Industry technical skills and practical market qualifications carry heavy weight. |

*Dynamic Skill Reallocation:* When a student provides no skills (common in Class 10/12), $w_{\text{skill}}$ is dynamically reallocated to $w_{\text{int}}$ ($90\%$) and $w_{\text{pref}}$ ($10\%$).

##### Sensitivity Analysis Framework:
To evaluate ranking stability, the system will test weight perturbations during validation:
$$w_{\text{int}} \in [0.40, 0.90], \quad w_{\text{skill}} \in [0.00, 0.40], \quad w_{\text{pref}} \in [0.05, 0.30]$$
The Mean Absolute Rank Shift ($MARS$) measures how sensitive top-10 careers are to weight variations:
$$MARS = \frac{1}{|K|} \sum_{c \in K} |\text{Rank}_{w_1}(c) - \text{Rank}_{w_2}(c)|$$

---

### Stage 6: Deterministic Explanation Framework

Explanations are generated deterministically from verified database fields, avoiding ungrounded AI hallucinations:
```json
{
  "occupationTitle": "Software Engineer",
  "pathwayClassification": {
    "status": "pathway_compatible_education_required",
    "statusLabel": "Pathway-Compatible (Degree Required)",
    "statutoryEvidence": "Requires B.Tech / B.E. in CSE/IT. Class 12 Science (PCM) fulfills mandatory entrance eligibility."
  },
  "interestAnalysis": {
    "score": 98.8,
    "topAlignedDimensions": ["Investigative", "Conventional"],
    "summary": "Your high Investigative (23/25) and Conventional (20/25) scores match this career's analytical and structured systems profile."
  },
  "entranceExaminations": [
    { "name": "JEE Main", "conductingBody": "National Testing Agency (NTA)" },
    { "name": "JEE Advanced", "conductingBody": "IIT Joint Admission Board (JAB)" }
  ],
  "actionableGuidance": "Focus on developing algorithmic logic, algebraic problem solving, and exploratory coding in Python or C++."
}
```

---

## 5. Phase 4 — Strategy for Missing RIASEC Data & Specialized Indian Cadres

### 5.1 Strict Principles for Missing RIASEC Data
1. **Zero Fabrication:** Never assign missing RIASEC scores a value of 0. Never invent synthetic numbers.
2. **Missing RIASEC $\ne$ Low Interest:** Missing interest data represents an *unmeasured attribute*, not disinterest.
3. **No False Equivalence:** A composite score calculated without interest data cannot be mathematically sorted into the same numerical list as careers with genuine RIASEC scores. Doing so is scientifically invalid.

### 5.2 The 7 Specialized Indian Cadres
Our dataset contains 7 authentic Indian occupations lacking US O\*NET RIASEC scores:
1. `university-professor` (College / University Professor)
2. `civil-services-ias-officer` (Civil Services Officer — IAS/IPS/IFS)
3. `diplomatic-foreign-service-officer` (Diplomatic & Foreign Service Officer)
4. `indian-army-commissioned-officer` (Indian Army Commissioned Officer)
5. `indian-air-force-flying-officer` (Indian Air Force Flying Officer / Pilot)
6. `indian-navy-commissioned-officer` (Indian Navy Commissioned Officer)
7. `capf-assistant-commandant` (CAPF Assistant Commandant — BSF/CRPF/CISF)

> [!IMPORTANT]
> **Methodological Correction:** In the previous draft, an arbitrary formula ($0.50 \cdot S_{\text{pathway}} + 0.30 \cdot S_{\text{pref}} + 0.20 \cdot S_{\text{exam}}$) was proposed for these cadres. This has been **completely eliminated**. Fabricating a synthetic score creates a misleading impression that an interest match was computed.

### 5.3 Transparent Specialized Indian Cadre Protocol
Instead of an arbitrary numerical formula, specialized Indian cadres are presented via a **Dedicated Exploration Protocol**:
- **Interest Status:** Explicitly reported as `Not Applicable (Statutory / Exam-Based Cadre)`.
- **Pathway Evaluation:** Evaluated against verified statutory criteria:
  - Minimum educational qualifications (e.g. Any UGC-recognized bachelor's degree for UPSC CSE; Class 12 PCM for Air Force / Navy NDA).
  - Statutory age windows (e.g. 21–32 for UPSC Civil Services; 16.5–19.5 for NDA).
  - Competitive entrance exam milestones (UPSC CSE, NDA, CDS, CAPF AC, UGC NET).
- **User Presentation:**
  - In the UI, these careers appear with a prominent badge: `Specialized Indian Cadre — Competitive Exam Pathway`.
  - In sorted list views, they are clearly marked as `Interest Match: N/A` and sorted within their own section based on educational stage eligibility and student domain preferences.

---

## 6. Phase 5 — Academic Prediction Decoupling Rationale (Reaffirmed)

### 6.1 The Academic Integrity Dilemma
Our project includes a trained Machine Learning service (`ml-service/app.py`) predicting standardized test scores ($0 - 300$) on the **Colombian Saber Pro** dataset.

### 6.2 Why the Academic ML Model Must NOT Filter Career Eligibility
1. **Dataset Bias & Domain Mismatch:** The Colombian ICFES exam measures specific Colombian curriculum competencies and socio-economic variables (`wasm.s`, `car.s`, `stratum`) that have **zero statistical validity** in Indian CBSE, ICSE, or State Board contexts.
2. **Discriminatory Gatekeeping:** Academic performance fluctuates; penalizing a student's vocational options because an ML model predicted a modest test score is unethical and pedagogically destructive.
3. **Legal Regulatory Contradiction:** In India, career eligibility is dictated by statutory bodies (UGC, AICTE, NMC, BCI, UPSC). An AI model has no legal authority to declare a student ineligible.

### 6.3 Decoupled Role: Standalone Academic Preparation Indicator
The Academic ML service operates strictly as an **Independent Developmental Insight**:
- Evaluates academic preparation and standardized test orientation.
- Rendered as an informational card alongside recommendations:
  `"Academic Readiness Signal: Moderate (Based on standardized test stamina indicator)"`
  `"Preparation Note: This career requires rigorous competitive examination preparation in quantitative and analytical reasoning."`
- The core career recommendation engine and interest matching remain **100% independent** of the ML prediction score.

---

## 7. Phase 6 — Proposed Recommendation Algorithm & Corrected Mathematical Walkthroughs

### 7.1 Algorithm Walkthrough & Pseudocode

```text
ALGORITHM: GeneratePersonalizedCareerRecommendations (Revised)
INPUT:
    studentId: String (MongoDB ObjectId)
    requestPayload: {
        declaredSkills?: List[String],
        targetDomain?: String,
        preferredStreams?: List[String]
    }
OUTPUT:
    Ranked list of career recommendations with orthogonal signals and structured explanations

BEGIN
    1. FETCH Student from MongoDB 'students' collection by studentId.
       IF NOT FOUND: THROW NotFoundError("Student not found").
       
    2. FETCH latest completed RiasecAssessment from 'riasecassessments' 
       WHERE student = studentId AND status = 'completed' SORT BY completedAt DESC.
       hasRiasec = (assessment != null && assessment.scores.length == 6)
       
    3. EXTRACT studentStage = student.educationLevel ("Class 10" | "Class 12" | "College").
       EXTRACT studentStream = student.courseOrStream.
       
    4. FETCH all 100 career records from MongoDB 'careers' collection.
       INITIALIZE candidateRecommendations = []

    5. FOR EACH career in careers DO:
           // A. Orthogonal Pathway & Eligibility Classification
           pathwayStatus, statutoryEvidence = ClassifyPathwayEligibility(studentStage, studentStream, career)
           
           // B. RIASEC Interest Congruence Evaluation
           IF hasRiasec AND career.riasec.scores != null AND career.riasec.scores.realistic != null THEN:
               normalizedStudentScores = RescaleTo100(assessment.scores) // Map [5,25] -> [0,100]
               
               // Check for flat profile (zero variance)
               IF StandardDeviation(normalizedStudentScores) < 1.0 THEN:
                   S_interest = ComputeCosineSimilarity(normalizedStudentScores, career.riasec.scores) * 100
                   profileAlert = "Undifferentiated profile detected; cosine alignment used."
               ELSE:
                   r_pearson = ComputePearsonCorrelation(normalizedStudentScores, career.riasec.scores)
                   S_interest = ((r_pearson + 1) / 2) * 100
                   profileAlert = null
               isSpecialCadre = FALSE
           ELSE IF career.riasec.scores == null THEN:
               S_interest = null
               isSpecialCadre = TRUE
               profileAlert = "Specialized Indian Cadre (No O*NET RIASEC mapping exists)."
           ELSE:
               S_interest = null
               isSpecialCadre = FALSE
               profileAlert = "Assessment required for interest matching."

           // C. Skill Alignment Evaluation (Only when skills are supplied)
           IF requestPayload.declaredSkills != null AND requestPayload.declaredSkills.length > 0 THEN:
               S_skills = ComputeJaccardSkillScore(requestPayload.declaredSkills, career.skillsAndKnowledge)
           ELSE:
               S_skills = null // Explicitly unmeasured; zero fabrication

           // D. Domain Preference Evaluation
           IF requestPayload.targetDomain != null THEN:
               isDomainMatch = (requestPayload.targetDomain == career.domain)
           ELSE:
               isDomainMatch = null

           // E. Construct Structured Recommendation Item
           explanation = BuildFactualExplanation(studentStage, studentStream, career, pathwayStatus, statutoryEvidence)

           APPEND {
               careerSummary: career.toSummary(),
               interestScore: S_interest != null ? Round(S_interest, 1) : null,
               pathwayClassification: {
                   status: pathwayStatus,
                   evidence: statutoryEvidence
               },
               skillScore: S_skills != null ? Round(S_skills, 1) : null,
               isDomainMatch: isDomainMatch,
               isSpecialCadre: isSpecialCadre,
               profileAlert: profileAlert,
               explanation: explanation
           } TO candidateRecommendations
       END FOR

    6. PARTITION candidateRecommendations into Tiers:
       Tier1 = Filter(candidateRecommendations, pathwayStatus IN ['eligible_direct_pathway', 'pathway_compatible_education_required'] AND NOT isSpecialCadre)
       Tier2 = Filter(candidateRecommendations, pathwayStatus == 'exam_gated_open_stream' AND NOT isSpecialCadre)
       Tier3 = Filter(candidateRecommendations, pathwayStatus == 'prerequisite_gap_ineligible_stream' AND NOT isSpecialCadre)
       SpecialCadres = Filter(candidateRecommendations, isSpecialCadre == TRUE)

    7. SORT Tier1 BY interestScore DESCENDING.
       SORT Tier2 BY interestScore DESCENDING.
       SORT Tier3 BY interestScore DESCENDING.
       SORT SpecialCadres BY isDomainMatch DESCENDING, pathwayStatus ASCENDING.

    8. RETURN {
           tiers: {
               pathwayCompatible: Tier1,
               examGated: Tier2,
               prerequisiteGap: Tier3,
               specializedIndianCadres: SpecialCadres
           },
           metadata: { totalEvaluated: 100, studentStage: studentStage }
       }
END
```

---

### 7.2 Corrected Mathematical Walkthroughs (Exact Step-by-Step Arithmetic)

To verify all calculations, we trace a concrete hypothetical synthetic student persona across three diverse career records from our actual database.

#### Hypothetical Synthetic Student Persona:
- **Identifier:** `SYNTH_STUDENT_01` (Persona: "Rohit Sharma")
- **Stage:** Class 12 (`"Class 12"`)
- **Current Stream:** `"Science (PCM)"`
- **Target Domain Preference:** `"Science, Technology and IT"`
- **Declared Skills:** `None supplied`
- **Completed RIASEC Raw Scores (scale 5–25):**
  - Realistic ($R$): 12
  - Investigative ($I$): 23
  - Artistic ($A$): 9
  - Social ($S$): 8
  - Enterprising ($E$): 10
  - Conventional ($C$): 20

#### Step 0: Exact Rescaling of Student Scores to $[0, 100]$:
$$\hat{S}_d = \frac{S_d - 5}{20} \times 100$$
- $\hat{S}_R = \frac{12 - 5}{20} \times 100 = \frac{7}{20} \times 100 = \mathbf{35.0}$
- $\hat{S}_I = \frac{23 - 5}{20} \times 100 = \frac{18}{20} \times 100 = \mathbf{90.0}$
- $\hat{S}_A = \frac{9 - 5}{20} \times 100 = \frac{4}{20} \times 100 = \mathbf{20.0}$
- $\hat{S}_S = \frac{8 - 5}{20} \times 100 = \frac{3}{20} \times 100 = \mathbf{15.0}$
- $\hat{S}_E = \frac{10 - 5}{20} \times 100 = \frac{5}{20} \times 100 = \mathbf{25.0}$
- $\hat{S}_C = \frac{20 - 5}{20} \times 100 = \frac{15}{20} \times 100 = \mathbf{75.0}$

Vector $\mathbf{\hat{S}} = [35.0, 90.0, 20.0, 15.0, 25.0, 75.0]$.  
Sum $= 35 + 90 + 20 + 15 + 25 + 75 = 260.0$.  
Student Mean $\bar{S} = \frac{260.0}{6} = \mathbf{43.3333}$.

Sum of squared deviations for Student:
$$\sum (\hat{S}_d - \bar{S})^2 = (-8.333)^2 + (46.667)^2 + (-23.333)^2 + (-28.333)^2 + (-18.333)^2 + (31.667)^2 = \mathbf{4933.333}$$
Vector Magnitude $\|\mathbf{\hat{S}}\|_2 = \sqrt{35^2 + 90^2 + 20^2 + 15^2 + 25^2 + 75^2} = \sqrt{16200} = \mathbf{127.2792}$.

---

#### Trace 1: `software-engineer` (Science, Technology and IT)
- **Knowledge Base Record:** NCO `2512.0201`, O\*NET `15-1252.00`, Verification: `verified`.
- **Occupational Scores $\mathbf{O}$:** $R=44, I=84, A=23, S=14, E=15, C=77$.  
  Sum $= 44 + 84 + 23 + 14 + 15 + 77 = 257.0$.  
  Career Mean $\bar{O} = \frac{257.0}{6} = \mathbf{42.8333}$.

##### Detailed Intermediate Arithmetic:
| Dimension | Student $\hat{S}_d$ | $(\hat{S}_d - \bar{S})$ | Career $O_d$ | $(O_d - \bar{O})$ | Product $(\hat{S}_d - \bar{S})(O_d - \bar{O})$ | Raw Product $\hat{S}_d \cdot O_d$ |
|---|---|---|---|---|---|---|
| **R** | 35.0 | $-8.3333$ | 44.0 | $+1.1667$ | $-9.7222$ | 1540.0 |
| **I** | 90.0 | $+46.6667$ | 84.0 | $+41.1667$ | $+1921.1111$ | 7560.0 |
| **A** | 20.0 | $-23.3333$ | 23.0 | $-19.8333$ | $+462.7778$ | 460.0 |
| **S** | 15.0 | $-28.3333$ | 14.0 | $-28.8333$ | $+816.9444$ | 210.0 |
| **E** | 25.0 | $-18.3333$ | 15.0 | $-27.8333$ | $+510.2778$ | 375.0 |
| **C** | 75.0 | $+31.6667$ | 77.0 | $+34.1667$ | $+1081.9444$ | 5775.0 |
| **SUM** | 260.0 | $0.0000$ | 257.0 | $0.0000$ | $\mathbf{+4783.3333}$ | $\mathbf{15920.0}$ |

##### 1. Pearson Correlation Calculation:
- $\sum (O_d - \bar{O})^2 = (1.167)^2 + (41.167)^2 + (-19.833)^2 + (-28.833)^2 + (-27.833)^2 + (34.167)^2 = \mathbf{4862.8333}$.
- Denominator $= \sqrt{4933.3333 \times 4862.8333} = \sqrt{23990000.0} = \mathbf{4897.9588}$.
- Pearson $r = \frac{4783.3333}{4897.9588} = \mathbf{0.9766}$.
- Standardized Pearson Interest Congruence:
  $$ICS_{\text{pearson}} = \left( \frac{0.9766 + 1}{2} \right) \times 100 = \mathbf{98.83 \implies 98.8 / 100}$$

##### 2. Cosine Similarity Calculation:
- $\|\mathbf{O}\|_2 = \sqrt{44^2 + 84^2 + 23^2 + 14^2 + 15^2 + 77^2} = \sqrt{15871} = \mathbf{125.9802}$.
- Denominator $= 127.2792 \times 125.9802 = \mathbf{16034.66}$.
- $\cos\theta = \frac{15920.0}{16034.66} = \mathbf{0.9928} \implies ICS_{\text{cosine}} = \mathbf{99.3 / 100}$.

##### 3. Orthogonal Output Signals:
- **Interest Match Score:** **$98.8 / 100$** (Primary Pearson metric).
- **Pathway Classification:** `pathway_compatible_education_required`.
  - *Evidence:* Student's Class 12 Science (PCM) fulfills mandatory eligibility for B.Tech / B.E. programs.
- **Skill Score:** `null` *(Explicitly reported as "No skills supplied in request"; zero fabrication)*.
- **Domain Preference:** `Match` *(Science, Technology and IT)*.
- **Entrance Milestones:** `JEE Main`, `JEE Advanced`, `BITSAT`.

---

#### Trace 2: `advocate-litigation-lawyer` (Law, Government & Public Administration)
- **Knowledge Base Record:** NCO `2611.0100`, O\*NET `23-1011.00`, Verification: `verified`.
- **Occupational Scores $\mathbf{O}$:** $R=2, I=56, A=23, S=41, E=75, C=60$.  
  Sum $= 2 + 56 + 23 + 41 + 75 + 60 = 257.0$.  
  Career Mean $\bar{O} = \frac{257.0}{6} = \mathbf{42.8333}$.

##### Detailed Intermediate Arithmetic:
| Dimension | Student $\hat{S}_d$ | $(\hat{S}_d - \bar{S})$ | Career $O_d$ | $(O_d - \bar{O})$ | Product $(\hat{S}_d - \bar{S})(O_d - \bar{O})$ | Raw Product $\hat{S}_d \cdot O_d$ |
|---|---|---|---|---|---|---|
| **R** | 35.0 | $-8.3333$ | 2.0 | $-40.8333$ | $+340.2778$ | 70.0 |
| **I** | 90.0 | $+46.6667$ | 56.0 | $+13.1667$ | $+614.4444$ | 5040.0 |
| **A** | 20.0 | $-23.3333$ | 23.0 | $-19.8333$ | $+462.7778$ | 460.0 |
| **S** | 15.0 | $-28.3333$ | 41.0 | $-1.8333$ | $+51.9444$ | 615.0 |
| **E** | 25.0 | $-18.3333$ | 75.0 | $+32.1667$ | $-589.7222$ | 1875.0 |
| **C** | 75.0 | $+31.6667$ | 60.0 | $+17.1667$ | $+543.6111$ | 4500.0 |
| **SUM** | 260.0 | $0.0000$ | 257.0 | $0.0000$ | $\mathbf{+1423.3333}$ | $\mathbf{12560.0}$ |

##### 1. Pearson Correlation Calculation:
- $\sum (O_d - \bar{O})^2 = (-40.833)^2 + (13.167)^2 + (-19.833)^2 + (-1.833)^2 + (32.167)^2 + (17.167)^2 = \mathbf{3566.8333}$.
- Denominator $= \sqrt{4933.3333 \times 3566.8333} = \sqrt{17596377.7} = \mathbf{4194.8037}$.
- Pearson $r = \frac{1423.3333}{4194.8037} = \mathbf{0.3393}$.
- Standardized Pearson Interest Congruence:
  $$ICS_{\text{pearson}} = \left( \frac{0.3393 + 1}{2} \right) \times 100 = \mathbf{66.97 \implies 67.0 / 100}$$

##### 2. Cosine Similarity Calculation:
- $\|\mathbf{O}\|_2 = \sqrt{2^2 + 56^2 + 23^2 + 41^2 + 75^2 + 60^2} = \sqrt{14575} = \mathbf{120.7269}$.
- Denominator $= 127.2792 \times 120.7269 = \mathbf{15366.02}$.
- $\cos\theta = \frac{12560.0}{15366.02} = \mathbf{0.8174} \implies ICS_{\text{cosine}} = \mathbf{81.7 / 100}$.

##### 3. Orthogonal Output Signals:
- **Interest Match Score:** **$67.0 / 100$** (Moderate correlation; career requires high Enterprising, whereas student is high Investigative/Conventional).
- **Pathway Classification:** `exam_gated_open_stream`.
  - *Evidence:* Bar Council of India-recognized 5-year integrated B.A. LL.B / B.B.A. LL.B programs accept students from all streams via national entrance examination.
- **Skill Score:** `null`.
- **Domain Preference:** `Cross-Domain Option` *(Target was IT; Career is Law)*.
- **Entrance Milestones:** `CLAT`, `AILET`.

---

#### Trace 3: `civil-services-ias-officer` (Law, Government & Public Administration)
- **Knowledge Base Record:** NCO `1112.0100`, O\*NET `null`, RIASEC Scores: `null`, Verification: `verified`.

##### Transparent Missing-RIASEC Walkthrough:
- **Interest Match Score:** **`null`** *(Explicitly reported as "Not Applicable for Specialized Indian Cadre"; zero fabricated scores)*.
- **Cadre Categorization:** `Specialized Indian Cadre — Competitive Exam Pathway`.
- **Pathway Classification:** `exam_gated_open_stream`.
  - *Statutory Evidence:* Open to graduates of any recognized university discipline between ages 21 and 32 via the UPSC Civil Services Examination. The student's current Class 12 Science (PCM) qualifies them for graduation.
- **Skill Score:** `null`.
- **Domain Preference:** `Cross-Domain Option`.
- **Statutory Milestones:**
  - Entrance Examination: `UPSC Civil Services Examination (Prelims & Mains)`.
  - Statutory Induction: `LBSNAA Foundation Course & Service Cadre Allocation (DoPT)`.

---

## 8. Phase 7 — Implementation Architecture Proposal

The recommendation service is designed as a modular, stateless subsystem in Node.js, ensuring complete decoupling from ML microservices and external networks.

```mermaid
flowchart TD
    subgraph Frontend["React Frontend (:5173)"]
        REC_UI["CareerRecommendations.jsx\n(Tiered Pathway UI)"]
        REC_API["careerService.js\nfetchRecommendations()"]
    end

    subgraph Backend["Express Backend (:5000)"]
        REC_ROUTE["POST /api/recommendations\n(recommendationRoutes.js)"]
        REC_CTRL["recommendationController.js\nPayload Validation"]
        REC_SVC["recommendationService.js\nOrthogonal Pipeline"]
        
        DB_CAR["Career Model\n(careers)"]
        DB_STU["Student Model\n(students)"]
        DB_RIA["RiasecAssessment Model\n(riasecassessments)"]
    end

    REC_UI --> REC_API
    REC_API --> REC_ROUTE
    REC_ROUTE --> REC_CTRL
    REC_CTRL --> REC_SVC
    REC_SVC --> DB_CAR
    REC_SVC --> DB_STU
    REC_SVC --> DB_RIA
```

### 8.1 Proposed API Endpoints
1. `GET /api/recommendations`:
   - Returns personalized recommendations for the authenticated student using persistent profile data and latest completed RIASEC assessment.
2. `POST /api/recommendations/simulate`:
   - Allows interactive "what-if" simulation by passing temporary parameters (e.g. `{ declaredSkills: ["Python", "SQL"], targetDomain: "Science, Technology and IT", simulatedStream: "Science (PCM)" }`) without modifying the database.

### 8.2 Proposed Standardized JSON Response Schema
```json
{
  "success": true,
  "data": {
    "studentProfileSummary": {
      "fullName": "Rohit Sharma",
      "educationLevel": "Class 12",
      "courseOrStream": "Science (PCM)",
      "dataCompletenessIndex": 0.85,
      "assessmentStatus": "completed",
      "hollandCode": "IC"
    },
    "recommendationTiers": {
      "pathwayCompatible": [
        {
          "occupationId": "software-engineer",
          "occupationTitle": "Software Engineer",
          "domain": "Science, Technology and IT",
          "interestScore": 98.8,
          "pathwayStatus": "pathway_compatible_education_required",
          "statutoryEvidence": "Class 12 Science (PCM) fulfills mandatory eligibility for B.Tech CSE/IT.",
          "entranceExaminations": [
            { "name": "JEE Main", "conductingBody": "NTA" },
            { "name": "JEE Advanced", "conductingBody": "IIT JAB" }
          ]
        }
      ],
      "examGated": [
        {
          "occupationId": "advocate-litigation-lawyer",
          "occupationTitle": "Advocate / Litigation Lawyer",
          "domain": "Law, Government and Public Administration",
          "interestScore": 67.0,
          "pathwayStatus": "exam_gated_open_stream",
          "statutoryEvidence": "Open to all streams via CLAT national entrance examination.",
          "entranceExaminations": [
            { "name": "CLAT", "conductingBody": "Consortium of NLUs" }
          ]
        }
      ],
      "specializedIndianCadres": [
        {
          "occupationId": "civil-services-ias-officer",
          "occupationTitle": "Civil Services Officer (IAS/IPS/IFS)",
          "domain": "Law, Government and Public Administration",
          "interestScore": null,
          "cadreBadge": "Specialized Indian Cadre — Competitive Exam Pathway",
          "pathwayStatus": "exam_gated_open_stream",
          "statutoryEvidence": "Requires any recognized graduation; admission governed strictly by UPSC CSE.",
          "entranceExaminations": [
            { "name": "UPSC Civil Services Examination", "conductingBody": "UPSC" }
          ]
        }
      ]
    },
    "academicReadiness": {
      "status": "available",
      "indicator": "Moderate-to-High Analytical Orientation",
      "disclaimer": "Developmental insight based on standardized test aptitude benchmark; not an eligibility gatekeeper."
    }
  }
}
```

---

## 9. Phase 8 — Academic Validation & Evaluation Strategy (Revised)

> [!IMPORTANT]
> **Methodological Separation:** In accordance with academic rigor, we strictly distinguish:
> 1. **Proposed Evaluation Methodology** (How we will evaluate).
> 2. **Planned Target Hypotheses** (What we hypothesize to achieve).
> 3. **Actual Empirical Findings** (Currently **zero**; all empirical tests will be conducted in Task 7.3.7).

```mermaid
flowchart LR
    M1["Method 1: Synthetic Persona Testing\n(10 Archetypes)"] 
    M2["Method 2: O*NET Benchmark\n(Concordance on 93 Mapped Roles)"]
    M3["Method 3: Statutory Invariant Tests\n(0% Prerequisite Violations)"]
    M4["Method 4: Sensitivity Analysis\n(Weight Perturbation)"]
    M5["Method 5: Expert Counselor Review\n(Qualitative Rubric)"]

    M1 & M2 & M3 & M4 & M5 --> VIVA["Comprehensive Viva Defense Dossier\n(Task 7.3.7 Execution)"]
```

### 9.1 Evaluation Method 1: Synthetic Student Persona Testing
- **Procedure:** Construct 10 archetypal synthetic student personas covering diverse academic streams and Holland interest shapes (e.g. Technical/PCM, Clinical/PCB, Commercial/Finance, Legal/Advocacy, Creative/Design, Civil Services).
- **Planned Target Hypothesis:** $\ge 85\%$ of the top-5 recommendations in Tier 1 align with the persona's designated domain archetype.
- **Empirical Status:** *Planned for Task 7.3.7.*

### 9.2 Evaluation Method 2: Concordance with Official O\*NET Benchmark
- **Scope & Exclusions:** Applied strictly to the **93 occupations with official O\*NET SOC crosswalks**. The 7 specialized Indian cadres are explicitly excluded.
- **Conversion of O\*NET Categorical Fits:**
  O\*NET returns `"fit": "Best"`, `"Great"`, `"Good"`. For evaluation, we map these to ordinal relevance levels:
  $$\text{Relevance}(c) = \begin{cases} 3 & \text{if O*NET fit is 'Best'} \\ 2 & \text{if O*NET fit is 'Great'} \\ 1 & \text{if O*NET fit is 'Good'} \\ 0 & \text{if unlisted / poor fit} \end{cases}$$
- **Mathematical Metrics:**
  1. **Top-$K$ Jaccard Overlap:**
     $$J@K = \frac{|TopK_{\text{local}} \cap TopK_{\text{onet}}|}{|TopK_{\text{local}} \cup TopK_{\text{onet}}|}$$
     *Planned Target:* $J@10 \ge 0.65$.
  2. **Spearman's Rank Correlation Coefficient ($\rho$):**
     $$\rho = 1 - \frac{6 \sum d_i^2}{n(n^2 - 1)}$$
     *Planned Target:* $\rho \ge 0.60$ for Top-20 candidate sets.
  3. **Normalized Discounted Cumulative Gain (NDCG@K):**
     Evaluates whether our algorithm places O\*NET "Best" fits higher than "Good" fits.
- **Empirical Status:** *Planned for Task 7.3.7.*

### 9.3 Evaluation Method 3: Statutory Eligibility Invariant Testing
- **Procedure:** Automated unit assertions testing impossible career transitions:
  - *Invariant 1:* A student with `courseOrStream = "Commerce"` must **never** receive `pathway_compatible_education_required` for Clinical Medicine (`cardiologist`, `general-physician`).
  - *Invariant 2:* A student with `courseOrStream = "Arts"` must **never** receive `pathway_compatible_education_required` for Engineering (`software-engineer`, `mechanical-engineer`).
  - *Invariant 3:* All 7 specialized Indian cadres must report $S_{\text{interest}} = \text{null}$ without runtime exception or NaN corruption.
- **Planned Target Hypothesis:** 100% pass rate across 50 invariant test cases.
- **Empirical Status:** *Planned for Task 7.3.7.*

### 9.4 Evaluation Method 4: Weight Sensitivity Analysis
- **Procedure:** Evaluate ranking stability in Paradigm B under systematic weight perturbations:
  $$w_{\text{int}} \in [0.40, 0.90], \quad w_{\text{skill}} \in [0.00, 0.40], \quad w_{\text{pref}} \in [0.05, 0.30]$$
- **Metric:** Mean Absolute Rank Shift ($MARS$). A robust algorithm should display smooth rank transitions ($MARS < 3.0$ for adjacent weight shifts of $\pm 0.10$).
- **Empirical Status:** *Planned for Task 7.3.7.*

### 9.5 Evaluation Method 5: Expert Domain Review
- **Procedure:** Structured rubric evaluation of 20 sample recommendation sets by academic counselors or faculty:
  1. Pedagogical validity of educational stream advice.
  2. Statutory correctness of entrance examinations.
  3. Absence of hallucinated requirements.
- **Empirical Status:** *Planned for post-implementation viva preparation.*

---

## 10. Viva Defense & Examination FAQ Guide

| Potential Examiner Question | Prepared Defensible Answer |
|---|---|
| *"Why did you not use Collaborative Filtering or Deep Neural Networks for career recommendation?"* | Collaborative filtering requires millions of user-career interaction logs (clicks, choices) which do not exist for high school students. Furthermore, deep learning recommendation models are opaque 'black boxes'. In career guidance, high-stakes decisions require **deterministic, explainable, and statutory-compliant models** where every recommendation is provably traced to official government classifications (NCO-2015) and psychometric standards (O\*NET). |
| *"How do you justify comparing student scores (5–25) with career scores (0–100)?"* | We do **not** compare raw scores directly. We perform a two-tier normalization: first, min-max rescaling to a uniform $[0, 100]$ interval; second, centering around mean interest to calculate **Pearson profile correlation ($r$)**, which captures the *relative shape* of student interests while eliminating individual rating elevation bias. |
| *"How do you handle Indian government and defense careers that have no US O\*NET equivalent?"* | We created an authentic **Specialized Indian Cadre Protocol**. These 7 careers (IAS, Armed Forces, CAPF, Professors) are classified under official Indian NCO-2015 codes. Because entrance into these cadres is statutory and exam-based (UPSC, NDA, CDS), they are presented in a dedicated track with zero fabricated scores, ensuring Indian students receive authentic national guidance. |
| *"Why is your ML model predicting Colombian test scores instead of Indian CBSE marks?"* | The Saber Pro model serves as an academic readiness benchmark demonstrating predictive machine learning engineering. However, to maintain academic integrity, we intentionally decoupled it from career ranking so it does not act as an unscientific gatekeeper against Indian students. |
| *"Why did you separate eligibility from interest matching instead of combining them into one score?"* | Blending legal eligibility into interest produces an uninterpretable score. A student with 98% interest in Medicine who studied Commerce has high interest but zero current eligibility. Blending them into an arbitrary score of '45%' corrupts both metrics and creates false hopes. Our **orthogonal architecture** reports interest and eligibility as distinct, transparent signals. |

---

## 11. Implementation Roadmap & Recommended Next Steps

```mermaid
gantt
    title Module 4 Implementation Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 1: Planning
    Task 7.3.5 (Initial Design)              :done,    2026-11-19, 1d
    Task 7.3.5-R (Strengthened Revision)    :done,    2026-11-19, 1d
    section Phase 2: Backend
    Task 7.3.6 (Recommendation Service & API):active,  2026-11-20, 2d
    section Phase 3: Validation
    Task 7.3.7 (Persona Testing & O*NET Eval):         2026-11-22, 2d
    section Phase 4: Frontend
    Task 7.3.8 (Recommendations Dashboard)  :         2026-11-24, 2d
```

1. **Task 7.3.5-R (Current):** Revised Architectural Design, Algorithm Formulation & Planning (Documented in `documentation/career-recommendation-engine-design.md`).
2. **Task 7.3.6 (Next Implementation):** Backend recommendation engine implementation:
   - Create `backend/services/recommendationService.js`.
   - Create `backend/controllers/recommendationController.js`.
   - Create `backend/routes/recommendationRoutes.js`.
   - Comprehensive unit test suite (`backend/tests/recommendationEngine.test.js`).
3. **Task 7.3.7:** Algorithmic validation, persona benchmarking, and O\*NET correlation test suite.
4. **Task 7.3.8:** React frontend recommendation dashboard (`frontend/src/pages/CareerRecommendations.jsx`) with interactive filter simulation and explanation cards.

---

## 12. Approval Gate Confirmation

This revised planning and algorithm design document is complete, fully audited against existing codebase assets, and ready for supervisory review.

**Status:** Awaiting user review and approval before any implementation code or schema modifications are performed.
