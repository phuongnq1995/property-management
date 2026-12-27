# Property Transaction Management Web Application

A modern, responsive React web application for managing real estate property portfolios, reconciling bank transactions via Excel/CSV imports, reviewing auto-categorized financial cash flows, and tracking property deals.

---

## 🚀 Features & Capabilities

### 1. User Authentication & JWT Bearer Session
- **Authentication**: Connects to `POST http://localhost:8080/api/auth/login` (`email`, `password`) directly (without `/v1`).
- **JWT Bearer Token**: Upon login, extracts the JWT token and attaches `Authorization: Bearer <token>` to all subsequent requests.
- **Registration**: Calls `POST /api/v1/users` and immediately logs in to obtain a JWT.
- **`X-User-Id` Header**: Also passes `X-User-Id` for user-scoped endpoints.
- **Session Persistence**: JWT token and user profile persist securely in `localStorage`.

### 2. Backend Connectivity & Direct Port 8080
- The application targets `http://localhost:8080/api/v1` directly.
- Configurable via `.env` file (`VITE_API_BASE_URL=http://localhost:8080/api/v1`).

### 3. Property Portfolio Dashboard
- **Responsive Layout**: Optimized for both mobile devices and desktop displays.
- **Portfolio Analytics**: Total portfolio valuation, property count, primary residence (homestead) count, and active deals.
- **Search & Filters**: Search by title, street, or city; filter by property type (`HOUSE`, `CONDO`, `APARTMENT`, `COMMERCIAL`, `LAND`) and status (`AVAILABLE`, `UNDER_CONTRACT`, `SOLD`, `DELISTED`).
- **Property Management**: Full creation modal connecting to `POST /api/v1/properties` with full specs (beds, baths, square footage, purchase date, primary residence flag, notes).

### 4. Excel & Spreadsheet Statement Upload
- **Spreadsheet Formats**: Supports `.xlsx`, `.xls`, and `.csv`.
- **Intelligent Format Auto-Detection**:
  1. **Standard Format**: Header columns `Date`, `Value Date`, `Description`, `Reference`, `Amount`, `Currency`, `Balance`.
  2. **Vietnamese Bank Format**: Fixed-width Techcombank / Sacombank style format with automated row offset and debit/credit split.
- **Pre-Upload Client Inspection**: Immediate SheetJS parsing, row count calculation, date span detection, and preview table.
- **Multipart Upload**: Transmits file and parameters as individual form fields (`file`, `fileName`, `bankName`, `statementStartDate`, `statementEndDate`, `notes`) with Bearer token authentication to `POST /api/v1/imports`.

### 5. Transactions Review & Cash Flow Analytics
- **Inline & Bulk Re-categorization**:
  - Single record correction: `PATCH /api/v1/imports/records/{recordId}/category?category=...&reason=...`.
  - Bulk classification: `PATCH /api/v1/imports/records/category`.
- **Cash Flow Summary**: Visual bar and distribution breakdown charts based on `GET /api/v1/transactions/query` (Net Cash Flow, Total Credits, Total Debits, by Category, by Month).

---

## 🛠️ Technology Stack
- **React 18** (Modern functional components & hooks)
- **TypeScript** (Strict type definitions matching `openapi.yaml`)
- **Vite 6** (Fast build tool with vendor chunk splitting)
- **Tailwind CSS 3** (Custom responsive utility classes & emerald/slate theme)
- **Lucide Icons** (Clean, modern iconography)
- **SheetJS (xlsx)** (Client-side spreadsheet parsing and preview)
- **Axios** (Configured client with interceptors for `Authorization: Bearer <token>` and `X-User-Id`)

---

## 🏃 Getting Started

```bash
# Start development server
npm run dev
```
The application will start on `http://localhost:3000` (or `5173`), directly sending all backend API calls to `http://localhost:8080/api/v1`.

### Build Verification
```bash
npm run build
```
Generates an optimized bundle in `dist/`.
