# Playwright E2E Test Runner — CV. Sumber Artha

Automated browser test suite covering all **85 Functionality Test Cases (`TC.001` – `TC.085`)** across **Admin**, **Operator**, and **Customer (Buyer)** portals, complete with automatic screenshot capture (`screenshots/TC.xxx.png`) and Excel report population (`Test_Case_CV_Sumber_Artha_HASIL.xlsx`).

## Folder Placement

Extract `e2e-tests/` into the root of your `fullstackcapstone-main` repository and place `Test_Case_CV_Sumber_Artha-v2.xlsx` either inside `e2e-tests/` or in the repository root:

```text
fullstackcapstone-main/
├── assets/
├── backend/
├── frontend/
├── e2e-tests/
│   ├── package.json
│   ├── run-tests.js
│   ├── README.md
│   └── Test_Case_CV_Sumber_Artha-v2.xlsx
└── index.html
```

## Setup & Execution

1. **Start MySQL & the Express Backend** (in Terminal 1):
   ```bash
   cd backend
   npm start
   ```
   *(Ensure `db_sumberartha.sql`, migrations, and `seed_dummy_data.sql` have been imported into MySQL.)*

2. **Install Playwright & ExcelJS** (in Terminal 2):
   ```bash
   cd e2e-tests
   npm install
   npx playwright install chromium
   ```

3. **Run All 85 Test Cases**:
   ```bash
   npm test
   ```
   - A built-in static server automatically serves `frontend/` and `assets/` on `http://localhost:5500` (or reuses VS Code Live Server if already running).
   - Screenshots are saved to `e2e-tests/screenshots/TC.001.png` ... `TC.085.png`.
   - The completed Excel report with screenshot links and `Pass`/`Fail` statuses is saved to `e2e-tests/Test_Case_CV_Sumber_Artha_HASIL.xlsx`.
