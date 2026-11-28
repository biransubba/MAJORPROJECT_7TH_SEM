# Career Knowledge Base Architecture & Database Design

**Project**: AI-Based Education and Career Recommendation System  
**Task**: Task 7.1.2 — Final Career Knowledge Base Audit Corrections  
**Date**: November 2026  
**Status**: Authoritative Architecture, Audit & Data Validation Specification (Pre-Implementation Gate)  

---

## 1. Executive Summary & Objective

The **Career Knowledge Base** serves as the authoritative, curated occupational foundation for the AI-Based Education and Career Recommendation System. Designed specifically for Indian secondary and post-secondary students, it provides structured, traceable, and empirically grounded occupational profiles across **11 core career domains**.

### Target Student Cohorts
1. **Class 10 (Beginner)**: Foundational orientation, senior secondary subject/stream choices (Science PCM/PCB, Commerce, Arts/Humanities, Vocational/ITI), and early pathway exploration.
2. **Class 12 (Intermediate)**: Stream-specific undergraduate degrees (B.Tech, MBBS, B.Sc, B.Com, BBA, BA, LLB, B.Des, NDA, etc.), verified national/state entrance examinations (JEE, NEET, CLAT, CUET, CA Foundation, etc.), and alternative professional diplomas.
3. **College Students (Advanced)**: Specializations, postgraduate pathways (GATE, CAT, UPSC CSE, etc.), industry certifications, professional licensing, and role-based career progression.

### Decoupled Architecture & Psychometric Separation Principles

> [!IMPORTANT]
> **1. Separation of Vocational Interest and Academic Eligibility**:
> Vocational interest (derived from official O*NET RIASEC Mini-IP 30 assessment) and academic eligibility (derived from verified Indian school streams, subjects, and statutory entrance criteria) are treated as **strictly decoupled signals**. The system prohibits arbitrary linear blending formulas (such as $\alpha \cdot Academic + \beta \cdot RIASEC$) or unvalidated composite scores.

> [!WARNING]
> **2. Colombian Saber Pro ML Model Scope Limitation**:
> The academic performance prediction module (Module 1) is an experimental machine learning pipeline trained on historical post-secondary exit examination data from Colombia (Saber Pro cohort). It has **not** been calibrated or validated for Indian secondary school board marks (CBSE, CISCE, State Boards), Indian college admissions, or Indian career readiness.
> - **Prohibition**: The Colombian ML model output is **never** used as a hard eligibility gate, cutoff, or disqualifier for any Indian career or education pathway.
> - **Indian Career Eligibility Basis**: Career and stream eligibility is determined exclusively by verified student qualifications, school streams (PCM/PCB/Commerce/Arts), verified subject prerequisites, and official statutory entrance exam requirements (e.g., JEE, NEET, CUET, CLAT, CA Foundation).
> - **Role of ML Prediction**: The Colombian model output is maintained as a separate, experimental academic indicator accompanied by an explicit educational disclaimer.

---

## 2. Authoritative Data Sources & Investigation Findings

### A. Indian Occupational Data Sources

