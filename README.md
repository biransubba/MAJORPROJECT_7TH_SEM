# AI-Based Education and Career Recommendation System

An AI-assisted education and career guidance web application designed to help students explore suitable academic and career pathways through academic performance prediction, RIASEC interest assessment, and hybrid career recommendation.

## Project Objectives

The system is designed to eventually support three student categories:

- **Class 10 – Beginner**: Foundational stream selection and early career exploration.
- **Class 12 – Intermediate**: Higher-education degree, entrance pathway, and domain planning.
- **College Students – Advanced**: Specialization alignment, skill gap awareness, and career targeting.

## Planned System Modules

1. **Module 1: Academic Performance Prediction**
   - Uses the Colombian Student Exam Records dataset (to be inspected and validated prior to modeling).
   - Performs data cleaning, preprocessing, classification model training/evaluation, and prediction explainability.
   - Strictly avoids synthetic datasets, fabricated labels, or hardcoded accuracy claims.

2. **Module 2: RIASEC Interest Assessment**
   - Integrates the official **O*NET 30-question Mini-IP** via the O*NET Web Services API.
   - Stores API credentials securely on the backend only.
   - Retrieves real assessment questions and scoring for **Realistic (R)**, **Investigative (I)**, **Artistic (A)**, **Social (S)**, **Enterprising (E)**, and **Conventional (C)** dimensions.

3. **Module 3: Career Knowledge Base**
   - Persists structured occupational records in MongoDB covering major career domains relevant to India.
   - Combines O*NET occupational interest profiles with Indian career frameworks from **NCS** (National Career Service) and **NCO** (National Classification of Occupations).
   - Tracks required qualifications, skills, descriptions, RIASEC profiles, source references, and verification status.

4. **Module 4: Hybrid Career Recommendation**
   - **Signal 1 (Conditional)**: ML-based career prediction, enabled only if a valid career-labelled dataset is obtained (the Colombian academic dataset does not contain career labels).
   - **Signal 2**: Similarity matching between a student's RIASEC profile and occupational RIASEC profiles.
   - Ranks suitable career options considering academic performance and education pathways, with transparent explanations for each recommendation.

## Technology Stack

- **Frontend**: React.js, Vite, Tailwind CSS, React Router, Recharts
- **Backend**: Node.js, Express.js, MongoDB, Mongoose, JWT Authentication
- **Machine Learning**: Python, Pandas, NumPy, Scikit-learn, Flask, Joblib
- **External Integration**: O*NET Interest Profiler API (30-question Mini-IP)

## Project Architecture

```text
project_7/ (AI-Career-Recommendation root)
├── frontend/                  # React + Vite + Tailwind CSS client
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── backend/                   # Node.js + Express + MongoDB API
│   ├── config/
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/
│   │   └── healthController.js
│   ├── middleware/
│   │   └── errorMiddleware.js
│   ├── models/
│   ├── routes/
│   │   └── healthRoutes.js
│   ├── services/
│   ├── utils/
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── ml-service/                # Python + Flask + Scikit-learn microservice
│   ├── datasets/
│   ├── evaluation/
│   ├── models/
│   ├── notebooks/
│   ├── preprocessing/
│   ├── training/
│   ├── .env.example
│   ├── app.py
│   └── requirements.txt
├── documentation/             # Architecture notes, dataset reports, API specs
├── .env.example               # Consolidated environment variable reference
├── .gitignore
└── README.md
```

### Communication Flow

`Frontend (Vite / React :5173)` -> `Backend API (Express :5000)` -> `MongoDB` / `O*NET API` / `ML Service (Flask :5001)`

## Setup & Run Instructions

### 1. Configure Environment Variables

Copy the service-specific `.env.example` files to `.env` before running with real services or API credentials:

- `backend/.env.example` -> `backend/.env`
- `frontend/.env.example` -> `frontend/.env`
- `ml-service/.env.example` -> `ml-service/.env`

### 2. Run the Backend (`backend/`)

```bash
cd backend
npm install
npm run dev
```

Health endpoint: `http://localhost:5000/api/health`

### 3. Run the Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Development server: `http://localhost:5173`

### 4. Run the Python ML Service (`ml-service/`)

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

Health endpoint: `http://127.0.0.1:5001/health`

## Current Milestone Status

- **Task 1 (Completed)**: Repository initialization, folder architecture, environment templates, frontend/backend/ML service skeletons, and dependency installation.