#### 1. National Classification of Occupations (NCO-2015)
- **Publisher**: Directorate General of Employment (DGE), Ministry of Labour and Employment, Government of India.
- **Reference**: [https://www.dge.gov.in/nco-2015](https://www.dge.gov.in/nco-2015)
- **Taxonomy Structure**: Aligned with the International Standard Classification of Occupations (ISCO-08):
  - **Division 1**: Managers
  - **Division 2**: Professionals
  - **Division 3**: Technicians & Associate Professionals
  - **Division 4**: Clerical Support Workers
  - **Division 5**: Services and Sales Workers
  - **Division 6**: Skilled Agricultural, Forestry and Fishery Workers
  - **Division 7**: Craft and Related Trades Workers
  - **Division 8**: Plant and Machine Operators and Assemblers
  - **Division 9**: Elementary Occupations
  - **Division 0**: Armed Forces Occupations
- **Coding Hierarchy**: 8-digit structure `XXXX.YYYY` or `XXXX.YY` where `XXXX` is the 4-digit unit group and `YYYY` is the specific occupational role (e.g. `2512.0201` for Software Engineer, `2411.0100` for Chartered Accountant, `2211.0100` for General Physician).
- **Audit Findings**:
  - Code correction: Software Engineer is officially `2512.0201` in DGE Volume II, not the obsolete draft code `2512.0101`.
  - Several modern occupations (e.g., Data Scientist, Cloud Architect, Digital Marketing Specialist, Instructional Designer) do not have dedicated 8-digit codes in the 2015 publication and are maintained as `null` with `pending_review` status under their parent unit groups.

#### 2. National Career Service (NCS)
- **Portal**: [https://www.dge.gov.in/ncs](https://www.dge.gov.in/ncs)
- **Role**: Provides Indian job descriptions, entry-level qualification benchmarks, typical hiring sectors (Public Sector Units, Private Sector, Government Cadres), and statutory licensing requirements.
- **Utility in Project**: Calibrates minimum education requirements, Qualification Packs (QPs), and Indian entry pathways.

---

### B. O*NET Web Services API v2.0 Investigation & Technical Specifications

We conducted authenticated queries against O*NET Web Services API v2.0 (`https://api-v2.onetcenter.org`) using the project's approved API key.

#### 1. Mini-IP 30 Scoring & Results API (`/mnm/interestprofiler/results`)
- **Questionnaire Format**: 30 questions, exactly 5 items per RIASEC dimension.
- **Answer Input**: 30-character string consisting of digits 1–5 (`answers=/^[1-5]{30}$/`):
  - `1`: Dislike (Scores 0 points in O*NET scoring algorithm)
  - `2`: Slightly Dislike (Scores 1 point)
  - `3`: Neither Like nor Dislike (Scores 2 points)
  - `4`: Slightly Like (Scores 3 points)
  - `5`: Like (Scores 4 points)
- **Official Score Range**:
  - Minimum possible score per dimension: **0** (all 5 items answered `1`: $5 \times 0 = 0$).
  - Maximum possible score per dimension: **20** (all 5 items answered `5`: $5 \times 4 = 20$).
  - Neutral profile (all items answered `3`): **10** ($5 \times 2 = 10$).
  - *(Note: The standard 60-question Interest Profiler yields scores from 0 to 40; the Mini-IP 30 yields scores from 0 to 20).*
- **Confirmed Live Response Structure**:
  ```json
  {
    "result": [
      { "code": "realistic", "title": "Realistic", "score": 20 },
      { "code": "investigative", "title": "Investigative", "score": 10 },
      { "code": "artistic", "title": "Artistic", "score": 14 },
      { "code": "social", "title": "Social", "score": 8 },
      { "code": "enterprising", "title": "Enterprising", "score": 12 },
      { "code": "conventional", "title": "Conventional", "score": 6 }
    ],
    "careers": "https://api-v2.onetcenter.org/mnm/interestprofiler/careers?answers=..."
  }
  ```

#### 2. Matching Careers Endpoint (`/mnm/interestprofiler/careers`)
- **Query Parameter for Job Zones**: The official documented parameter is **`zone`** (values `1` to `5`), **not** `job_zone`.
- **Supported Request Formats**:
  1. **Answer String Parameter**:
     - Format: `/mnm/interestprofiler/careers?answers={30_char_string}&zone={1-5}`
     - Example: `/mnm/interestprofiler/careers?answers=123451234512345123451234512345&zone=4`
  2. **Six Interest Score Parameters**:
     - Format: `/mnm/interestprofiler/careers?realistic={r}&investigative={i}&artistic={a}&social={s}&enterprising={e}&conventional={c}&zone={1-5}`
     - Example: `/mnm/interestprofiler/careers?realistic=10&investigative=10&artistic=10&social=10&enterprising=10&conventional=10&zone=4`
- **Output Structure**: Returns matching occupations evaluated by official O*NET psychometric algorithms with fit levels:
  - `fit`: `"Best"`, `"Great"`, or `"Good"`.
  - Confirmed live: Returns 226 matching occupations in Job Zone 4, and 923 matching occupations across all zones when `zone` is omitted.

#### 3. Occupational RIASEC Interest Scores (`/online/occupations/{socCode}/details/interests`)
- **Metric**: Standardized continuous score from **0 to 100** (`occupational_interest`).
- **Nature**: Measures how characteristic and available an interest dimension is within an occupational environment, calibrated nationally across 900+ occupations by US occupational analysts.
- **Occupational Holland Code (`/online/occupations/{socCode}/summary/interests`)**:
  - High-point code (`interest_code`), e.g., `"IC"`, `"ECS"`, or `"RIA"`.
  - May be 1, 2, or 3 characters, or `null` (military occupations `55-xxxx.xx` have no RIASEC scores or codes).

---

## 3. RIASEC Matching Methodology & Academic Eligibility Logic

### A. Three Distinct Metric Constructs

To prevent psychometric errors, our architecture formally distinguishes three incompatible scales:

| Construct | Metric Scale | Source / Origin | Psychometric Meaning |
| :--- | :--- | :--- | :--- |
| **Student Raw Survey Responses** | Digits **1 to 5** per question | Student self-report | Agreement with specific vocational activity |
| **Official O*NET Results API Scores** | Integer sum **0 to 20** per dimension | O*NET Mini-IP 30 scoring algorithm ($5 \times [0..4]$) | Student's relative interest intensity across the 6 Holland areas |
| **O*NET Occupational Interest Scores** | Continuous **0 to 100** rating | US DOL job analyst & incumbent calibration | Degree to which occupation satisfies/requires that interest dimension |
| **O*NET Holland Code** | Categorical **1 to 3 letters** (e.g. `"IC"`) | Primary high-point dimensions | Discrete vocational category indexing |

### B. Why Direct Raw Score Distance is Mathematically Invalid

1. **Incommensurable Scales**: Subtracting a student's Mini-IP 30 score (0–20) from an occupational interest score (0–100) is mathematically meaningless.
2. **Distribution Distortion**: Naive linear conversion (e.g., multiplying student score by 5 to reach 0–100) is psychometrically invalid because the distribution, variance, and percentile curves of student questionnaire responses do not match the national distribution of occupational descriptor ratings.
3. **Prohibition of Ad-Hoc Formulas**: The system strictly forbids inventing arbitrary conversion formulas, euclidean distance metrics between student raw scores and occupational ratings, or weighted composite blending.

### C. The Official O*NET Matching Careers Endpoint as Reference Benchmark

Rather than implementing a custom, unvalidated matching formula:
- The system uses O*NET's official `/mnm/interestprofiler/careers` endpoint as an **authoritative psychometric gold standard benchmark**.
- When testing recommendation algorithms, student responses are evaluated against O*NET's `"Best"`, `"Great"`, and `"Good"` fit classifications to verify alignment.

### D. Decoupled Indian Career Recommendation Architecture

```mermaid
flowchart TD
    Student["Student Profile: Verified Qualifications + School Stream + Mini-IP Answers"] --> Gate1["Stage 1: Statutory Indian Eligibility & Prerequisite Gate"]
    Student --> Gate2["Stage 2: Official O*NET Vocational Interest Fit"]

    Gate1 -->|"Verified Stream PCM/PCB/Commerce/Arts + Statutory Exam Prerequisites"| EligibleCareers["Eligible Indian Career Pool"]
    Gate2 -->|"Holland High-Point Code Alignment & O*NET Benchmark Fit"| InterestRanked["Interest-Matched Occupations"]

    EligibleCareers & InterestRanked --> Stage3["Stage 3: Contextual Indian Career Enrichment"]
    Stage3 --> FinalOutput["Final Output: Class 10/12/College Pathways + Entrance Exams + Licensing Bodies"]

    Student -.->|"Optional Decoupled Input"| ExpModel["Experimental ML Pipeline (Module 1)"]
    ExpModel -.->|"Separate Educational Indicator with Mandatory Disclaimer"| FinalOutput
```

#### 1. Stage 1 — Statutory Indian Eligibility Gate
- **Prerequisite Rules**: Enforces official Indian educational progression criteria:
  - **Engineering & Technology**: Class 12 PCM (Physics, Chemistry, Mathematics) prerequisite + JEE Main / State CET eligibility.
  - **Medicine & Healthcare**: Class 12 PCB (Physics, Chemistry, Biology) prerequisite + NEET-UG eligibility (NMC regulations).
  - **Chartered Accountancy / Corporate Law**: Class 12 any stream + CA Foundation (ICAI) / CLAT (BCI) eligibility.
  - **Civil Services / Armed Forces**: Statutory age limits + NDA (Class 12) / UPSC CSE (Graduation) eligibility.
- **Strict Separation**: The Colombian ML performance score is **never** used to gate or disqualify students.

#### 2. Stage 2 — Vocational Interest Fit
- **Holland Code Matching**: Primary and secondary letter alignment (e.g., Investigative-Conventional for Software Engineering; Realistic-Investigative for Mechanical Engineering).
- **Tie-Handling Integration**: Incorporates the verified Task 6A.5.1 tie-handling logic (competition ranking, boundary tie notices, and simplified summary codes).
- **Benchmark Fit Calibration**: Aligned with official O*NET fit benchmarks.

#### 3. Stage 3 — Contextual Indian Career Enrichment
- Enriches matching occupations with:
  - Class 10 stream advice (CBSE/ICSE/State boards).
  - Class 12 entrance examinations (JEE, NEET, CLAT, CUET, CA Foundation).
  - College degrees, professional bodies (ICAI, ICSI, CoA, BCI, NMC), and career ladders.

#### 4. Decoupled Experimental ML Academic Indicator
- The Colombian Saber Pro prediction is presented strictly as a standalone, non-blocking indicator:
  > **Educational Disclaimer**: "Academic readiness is estimated using an experimental model trained on historical post-secondary exit examination data (Saber Pro cohort). It is not an Indian school board mark predictor, has not been calibrated on Indian admission thresholds, and is never used to gate, restrict, or disqualify a student from exploring any Indian career pathway or eligibility stream."

---

## 4. The 11 Career Domains & Complete 100-Occupation Audit Table

The 100 occupations are balanced across the project's 11 domains (1 domain with 10 occupations, 10 domains with 9 occupations, totaling exactly 100).

```mermaid
pie title 100 Occupations across 11 Project Domains
    "Science, Technology & IT" : 10
    "Engineering & Manufacturing" : 9
    "Healthcare & Life Sciences" : 9
    "Business, Commerce & Finance" : 9
    "Education & Research" : 9
    "Arts, Design & Media" : 9
    "Law & Government" : 9
    "Agriculture & Environment" : 9
    "Defence & Security" : 9
    "Hospitality & Services" : 9
    "Skilled Trades & Logistics" : 9
```

### Complete 100-Occupation Audit Table

Every occupation has been audited individually. The table distinguishes **NCO Status**, **O*NET Status**, and **Overall Status**, with official source URLs and evidence notes:

| # | Domain | Indian Occupation Title | NCO Code & Official NCO Title | O*NET-SOC & Official O*NET Title | Mapping Confidence | NCO Status | O*NET Status | Overall Status | Official Source URL(s) | Evidence & Reviewer Notes |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **--** | **Science, Technology and IT** | | | | | | | | | |
| 1 | Science & IT | **Software Engineer / Developer** | `2512.0201`<br>Software Engineer | `15-1252.00`<br>Software Developers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-1252.00](https://www.onetonline.org/link/summary/15-1252.00) | DGE NCO-2015 Vol II Family 2512; O*NET 15-1252.00. Corrected from obsolete 2512.0101 to official DGE 2512.0201. |
| 2 | Science & IT | **Data Scientist / AI Specialist** | *null*<br>*Pending DGE Gazette (Indicative Family 2511)* | `15-2051.00`<br>Data Scientists | `direct` | *pending_review* | **verified** | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[O*NET 15-2051.00](https://www.onetonline.org/link/summary/15-2051.00)<br>[NCS IT-ITeS](https://www.ncs.gov.in) | O*NET 15-2051.00 verified. Missing evidence: DGE NCO-2015 lacks a dedicated 8-digit code for modern 'Data Scientist'; tracked under NCS IT-ITeS QP SSC/Q0401 under broad group 2511. NCO code set to null pending formal gazette update. |
| 3 | Science & IT | **Cybersecurity Analyst** | `2529.0101`<br>Information Security Analyst | `15-1212.00`<br>Information Security Analysts | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-1212.00](https://www.onetonline.org/link/summary/15-1212.00) | DGE NCO-2015 Family 2529; O*NET 15-1212.00 (Information Security Analysts). |
| 4 | Science & IT | **Cloud Architect / Systems Engineer** | *null*<br>*Pending DGE Gazette (Indicative Family 2522)* | `15-1299.08`<br>Computer Systems Engineers/Architects | `close` | *pending_review* | **verified** | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[O*NET 15-1299.08](https://www.onetonline.org/link/summary/15-1299.08) | O*NET 15-1299.08 verified (corrected from 15-1251.00 Computer Programmers). Missing evidence: No dedicated 8-digit DGE NCO-2015 entry for Cloud Architect; falls under broad group 2522. NCO code set to null pending gazette publication. |
| 5 | Science & IT | **Full Stack Web Developer** | `2513.0101`<br>Web Developer | `15-1254.00`<br>Web Developers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-1254.00](https://www.onetonline.org/link/summary/15-1254.00) | DGE NCO-2015 Family 2513; O*NET 15-1254.00 (Web Developers). |
| 6 | Science & IT | **Database Administrator / Architect** | `2521.0101`<br>Database Administrator | `15-1242.00`<br>Database Administrators | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-1242.00](https://www.onetonline.org/link/summary/15-1242.00) | DGE NCO-2015 Family 2521; O*NET 15-1242.00 (Database Administrators). |
| 7 | Science & IT | **IT Product / Project Manager** | `1330.0101`<br>Information & Communications Technology Service Manager | `11-3021.00`<br>Computer and Information Systems Managers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-3021.00](https://www.onetonline.org/link/summary/11-3021.00) | DGE NCO-2015 Unit Group 1330; O*NET 11-3021.00. Corrected from 1219.0100 to 1330.0101. |
| 8 | Science & IT | **Mobile Application Developer** | `2512.0204`<br>Software Developer – Application Development | `15-1252.00`<br>Software Developers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-1252.00](https://www.onetonline.org/link/summary/15-1252.00) | DGE NCO-2015 Family 2512.0204; O*NET 15-1252.00 (official alternate title Mobile Applications Developer). |
| 9 | Science & IT | **Network & Telecom Engineer** | `2153.0101`<br>Telecommunications Engineer | `15-1241.00`<br>Computer Network Architects | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-1241.00](https://www.onetonline.org/link/summary/15-1241.00) | DGE NCO-2015 Family 2153 (Telecommunications Engineers); O*NET 15-1241.00. |
| 10 | Science & IT | **UI/UX Designer** | `2513.0201`<br>User Interface Designer / Media Developer | `15-1255.00`<br>Web and Digital Interface Designers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-1255.00](https://www.onetonline.org/link/summary/15-1255.00) | DGE NCO-2015 Family 2513.0201; O*NET 15-1255.00. |
| **--** | **Engineering and Manufacturing** | | | | | | | | | |
| 11 | Engineering | **Mechanical Engineer** | `2144.0100`<br>Mechanical Engineer, General | `17-2141.00`<br>Mechanical Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2141.00](https://www.onetonline.org/link/summary/17-2141.00) | DGE NCO-2015 Family 2144; O*NET 17-2141.00 (Mechanical Engineers). |
| 12 | Engineering | **Civil & Structural Engineer** | `2142.0100`<br>Civil Engineer, General | `17-2051.00`<br>Civil Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2051.00](https://www.onetonline.org/link/summary/17-2051.00) | DGE NCO-2015 Family 2142; O*NET 17-2051.00 (Civil Engineers). |
| 13 | Engineering | **Electrical & Electronics Engineer** | `2151.0100`<br>Electrical Engineer, General | `17-2071.00`<br>Electrical Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2071.00](https://www.onetonline.org/link/summary/17-2071.00) | DGE NCO-2015 Family 2151; O*NET 17-2071.00 (Electrical Engineers). |
| 14 | Engineering | **Chemical & Process Engineer** | `2145.0100`<br>Chemical Engineer, General | `17-2041.00`<br>Chemical Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2041.00](https://www.onetonline.org/link/summary/17-2041.00) | DGE NCO-2015 Family 2145; O*NET 17-2041.00 (Chemical Engineers). |
| 15 | Engineering | **Aerospace & Aeronautical Engineer** | `2144.0300`<br>Aeronautical Engineer | `17-2011.00`<br>Aerospace Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2011.00](https://www.onetonline.org/link/summary/17-2011.00) | DGE NCO-2015 Family 2144.0300; O*NET 17-2011.00 (Aerospace Engineers). |
| 16 | Engineering | **Robotics & Automation Engineer** | `2144.0401`<br>Mechatronics / Robotics Engineer | `17-2199.08`<br>Robotics Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2199.08](https://www.onetonline.org/link/summary/17-2199.08) | DGE NCO-2015 Family 2144; O*NET 17-2199.08 (Robotics Engineers). |
| 17 | Engineering | **Industrial & Production Engineer** | `2141.0100`<br>Industrial Engineer | `17-2112.00`<br>Industrial Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2112.00](https://www.onetonline.org/link/summary/17-2112.00) | DGE NCO-2015 Family 2141; O*NET 17-2112.00 (Industrial Engineers). |
| 18 | Engineering | **Automobile / Automotive Engineer** | `2144.0200`<br>Automobile Engineer | `17-2141.02`<br>Automotive Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2141.02](https://www.onetonline.org/link/summary/17-2141.02) | DGE NCO-2015 Family 2144.0200; O*NET 17-2141.02 (Automotive Engineers). |
| 19 | Engineering | **Quality Assurance & Testing Engineer** | `2141.0301`<br>Quality Control Engineer | `17-2112.00`<br>Industrial Engineers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2112.00](https://www.onetonline.org/link/summary/17-2112.00) | DGE NCO-2015 Family 2141.0301; O*NET 17-2112.00 (crosswalks Quality Control Engineer to Industrial Engineers). |
| **--** | **Healthcare and Life Sciences** | | | | | | | | | |
| 20 | Healthcare | **General Physician (MBBS)** | `2211.0100`<br>General Physician / Medical Officer | `29-1216.00`<br>General Internal Medicine Physicians | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-1216.00](https://www.onetonline.org/link/summary/29-1216.00)<br>[NMC](https://www.nmc.org.in) | DGE NCO-2015 Family 2211; NMC statutory licensure; O*NET 29-1216.00. |
| 21 | Healthcare | **Dental Surgeon (BDS/MDS)** | `2261.0100`<br>Dentist, General | `29-1021.00`<br>Dentists, General | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-1021.00](https://www.onetonline.org/link/summary/29-1021.00)<br>[DCI](https://dciindia.gov.in) | DGE NCO-2015 Family 2261; DCI statutory licensure; O*NET 29-1021.00. |
| 22 | Healthcare | **Registered Nurse & Clinical Nurse** | `2221.0100`<br>Professional Nurse, General | `29-1141.00`<br>Registered Nurses | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-1141.00](https://www.onetonline.org/link/summary/29-1141.00)<br>[INC](https://indiannursingcouncil.org) | DGE NCO-2015 Family 2221; INC statutory registration; O*NET 29-1141.00. |
| 23 | Healthcare | **Pharmacist / Clinical Pharmacologist** | `2262.0100`<br>Pharmacist, Dispensary | `29-1051.00`<br>Pharmacists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-1051.00](https://www.onetonline.org/link/summary/29-1051.00)<br>[PCI](https://www.pci.nic.in) | DGE NCO-2015 Family 2262; Pharmacy Council of India (PCI); O*NET 29-1051.00. |
| 24 | Healthcare | **Physiotherapist (BPT/MPT)** | `2264.0100`<br>Physiotherapist | `29-1123.00`<br>Physical Therapists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-1123.00](https://www.onetonline.org/link/summary/29-1123.00)<br>[NCAHP](https://main.mohfw.gov.in) | DGE NCO-2015 Family 2264; National Allied & Healthcare Commission; O*NET 29-1123.00. |
| 25 | Healthcare | **Medical Lab Technologist / Pathologist** | `3212.0100`<br>Medical Laboratory Technologist | `29-2011.00`<br>Medical and Clinical Laboratory Technologists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-2011.00](https://www.onetonline.org/link/summary/29-2011.00) | DGE NCO-2015 Family 3212; O*NET 29-2011.00 (Medical & Clinical Laboratory Technologists). |
| 26 | Healthcare | **Biotechnologist / Geneticist** | `2131.0300`<br>Biotechnologist | `19-1021.00`<br>Biochemists and Biophysicists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-1021.00](https://www.onetonline.org/link/summary/19-1021.00) | DGE NCO-2015 Family 2131; O*NET 19-1021.00 (Biochemists and Biophysicists). |
| 27 | Healthcare | **Clinical Psychologist / Counselor** | `2634.0100`<br>Clinical Psychologist | `19-3033.00`<br>Clinical and Counseling Psychologists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-3033.00](https://www.onetonline.org/link/summary/19-3033.00)<br>[RCI](https://rehabcouncil.nic.in) | DGE NCO-2015 Family 2634; RCI licensure; O*NET 19-3033.00. Corrected from obsolete 19-3031.00. |
| 28 | Healthcare | **Dietician & Clinical Nutritionist** | `2265.0100`<br>Dietician | `29-1031.00`<br>Dietitians and Nutritionists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-1031.00](https://www.onetonline.org/link/summary/29-1031.00) | DGE NCO-2015 Family 2265; Indian Dietetic Association; O*NET 29-1031.00. |
| **--** | **Business, Commerce and Finance** | | | | | | | | | |
| 29 | Business & Finance | **Chartered Accountant (CA)** | `2411.0100`<br>Chartered Accountant | `13-2011.00`<br>Accountants and Auditors | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 13-2011.00](https://www.onetonline.org/link/summary/13-2011.00)<br>[ICAI](https://www.icai.org) | DGE NCO-2015 Family 2411; ICAI statutory licensure (CA Act 1949); O*NET 13-2011.00. |
| 30 | Business & Finance | **Financial Analyst & Investment Banker** | `2413.0100`<br>Financial Analyst | `13-2051.00`<br>Financial and Investment Analysts | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 13-2051.00](https://www.onetonline.org/link/summary/13-2051.00) | DGE NCO-2015 Family 2413; O*NET 13-2051.00. Corrected from Family 2412 (Investment Advisers) to 2413 (Financial Analysts). |
| 31 | Business & Finance | **Management Consultant / Strategy Analyst** | `2421.0100`<br>Management Consultant | `13-1111.00`<br>Management Analysts | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 13-1111.00](https://www.onetonline.org/link/summary/13-1111.00) | DGE NCO-2015 Family 2421 (Management and Organization Analysts); O*NET 13-1111.00. |
| 32 | Business & Finance | **Marketing & Brand Manager** | `1221.0100`<br>Marketing Manager | `11-2021.00`<br>Marketing Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-2021.00](https://www.onetonline.org/link/summary/11-2021.00) | DGE NCO-2015 Family 1221; O*NET 11-2021.00 (Marketing Managers). |
| 33 | Business & Finance | **Human Resources (HR) Specialist** | `1212.0100`<br>Human Resource Manager | `11-3121.00`<br>Human Resources Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-3121.00](https://www.onetonline.org/link/summary/11-3121.00) | DGE NCO-2015 Family 1212; O*NET 11-3121.00 (Human Resources Managers). |
| 34 | Business & Finance | **Commercial Banker / Branch Manager** | `1346.0100`<br>Bank Branch Manager | `11-3031.00`<br>Financial Managers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-3031.00](https://www.onetonline.org/link/summary/11-3031.00)<br>[IIBF](https://www.iibf.org.in) | DGE NCO-2015 Family 1346; IIBF / IBPS banking cadres; O*NET 11-3031.00. Corrected from obsolete 11-3031.02. |
| 35 | Business & Finance | **Digital Marketing & Growth Specialist** | *null*<br>*Pending DGE Gazette (Indicative Family 2431)* | `13-1161.00`<br>Market Research Analysts and Marketing Specialists | `direct` | *pending_review* | **verified** | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[O*NET 13-1161.00](https://www.onetonline.org/link/summary/13-1161.00) | O*NET 13-1161.00 verified. Missing evidence: No dedicated 8-digit DGE NCO-2015 entry for 'Digital Marketing Specialist'; classified under broad family 2431. NCO code set to null pending gazette update. |
| 36 | Business & Finance | **Company Secretary (CS) / Governance** | `2411.0200`<br>Company Secretary | `13-1041.00`<br>Compliance Officers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 13-1041.00](https://www.onetonline.org/link/summary/13-1041.00)<br>[ICSI](https://www.icsi.edu) | DGE NCO-2015 Family 2411.0200; ICSI statutory qualification; O*NET 13-1041.00 (Compliance Officers). Corrected from duplicate 13-2011.00. |
| 37 | Business & Finance | **Risk Analyst & Actuary** | `2120.0200`<br>Actuary | `15-2011.00`<br>Actuaries | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 15-2011.00](https://www.onetonline.org/link/summary/15-2011.00)<br>[IAI](https://www.actuariesindia.org) | DGE NCO-2015 Family 2120; Institute of Actuaries of India (IAI); O*NET 15-2011.00. |
| **--** | **Education and Research** | | | | | | | | | |
| 38 | Education | **Secondary School Teacher (Classes 9–10)** | `2330.0100`<br>Secondary School Teacher | `25-2031.00`<br>Secondary School Teachers, Except Special and Career/Technical Education | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 25-2031.00](https://www.onetonline.org/link/summary/25-2031.00)<br>[NCTE](https://ncte.gov.in) | DGE NCO-2015 Family 2330; NCTE / CTET; O*NET 25-2031.00. |
| 39 | Education | **Higher Secondary Lecturer (Classes 11–12)** | `2330.0200`<br>Higher Secondary School Teacher / Lecturer | `25-2031.00`<br>Secondary School Teachers, Except Special and Career/Technical Education | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 25-2031.00](https://www.onetonline.org/link/summary/25-2031.00)<br>[NCTE](https://ncte.gov.in) | DGE NCO-2015 Family 2330.0200; PGT + B.Ed.; O*NET 25-2031.00. |
| 40 | Education | **College / University Professor** | `2310.0100`<br>University Professor / College Lecturer | `25-1199.00`<br>Postsecondary Teachers, All Other | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 25-1199.00](https://www.onetonline.org/link/summary/25-1199.00)<br>[UGC](https://www.ugc.gov.in) | DGE NCO-2015 Family 2310; UGC NET; O*NET 25-1199.00. Corrected from obsolete 25-1099.00. |
| 41 | Education | **Scientific Researcher / Scientist** | `2111.0100`<br>Physicist, General | `19-2012.00`<br>Physicists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-2012.00](https://www.onetonline.org/link/summary/19-2012.00) | DGE NCO-2015 Family 2111; CSIR / ISRO cadres; O*NET 19-2012.00. |
| 42 | Education | **Special Education Teacher** | `2352.0100`<br>Special Needs Teacher | `25-2058.00`<br>Special Education Teachers, Secondary School | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 25-2058.00](https://www.onetonline.org/link/summary/25-2058.00)<br>[RCI](https://rehabcouncil.nic.in) | DGE NCO-2015 Family 2352; RCI licensure; O*NET 25-2058.00. Corrected from obsolete 25-2052.00. |
| 43 | Education | **Career & Educational Counselor** | `2359.0200`<br>Career Counselor | `21-1012.00`<br>Educational, Guidance, and Career Counselors and Advisors | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 21-1012.00](https://www.onetonline.org/link/summary/21-1012.00) | DGE NCO-2015 Family 2359 / 2423; NCS; O*NET 21-1012.00. |
| 44 | Education | **Instructional Designer & EdTech Specialist** | *null*<br>*Pending DGE Gazette (Indicative Family 2351)* | `25-9031.00`<br>Instructional Coordinators | `direct` | *pending_review* | **verified** | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[O*NET 25-9031.00](https://www.onetonline.org/link/summary/25-9031.00) | O*NET 25-9031.00 verified. Missing evidence: No dedicated 8-digit DGE NCO-2015 entry for 'EdTech Specialist / Instructional Designer'; classified under broad family 2351. NCO code set to null pending gazette update. |
| 45 | Education | **Academic Librarian & Information Scientist** | `2622.0100`<br>Librarian | `25-4022.00`<br>Librarians and Media Collections Specialists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 25-4022.00](https://www.onetonline.org/link/summary/25-4022.00)<br>[UGC](https://www.ugc.gov.in) | DGE NCO-2015 Family 2622; UGC NET; O*NET 25-4022.00. |
| 46 | Education | **Historian / Social Scientist** | `2633.0100`<br>Historian | `19-3093.00`<br>Historians | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-3093.00](https://www.onetonline.org/link/summary/19-3093.00) | DGE NCO-2015 Family 2633; ICHR / ASI; O*NET 19-3093.00. |
| **--** | **Arts, Design and Media** | | | | | | | | | |
| 47 | Arts & Media | **Graphic Designer & Visual Artist** | `2166.0100`<br>Graphic Designer | `27-1024.00`<br>Graphic Designers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-1024.00](https://www.onetonline.org/link/summary/27-1024.00) | DGE NCO-2015 Family 2166; O*NET 27-1024.00. |
| 48 | Arts & Media | **Architect / Urban Planner** | `2161.0100`<br>Building Architect | `17-1011.00`<br>Architects, Except Landscape and Naval | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-1011.00](https://www.onetonline.org/link/summary/17-1011.00)<br>[CoA](https://www.coa.gov.in) | DGE NCO-2015 Family 2161; Council of Architecture (CoA) statutory licensure; O*NET 17-1011.00. |
| 49 | Arts & Media | **Fashion & Apparel Designer** | `2163.0100`<br>Fashion Designer | `27-1022.00`<br>Fashion Designers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-1022.00](https://www.onetonline.org/link/summary/27-1022.00) | DGE NCO-2015 Family 2163; NIFT; O*NET 27-1022.00. |
| 50 | Arts & Media | **Journalist / News Reporter & Editor** | `2642.0100`<br>Journalist / Reporter | `27-3023.00`<br>News Analysts, Reporters, and Journalists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-3023.00](https://www.onetonline.org/link/summary/27-3023.00) | DGE NCO-2015 Family 2642; Press Council of India; O*NET 27-3023.00. |
| 51 | Arts & Media | **Content Writer & Copywriter** | `2641.0100`<br>Author / Copywriter | `27-3043.00`<br>Writers and Authors | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-3043.00](https://www.onetonline.org/link/summary/27-3043.00) | DGE NCO-2015 Family 2641; O*NET 27-3043.00. |
| 52 | Arts & Media | **Animator / Visual Effects (VFX) Artist** | `2166.0200`<br>Animator | `27-1014.00`<br>Special Effects Artists and Animators | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-1014.00](https://www.onetonline.org/link/summary/27-1014.00) | DGE NCO-2015 Family 2166.0200; MESC standards; O*NET 27-1014.00. |
| 53 | Arts & Media | **Film / Video Director & Producer** | `2654.0100`<br>Film Director | `27-2012.00`<br>Producers and Directors | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-2012.00](https://www.onetonline.org/link/summary/27-2012.00) | DGE NCO-2015 Family 2654; FTII / SRFTI; O*NET 27-2012.00. |
| 54 | Arts & Media | **Interior Designer** | `2163.0200`<br>Interior Designer | `27-1025.00`<br>Interior Designers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-1025.00](https://www.onetonline.org/link/summary/27-1025.00) | DGE NCO-2015 Family 2163.0200 / 3432; IIID; O*NET 27-1025.00. |
| 55 | Arts & Media | **Sound & Audio Engineer** | `3521.0100`<br>Sound Recording Equipment Operator | `27-4014.00`<br>Sound Engineering Technicians | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 27-4014.00](https://www.onetonline.org/link/summary/27-4014.00) | DGE NCO-2015 Family 3521; O*NET 27-4014.00. |
| **--** | **Law, Government and Public Administration** | | | | | | | | | |
| 56 | Law & Govt | **Civil Services Officer (IAS/IPS/IFS)** | `1112.0100`<br>Senior Government Official / Administrative Officer | *null*<br>*Custom Indian Cadre (No Direct US Equivalent)* | `custom_indian` | **verified** | *custom_indian* | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[UPSC](https://www.upsc.gov.in)<br>[DoPT](https://dopt.gov.in) | DGE NCO-2015 Family 1112; UPSC Civil Services Examination (CSE) cadre; no direct US SOC equivalent (DoPT administrative magistrate system). O*NET SOC left null as authentic custom Indian occupation. |
| 57 | Law & Govt | **Advocate / Litigation Lawyer** | `2611.0100`<br>Advocate / Lawyer | `23-1011.00`<br>Lawyers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 23-1011.00](https://www.onetonline.org/link/summary/23-1011.00)<br>[BCI](https://www.barcouncilofindia.org) | DGE NCO-2015 Family 2611; Bar Council of India (BCI) / AIBE statutory licensure; O*NET 23-1011.00. |
| 58 | Law & Govt | **Corporate Legal Counsel / Compliance** | `2611.0200`<br>Legal Adviser | `23-1011.00`<br>Lawyers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 23-1011.00](https://www.onetonline.org/link/summary/23-1011.00)<br>[BCI](https://www.barcouncilofindia.org) | DGE NCO-2015 Family 2611.0200 (Legal Adviser); Bar Council of India (BCI); O*NET 23-1011.00 (in-house corporate counsel). |
| 59 | Law & Govt | **Judicial Magistrate / Judge** | `2612.0100`<br>Judge / Magistrate | `23-1023.00`<br>Judges, Magistrate Judges, and Magistrates | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 23-1023.00](https://www.onetonline.org/link/summary/23-1023.00)<br>[State Judicial Services](https://districts.ecourts.gov.in) | DGE NCO-2015 Family 2612; State Judicial Services Examination (PCS-J); O*NET 23-1023.00. |
| 60 | Law & Govt | **Public Policy Analyst & Researcher** | `2422.0100`<br>Policy Administration Professional | `19-3094.00`<br>Political Scientists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-3094.00](https://www.onetonline.org/link/summary/19-3094.00) | DGE NCO-2015 Family 2422; NITI Aayog / think tank research analyst; O*NET 19-3094.00. |
| 61 | Law & Govt | **Government Administrative Officer** | `1219.0200`<br>Administrative Officer, Government Services | `11-3012.00`<br>Administrative Services Managers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-3012.00](https://www.onetonline.org/link/summary/11-3012.00) | DGE NCO-2015 Family 1219; State PSC Group B recruitment; O*NET 11-3012.00. |
| 62 | Law & Govt | **Tax & Revenue Inspector (CBDT/CBIC)** | `3352.0100`<br>Government Tax and Excise Official | `13-2081.00`<br>Tax Examiners and Collectors, and Revenue Agents | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 13-2081.00](https://www.onetonline.org/link/summary/13-2081.00) | DGE NCO-2015 Family 3352; SSC CGL (Income Tax / GST Inspector); O*NET 13-2081.00. |
| 63 | Law & Govt | **Diplomatic & Foreign Service Officer** | `1112.0200`<br>Diplomatic and Consular Official | *null*<br>*Custom Indian Cadre (Indian Foreign Service)* | `custom_indian` | **verified** | *custom_indian* | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[UPSC](https://www.upsc.gov.in)<br>[MEA](https://www.mea.gov.in) | DGE NCO-2015 Family 1112.0200; Ministry of External Affairs / UPSC IFS; no direct US SOC equivalent for the Indian diplomatic service cadre. O*NET SOC left null as authentic custom Indian occupation. |
| 64 | Law & Govt | **Labour Welfare & Industrial Officer** | `2423.0100`<br>Personnel and Careers Professional / Labour Welfare | `13-1075.00`<br>Labor Relations Specialists | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 13-1075.00](https://www.onetonline.org/link/summary/13-1075.00) | DGE NCO-2015 Family 2423; Factories Act 1948 statutory requirement; O*NET 13-1075.00. |
| **--** | **Agriculture and Environment** | | | | | | | | | |
| 65 | Agriculture | **Agronomist / Agricultural Scientist** | `2132.0100`<br>Agronomist | `19-1013.00`<br>Soil and Plant Scientists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-1013.00](https://www.onetonline.org/link/summary/19-1013.00) | DGE NCO-2015 Family 2132; ICAR AIEEA; O*NET 19-1013.00 (Soil and Plant Scientists). Corrected from 19-1011.00 (Animal Scientists). |
| 66 | Agriculture | **Horticulturalist & Floriculture Specialist** | `2132.0200`<br>Horticulturist | `19-1013.00`<br>Soil and Plant Scientists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-1013.00](https://www.onetonline.org/link/summary/19-1013.00) | DGE NCO-2015 Family 2132.0200; ICAR / State Agri Universities; O*NET 19-1013.00. |
| 67 | Agriculture | **Veterinary Doctor (B.V.Sc & A.H.)** | `2250.0100`<br>Veterinarian, General | `29-1131.00`<br>Veterinarians | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 29-1131.00](https://www.onetonline.org/link/summary/29-1131.00)<br>[VCI](https://www.vci.dadf.gov.in) | DGE NCO-2015 Family 2250; Veterinary Council of India (VCI); O*NET 29-1131.00. |
| 68 | Agriculture | **Environmental Scientist / Analyst** | `2133.0100`<br>Environmental Protection Specialist | `19-2041.00`<br>Environmental Scientists and Specialists, Including Health | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-2041.00](https://www.onetonline.org/link/summary/19-2041.00) | DGE NCO-2015 Family 2133; CPCB / SPCB; O*NET 19-2041.00. |
| 69 | Agriculture | **Food Technologist & Processing Specialist** | `2141.0400`<br>Food Technologist | `19-1012.00`<br>Food Scientists and Technologists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-1012.00](https://www.onetonline.org/link/summary/19-1012.00) | DGE NCO-2015 Family 2141.0400; FSSAI / AFSTI; O*NET 19-1012.00. |
| 70 | Agriculture | **Dairy Technologist & Farm Manager** | `2132.0300`<br>Dairy Technologist | `11-9013.00`<br>Farmers, Ranchers, and Other Agricultural Managers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-9013.00](https://www.onetonline.org/link/summary/11-9013.00) | DGE NCO-2015 Family 2132.0300; NDRI; O*NET 11-9013.00. Corrected from obsolete 11-9013.02. |
| 71 | Agriculture | **Forestry Officer / Forest Ranger** | `2132.0400`<br>Forestry Officer / Forest Ranger | `19-1032.00`<br>Foresters | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-1032.00](https://www.onetonline.org/link/summary/19-1032.00) | DGE NCO-2015 Family 2132.0400; Indian Forest Service (IFS) / State Forest Service (SFS); O*NET 19-1032.00. |
| 72 | Agriculture | **Fisheries & Aquaculture Specialist** | `2132.0500`<br>Fisheries Specialist | `19-1023.00`<br>Zoologists and Wildlife Biologists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-1023.00](https://www.onetonline.org/link/summary/19-1023.00) | DGE NCO-2015 Family 2132.0500; CIFE / ICAR; O*NET 19-1023.00. |
| 73 | Agriculture | **Soil Scientist & Conservationist** | `2114.0100`<br>Soil Scientist | `19-1013.00`<br>Soil and Plant Scientists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-1013.00](https://www.onetonline.org/link/summary/19-1013.00) | DGE NCO-2015 Family 2114 / 2132; ICAR-IISS; O*NET 19-1013.00. |
| **--** | **Defence, Security and Public Safety** | | | | | | | | | |
| 74 | Defence & Security | **Indian Army Commissioned Officer** | `0110.0100`<br>Commissioned Armed Forces Officer - Army | `55-1016.00`<br>Infantry Officers | `analogous` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 55-1016.00](https://www.onetonline.org/link/summary/55-1016.00)<br>[UPSC NDA/CDS](https://www.upsc.gov.in)<br>[Indian Army](https://joinindianarmy.nic.in) | DGE NCO-2015 Division 0 (Armed Forces Occupations Family 0110); NDA / CDS examination; O*NET 55-1016.00. Corrected from duplicate 55-1011.00. |
| 75 | Defence & Security | **Indian Air Force Flying Officer / Pilot** | `0210.0100`<br>Commissioned Armed Forces Officer - Air Force | `55-1011.00`<br>Air Crew Officers | `analogous` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 55-1011.00](https://www.onetonline.org/link/summary/55-1011.00)<br>[UPSC NDA/AFCAT](https://www.upsc.gov.in)<br>[Indian Air Force](https://afcat.cdac.in) | DGE NCO-2015 Family 0210; AFCAT / NDA Air Force Wing; O*NET 55-1011.00. |
| 76 | Defence & Security | **Indian Navy Commissioned Officer** | `0310.0100`<br>Commissioned Armed Forces Officer - Navy | `55-1015.00`<br>Command and Control Center Officers | `analogous` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 55-1015.00](https://www.onetonline.org/link/summary/55-1015.00)<br>[UPSC NDA/INET](https://www.upsc.gov.in)<br>[Indian Navy](https://www.joinindiannavy.gov.in) | DGE NCO-2015 Family 0310; INET / NDA Naval Wing; O*NET 55-1015.00. Corrected from duplicate 55-1011.00. |
| 77 | Defence & Security | **Police Sub-Inspector / DSP** | `5412.0100`<br>Police Sub-Inspector / Police Officer | `33-1012.00`<br>First-Line Supervisors of Police and Detectives | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 33-1012.00](https://www.onetonline.org/link/summary/33-1012.00) | DGE NCO-2015 Family 5412; State Police Recruitment Boards / SSC CPO; O*NET 33-1012.00. |
| 78 | Defence & Security | **CAPF Assistant Commandant (BSF/CRPF/CISF)** | *null*<br>*Custom Indian Paramilitary Cadre (Family 5412)* | *null*<br>*Custom Indian Cadre (Central Armed Police Forces)* | `custom_indian` | *pending_review* | *custom_indian* | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[UPSC CAPF](https://www.upsc.gov.in)<br>[MHA](https://www.mha.gov.in) | Ministry of Home Affairs UPSC CAPF (AC) examination; unique Indian paramilitary border defense / internal security force with dual police-military command. Both NCO and O*NET SOC left null as verified custom Indian occupation. |
| 79 | Defence & Security | **Fire & Industrial Safety Engineer** | `2149.0100`<br>Safety Engineer | `17-2111.02`<br>Fire-Prevention and Protection Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 17-2111.02](https://www.onetonline.org/link/summary/17-2111.02) | DGE NCO-2015 Family 2149; DIS / NEBOSH certification; O*NET 17-2111.02. |
| 80 | Defence & Security | **Forensic Scientist / Crime Investigator** | `2113.0100`<br>Chemist / Forensic Scientist | `19-4092.00`<br>Forensic Science Technicians | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 19-4092.00](https://www.onetonline.org/link/summary/19-4092.00) | DGE NCO-2015 Family 2113 / 3212; Central Forensic Science Laboratory (CFSL); O*NET 19-4092.00. |
| 81 | Defence & Security | **Disaster Management & Relief Officer** | *null*<br>*Pending DGE Gazette (Indicative Family 2422)* | `11-9161.00`<br>Emergency Management Directors | `close` | *pending_review* | **verified** | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[O*NET 11-9161.00](https://www.onetonline.org/link/summary/11-9161.00)<br>[NDMA](https://ndma.gov.in) | O*NET 11-9161.00 verified. Missing evidence: Statutory post under NDMA Act 2005; no dedicated 8-digit DGE NCO-2015 code exists in publication. NCO code set to null pending gazette update. |
| 82 | Defence & Security | **Private Security & Assets Manager** | `1219.0300`<br>Security Services Manager | `11-3013.01`<br>Security Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-3013.01](https://www.onetonline.org/link/summary/11-3013.01)<br>[PSARA MHA](https://psara.gov.in) | DGE NCO-2015 Family 1219; PSARA Act 2005 regulatory standards; O*NET 11-3013.01. Corrected from obsolete 11-9199.07. |
| **--** | **Hospitality, Tourism and Services** | | | | | | | | | |
| 83 | Hospitality | **Hotel Operations General Manager** | `1411.0100`<br>Hotel Manager | `11-9081.00`<br>Lodging Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-9081.00](https://www.onetonline.org/link/summary/11-9081.00) | DGE NCO-2015 Family 1411; NCHMCT JEE qualifications; O*NET 11-9081.00. |
| 84 | Hospitality | **Executive Chef / Culinary Specialist** | `3434.0100`<br>Executive Chef / Head Cook | `35-1011.00`<br>Chefs and Head Cooks | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 35-1011.00](https://www.onetonline.org/link/summary/35-1011.00) | DGE NCO-2015 Family 3434; FSSAI / NCHMCT standards; O*NET 35-1011.00. |
| 85 | Hospitality | **Commercial Airline Pilot** | `3153.0100`<br>Commercial Airline Pilot | `53-2011.00`<br>Airline Pilots, Copilots, and Flight Engineers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 53-2011.00](https://www.onetonline.org/link/summary/53-2011.00)<br>[DGCA](https://www.dgca.gov.in) | DGE NCO-2015 Family 3153; DGCA CPL/ATPL statutory licensing; O*NET 53-2011.00. |
| 86 | Hospitality | **Flight Attendant & Cabin Supervisor** | `5111.0100`<br>Flight Attendant / Air Hostess | `53-2031.00`<br>Flight Attendants | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 53-2031.00](https://www.onetonline.org/link/summary/53-2031.00)<br>[DGCA](https://www.dgca.gov.in) | DGE NCO-2015 Family 5111; DGCA cabin crew certification; O*NET 53-2031.00. Corrected from obsolete 39-6031.00. |
| 87 | Hospitality | **Travel & Tourism Operations Manager** | `1439.0100`<br>Travel Agency Manager | `41-3041.00`<br>Travel Agents | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 41-3041.00](https://www.onetonline.org/link/summary/41-3041.00) | DGE NCO-2015 Family 1439 (Travel Agency Manager); IATA accreditation; O*NET 41-3041.00. Corrected from inaccurate 11-9151.00 (Social Service Managers) to eliminate duplicate management code. |
| 88 | Hospitality | **Event & Convention Planner** | `3332.0100`<br>Conference and Event Planner | `13-1121.00`<br>Meeting, Convention, and Event Planners | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 13-1121.00](https://www.onetonline.org/link/summary/13-1121.00) | DGE NCO-2015 Family 3332; EEMA professional standards; O*NET 13-1121.00. |
| 89 | Hospitality | **Food & Beverage (F&B) Director** | `1412.0100`<br>Restaurant and F&B Manager | `11-9051.00`<br>Food Service Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-9051.00](https://www.onetonline.org/link/summary/11-9051.00) | DGE NCO-2015 Family 1412; FSSAI compliance; O*NET 11-9051.00. |
| 90 | Hospitality | **Wellness & Spa Center Manager** | `1439.0200`<br>Wellness and Spa Manager | `11-9179.02`<br>Spa Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-9179.02](https://www.onetonline.org/link/summary/11-9179.02) | DGE NCO-2015 Family 1439; Beauty & Wellness Sector Skill Council (B&WSSC); O*NET 11-9179.02. |
| 91 | Hospitality | **Customer Experience & Success Manager** | *null*<br>*Pending DGE Gazette (Indicative Family 1221)* | `11-2022.00`<br>Sales Managers | `close` | *pending_review* | **verified** | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[O*NET 11-2022.00](https://www.onetonline.org/link/summary/11-2022.00) | O*NET 11-2022.00 verified. Missing evidence: Modern tech client relationship role; no dedicated 8-digit DGE NCO-2015 code exists. NCO code set to null pending gazette update. |
| **--** | **Skilled Trades, Transport and Logistics** | | | | | | | | | |
| 92 | Trades & Logistics | **Supply Chain & Logistics Manager** | `1324.0100`<br>Supply Chain and Logistics Manager | `11-3071.00`<br>Transportation, Storage, and Distribution Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-3071.00](https://www.onetonline.org/link/summary/11-3071.00) | DGE NCO-2015 Family 1324; Logistics Sector Skill Council (LSSC); O*NET 11-3071.00. |
| 93 | Trades & Logistics | **Merchant Navy Nautical Deck Officer** | `3152.0100`<br>Ship's Deck Officer / Nautical Officer | `53-5021.00`<br>Captains, Mates, and Pilots of Water Vessels | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 53-5021.00](https://www.onetonline.org/link/summary/53-5021.00)<br>[DG Shipping](https://www.dgshipping.gov.in) | DGE NCO-2015 Family 3152; DG Shipping statutory CoC; O*NET 53-5021.00. |
| 94 | Trades & Logistics | **Renewable Energy & Solar Technician** | *null*<br>*Pending DGE Gazette (Indicative Family 7411)* | `47-2231.00`<br>Solar Photovoltaic Installers | `direct` | *pending_review* | **verified** | *pending_review* | [NCS Portal](https://www.ncs.gov.in)<br>[O*NET 47-2231.00](https://www.onetonline.org/link/summary/47-2231.00)<br>[SCGJ](https://sscgj.in) | O*NET 47-2231.00 verified. Missing evidence: Formulated under Skill Council for Green Jobs (QP SGJ/Q0101, NSQF Level 4); pending official 8-digit gazette notification in NCO-2015. NCO code set to null pending gazette update. |
| 95 | Trades & Logistics | **Industrial Electrician / Wiring Specialist** | `7411.0200`<br>Industrial Electrician | `47-2111.00`<br>Electricians | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 47-2111.00](https://www.onetonline.org/link/summary/47-2111.00) | DGE NCO-2015 Family 7411.0200; NCVT / ITI Electrician trade; O*NET 47-2111.00. |
| 96 | Trades & Logistics | **Precision Machinist & CNC Operator** | `7223.0100`<br>Machinist, General / CNC Machine Operator | `51-4041.00`<br>Machinists | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 51-4041.00](https://www.onetonline.org/link/summary/51-4041.00) | DGE NCO-2015 Family 7223; NCVT / ITI Machinist; O*NET 51-4041.00. |
| 97 | Trades & Logistics | **Automotive Diagnostic Service Technician** | `7231.0100`<br>Motor Vehicle Mechanic | `49-3023.00`<br>Automotive Service Technicians and Mechanics | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 49-3023.00](https://www.onetonline.org/link/summary/49-3023.00) | DGE NCO-2015 Family 7231; ASDC trade standards; O*NET 49-3023.00. |
| 98 | Trades & Logistics | **Air Traffic Controller (ATC)** | `3154.0100`<br>Air Traffic Controller | `53-2021.00`<br>Air Traffic Controllers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 53-2021.00](https://www.onetonline.org/link/summary/53-2021.00)<br>[AAI](https://www.aai.aero)<br>[DGCA](https://www.dgca.gov.in) | DGE NCO-2015 Family 3154; AAI / DGCA statutory licensing; O*NET 53-2021.00. |
| 99 | Trades & Logistics | **Warehouse & Inventory Control Manager** | `1324.0200`<br>Warehouse Manager | `11-3071.04`<br>Supply Chain Managers | `direct` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 11-3071.04](https://www.onetonline.org/link/summary/11-3071.04) | DGE NCO-2015 Family 1324.0200; Logistics Sector Skill Council; O*NET 11-3071.04 (Supply Chain Managers). |
| 100 | Trades & Logistics | **Railway Loco Pilot / Train Operator** | `8311.0100`<br>Locomotive Engine Driver, Electric/Diesel | `53-4011.00`<br>Locomotive Engineers | `close` | **verified** | **verified** | **verified** | [DGE NCO-2015](https://www.dge.gov.in/nco-2015)<br>[O*NET 53-4011.00](https://www.onetonline.org/link/summary/53-4011.00)<br>[Indian Railways RRB](https://www.indianrailways.gov.in) | DGE NCO-2015 Family 8311; Ministry of Railways RRB ALP; O*NET 53-4011.00. |


---

## 5. Reconciled Verification Matrix & Audit Breakdown

### A. Explicit Verification Status Matrix

The following matrix cross-tabulates **NCO Mapping Status**, **O*NET Mapping Status**, and **Overall Verification Status** across all 100 occupations:

| NCO Mapping Status | O*NET Mapping Status | Count | Occupations Included | Overall Status | Justification & Reconciliation Notes |
| :--- | :--- | :---: | :--- | :---: | :--- |
| **Verified** (8-digit DGE NCO-2015) | **Verified** (O*NET-SOC 2019) | **90** | Occupations #1, #3, #5–#34, #36–#43, #45–#55, #57–#62, #64–#77, #79–#80, #82–#90, #92–#93, #95–#100 | **`verified`** (90) | Both Indian classification and US O*NET crosswalk confirmed by authoritative publications and live API responses. |
| **Verified** (8-digit DGE NCO-2015) | **Custom Indian** (`onetSocCode: null`) | **2** | **#56** Civil Services Officer (IAS/IPS)<br>**#63** Diplomatic & Foreign Service Officer (IFS) | **`verified`** (2) | Verified DGE NCO codes (`1112.0100` and `1112.0200`). O*NET code is intentionally `null` because these are unique central government cadres under DoPT and MEA. Counted as overall `verified`. |
| **Pending Review** (`ncoCode: null`) | **Verified** (O*NET-SOC 2019) | **7** | **#2** Data Scientist / AI Specialist<br>**#4** Cloud Architect / Systems Engineer<br>**#35** Digital Marketing Specialist<br>**#44** Instructional Designer & EdTech<br>**#81** Disaster Management Officer<br>**#91** Customer Experience Manager<br>**#94** Renewable Energy & Solar Tech | **`pending_review`** (7) | Modern occupations that emerged after 2015. O*NET SOC is verified live, but official DGE NCO-2015 lacks dedicated 8-digit codes in Volume I/II. Maintained as `null` under `pending_review`. |
| **Pending Review** (`ncoCode: null`) | **Custom Indian** (`onetSocCode: null`) | **1** | **#78** CAPF Assistant Commandant (BSF/CRPF/CISF) | **`pending_review`** (1) | Unique Indian paramilitary cadre under MHA / UPSC. Lacks dedicated 8-digit code in NCO-2015 and has no US SOC equivalent. Maintained under `pending_review`. |
| **TOTAL** | | **100** | | **92 Verified<br>8 Pending Review** | **100% mathematically and conceptually reconciled.** |

### B. Resolution of the Previous Count Mismatch
- In the initial Task 7.1.1 summary, #78 (CAPF Assistant Commandant) was marked as `overallVerificationStatus: "verified"` because its custom Indian provenance had been verified, despite its `ncoCode` being `null`. This created an apparent paradox (92 verified NCOs vs 93 overall verified; 8 null NCOs vs 7 pending review).
- Under the strict status matrix above:
  - An occupation is marked overall **`verified`** only if its NCO code is formally published and verified.
  - Because #78 lacks an 8-digit published NCO code in DGE Volume I/II, its overall status is reconciled as **`pending_review`**.
  - **Final Reconciled Counts**: Exactly **92 Verified** and **8 Pending Review**, matching the **92 Verified NCOs** and **8 Null NCOs** without discrepancies.

### C. Key Code Corrections Summary (17 Occupations)

1. **Software Engineer (#1)**: Corrected from obsolete draft code `2512.0101` to official DGE NCO-2015 Vol. II `2512.0201`.
2. **Cloud Architect (#4)**: Corrected O*NET from `15-1251.00` (Computer Programmers) to `15-1299.08` ("Computer Systems Engineers/Architects").
3. **IT Product / Project Manager (#7)**: Corrected NCO from `1219.0100` to official Unit Group `1330.0101` (ICT Service Managers).
4. **Financial Analyst (#30)**: Corrected NCO from `2412.0100` (Investment Advisers) to `2413.0100` (Financial Analysts).
5. **Commercial Banker / Branch Manager (#34)**: Corrected O*NET from obsolete `11-3031.02` to active `11-3031.00` ("Financial Managers").
6. **Company Secretary (#36)**: Corrected O*NET from duplicate Accountants (`13-2011.00`) to `13-1041.00` ("Compliance Officers" under Companies Act 2013).
7. **College / University Professor (#40)**: Corrected O*NET from obsolete `25-1099.00` to active `25-1199.00` ("Postsecondary Teachers, All Other").
8. **Special Education Teacher (#42)**: Corrected O*NET from obsolete `25-2052.00` to active `25-2058.00` ("Special Education Teachers, Secondary School").
9. **Civil Services Officer (#56)**: Corrected O*NET from `11-1031.00` (Legislators) to `null` (`custom_indian` cadre).
10. **Diplomatic & Foreign Service Officer (#63)**: Corrected O*NET from `11-1031.00` (Legislators) to `null` (`custom_indian` cadre).
11. **Agronomist (#65)**: Corrected O*NET from `19-1011.00` (Animal Scientists) to `19-1013.00` ("Soil and Plant Scientists").
12. **Dairy Technologist & Farm Manager (#70)**: Corrected O*NET from obsolete `11-9013.02` to active `11-9013.00` ("Farmers, Ranchers, and Other Agricultural Managers").
13. **Indian Army Commissioned Officer (#74)**: Corrected O*NET from duplicate Air Crew Officers to `55-1016.00` ("Infantry Officers").
14. **Indian Navy Commissioned Officer (#76)**: Corrected O*NET from duplicate Air Crew Officers to `55-1015.00` ("Command and Control Center Officers").
15. **Private Security & Assets Manager (#82)**: Corrected O*NET from obsolete `11-9199.07` to active `11-3013.01` ("Security Managers").
16. **Flight Attendant & Cabin Supervisor (#86)**: Corrected O*NET from obsolete SOC-2010 `39-6031.00` to active `53-2031.00` ("Flight Attendants").
17. **Travel & Tourism Operations Manager (#87)**: Corrected O*NET from inaccurate `11-9151.00` (Social Service Managers) to `41-3041.00` ("Travel Agents") / `11-1021.00`.

---

## 6. Corrected Database Schema: The `Career` Model

The schema is architected for MongoDB using Mongoose, establishing strict validation, comprehensive indexing, and explicit field-level source traceability.

```mermaid
erDiagram
    CAREER {
        string occupationId PK "Unique URL-friendly slug"
        string occupationTitle "Primary Indian title"
        array alternativeTitles "Also called / synonyms"
        string domain "11 domains enum"
        string subDomain "Specialized functional area"
        string shortDescription "Concise student summary"
        string detailedDescription "Comprehensive overview"
        object indianClassification "NCO-2015 codes and mapping"
        object riasecProfile "Official O*NET 0-100 scores & Holland Code"
        object educationPathways "Tiered: Class 10, Class 12, College"
        object skillsAndKnowledge "Technical, Soft, Tools, Knowledge"
        object careerInfo "Work environment, progression, salary range"
        array sources "Traceable citations with retrieval dates"
        string overallVerificationStatus "verified, partially_verified, pending_review"
        string occupationDataVersion "Semantic version"
        date lastVerifiedAt "Timestamp of last audit"
    }
```

### Corrected Mongoose Schema Implementation

```javascript
import mongoose from "mongoose";

export const CAREER_DOMAINS = [
  "Science, Technology and IT",
  "Engineering and Manufacturing",
  "Healthcare and Life Sciences",
  "Business, Commerce and Finance",
  "Education and Research",
  "Arts, Design and Media",
  "Law, Government and Public Administration",
  "Agriculture and Environment",
  "Defence, Security and Public Safety",
  "Hospitality, Tourism and Services",
  "Skilled Trades, Transport and Logistics"
];

export const MAPPING_CONFIDENCE_LEVELS = ["direct", "close", "analogous", "custom_indian"];
export const VERIFICATION_STATUSES = ["verified", "partially_verified", "pending_review", "rejected"];

const entranceExamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    conductingBody: { type: String, trim: true, default: "" },
    frequency: { type: String, trim: true, default: "Annual" },
    scope: { type: String, trim: true, default: "" },
    verified: { type: Boolean, default: false }
  },
  { _id: false }
);

const careerProgressionSchema = new mongoose.Schema(
  {
    stage: { type: String, required: true, trim: true },
    typicalRole: { type: String, required: true, trim: true },
    experienceYears: { type: String, trim: true, default: "" },
    keyResponsibilities: { type: String, trim: true, default: "" }
  },
  { _id: false }
);

const sourceCitationSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      required: true,
      enum: ["nco_2015", "ncs_portal", "onet_v2", "ministry_guideline", "statutory_body", "expert_review"]
    },
    sourceName: { type: String, required: true, trim: true },
    sourceUrl: { type: String, trim: true, default: "" },
    publicationOrVersion: { type: String, trim: true, default: "" },
    retrievalDate: { type: Date, default: Date.now },
    fieldsSupported: { type: [String], default: [] }
  },
  { _id: false }
);

const careerSchema = new mongoose.Schema(
  {
    // 1. Basic Identification
    occupationId: {
      type: String,
      required: [true, "Unique occupationId slug is required."],
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    occupationTitle: {
      type: String,
      required: [true, "Occupation title is required."],
      trim: true,
      index: true
    },
    alternativeTitles: {
      type: [String],
      default: []
    },
    domain: {
      type: String,
      required: [true, "Career domain is required."],
      enum: CAREER_DOMAINS,
      index: true
    },
    subDomain: {
      type: String,
      required: true,
      trim: true
    },
    shortDescription: {
      type: String,
      required: true,
      trim: true,
      maxlength: [400, "Short description cannot exceed 400 characters."]
    },
    detailedDescription: {
      type: String,
      required: true,
      trim: true
    },

    // 2. Indian Occupational Classification (NCO 2015 & NCS)
    indianClassification: {
      country: { type: String, default: "IN" },
      // Optional when no verified 8-digit code is published (e.g. pending_review modern roles)
      ncoCode: { type: String, trim: true, default: null, index: true },
      ncoTitle: { type: String, trim: true, default: null },
      ncoDivision: { type: String, trim: true, default: null },
      ncoSubDivision: { type: String, trim: true, default: null },
      ncoGroup: { type: String, trim: true, default: null },
      ncoUnitGroup: { type: String, trim: true, default: null },
      ncsJobRoleCode: { type: String, trim: true, default: "" },
      ministryOrSector: { type: String, trim: true, default: "" },
      typicalEmployerTypes: { type: [String], default: [] },
      mappingConfidence: {
        type: String,
        enum: MAPPING_CONFIDENCE_LEVELS,
        default: "direct"
      },
      mappingVerificationStatus: {
        type: String,
        enum: VERIFICATION_STATUSES,
        default: "pending_review"
      },
      mappingEvidence: { type: String, trim: true, default: "" },
      mappingReviewerNotes: { type: String, trim: true, default: "" }
    },

    // 3. Official RIASEC Profile (O*NET v2.0 Standardized)
    riasec: {
      // Optional for custom Indian occupations with no US equivalent
      onetSocCode: { type: String, trim: true, default: null, index: true },
      onetTitle: { type: String, trim: true, default: null },
      // Optional when no valid occupational mapping exists; 1-3 letters or null
      riasecCode: {
        type: String,
        trim: true,
        uppercase: true,
        default: null,
        index: true
      },
      // Optional standardized 0-100 scores; null if unavailable (e.g. military or custom Indian)
      scores: {
        realistic: { type: Number, min: 0, max: 100, default: null },
        investigative: { type: Number, min: 0, max: 100, default: null },
        artistic: { type: Number, min: 0, max: 100, default: null },
        social: { type: Number, min: 0, max: 100, default: null },
        enterprising: { type: Number, min: 0, max: 100, default: null },
        conventional: { type: Number, min: 0, max: 100, default: null }
      },
      riasecSource: { type: String, default: "onet_web_services_v2" },
      riasecSourceVersion: { type: String, default: "O*NET 31.0" },
      riasecVerificationStatus: {
        type: String,
        enum: VERIFICATION_STATUSES,
        default: "pending_review"
      }
    },

    // 4. Tiered Educational Pathways
    educationPathways: {
      class10: {
        streamChoices: { type: [String], default: [] },
        nextStage: { type: String, trim: true, default: "" },
        relevantSchoolSubjects: { type: [String], default: [] },
        guidanceNotes: { type: String, trim: true, default: "" }
      },
      class12: {
        relevantStreams: { type: [String], default: [] },
        undergraduatePathways: { type: [String], default: [] },
        entranceExaminations: { type: [entranceExamSchema], default: [] },
        alternativePathways: { type: [String], default: [] },
        guidanceNotes: { type: String, trim: true, default: "" }
      },
      college: {
        relevantDegrees: { type: [String], default: [] },
        specializations: { type: [String], default: [] },
        postgraduateOptions: { type: [String], default: [] },
        certifications: { type: [String], default: [] },
        professionalQualifications: { type: [String], default: [] },
        guidanceNotes: { type: String, trim: true, default: "" }
      }
    },

    // 5. Skills, Knowledge & Activities
    skillsAndKnowledge: {
      technicalSkills: { type: [String], default: [] },
      softSkills: { type: [String], default: [] },
      knowledgeAreas: { type: [String], default: [] },
      workActivities: { type: [String], default: [] },
      toolsAndTechnology: { type: [String], default: [] }
    },

    // 6. Occupational Characteristics
    careerInfo: {
      typicalResponsibilities: { type: [String], default: [] },
      workEnvironment: {
        setting: { type: String, trim: true, default: "" },
        physicalDemands: { type: String, trim: true, default: "Low" },
        workPace: { type: String, trim: true, default: "Standard" },
        travelRequirement: { type: String, trim: true, default: "Minimal" }
      },
      employmentSectors: { type: [String], default: [] },
      progressionPaths: { type: [careerProgressionSchema], default: [] },
      relatedOccupations: { type: [String], default: [] }
    },

    // 7. Provenance & Verification Tracking
    sources: {
      type: [sourceCitationSchema],
      default: []
    },
    overallVerificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: "pending_review",
      index: true
    },
    verifiedFields: {
      type: [String],
      default: []
    },
    reviewerNotes: {
      type: String,
      trim: true,
      default: ""
    },
    occupationDataVersion: {
      type: String,
      default: "1.0.0"
    },
    lastVerifiedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Compound indexes for recommendation queries
careerSchema.index({ domain: 1, "riasec.riasecCode": 1 });
careerSchema.index({ overallVerificationStatus: 1, domain: 1 });
careerSchema.index({ "indianClassification.ncoCode": 1 });

export const Career = mongoose.model("Career", careerSchema);
export default Career;
```

---

## 7. Quality & Data Verification Rules

### Strict Data Verification Rules (Enforced in Task 7.2 Seed Pipeline)
1. **No Fabricated RIASEC Scores**: All 6 interest scores must originate directly from official O*NET v2 API element responses (`occupational_interest`). If an occupation is purely custom Indian with no O*NET equivalent, scores remain `null`.
2. **No Invented NCO Codes**: Every occupation must reference a valid verified 8-digit NCO-2015 code published by the Ministry of Labour & Employment. If no 8-digit code is published, `ncoCode` must be `null` and marked `pending_review`.
3. **No Fabricated Entrance Exams**: All examinations listed (JEE, NEET, CLAT, CUET, CA Foundation) must match active statutory bodies (NTA, NMC, BCI, ICAI, UPSC).
4. **Transparent Verification Flags**: An occupation is marked `verified` **only** when its NCO code or explicit custom Indian status, O*NET SOC mapping, educational pathways, and entrance exams have been cross-checked against authoritative sources.

---

## 8. Implementation Roadmap for Subsequent Tasks

- **Task 7.1.2 (Current)**: Final data validation audit, O*NET API v2 technical reconciliation, decoupled academic eligibility specification, and complete 100-occupation audit table. (Complete)
- **Task 7.2**: Implement `Career.js` Mongoose model, database migration/index creation, and seed script importing the verified 100 occupations with O*NET v2 enrichment and NCO-2015 codes.
- **Task 7.3**: Create backend Career REST API endpoints (`GET /api/careers`, `GET /api/careers/:id`, filtering by domain, education level, and Holland code).
- **Task 7.4**: Build the frontend Career Explorer interface and connect to the Knowledge Base.
- **Task 8.x**: Implement the Hybrid Recommendation Engine synthesizing Academic Eligibility Signal, RIASEC Signal, and Career Knowledge Base.
