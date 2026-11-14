# Property Transaction Management

A backend service for managing property transactions, built with Java Spring Boot 4 and PostgreSQL (hosted on Supabase).

## Technology Stack

- **Backend**: Java Spring Boot 4.x
- **Database**: PostgreSQL (hosted on Supabase)
- **ORM**: Spring Data JPA / Hibernate
- **Security**: Spring Security with JWT authentication
- **Migration**: Flyway
- **Build Tool**: Gradle
- **Excel Parsing**: Apache POI

## Prerequisites

- Java 21 or higher
- Gradle 8.x
- PostgreSQL database (Supabase)
- Maven/Gradle installed

## Setup

1. **Clone the repository**

2. **Configure environment variables**

   Create a `.env` file or set the following environment variables:

   ```bash
   SUPABASE_PROJECT_REF=your_project_ref
   SUPABASE_DB_USER=postgres
   SUPABASE_DB_PASSWORD=your_db_password
   JWT_SECRET=your_base64_encoded_secret
   ```

3. **Update application.yml**

   The application uses `application.yml` for configuration. Update the `spring.datasource` section with your Supabase credentials.

4. **Run database migrations**

   Flyway will automatically run migrations on startup.

5. **Run the application**

   ```bash
   ./gradlew bootRun
   ```

## Features

### 1. Bank Excel Import

Import a bank-exported Excel file (weekly or monthly). The application reads all records, auto-tags each record with a category, and stores them in the database.

**Expected Excel columns (header row, case-insensitive):**
- `Date` - transaction date
- `Value Date` - posting date (optional)
- `Description` - memo/description
- `Reference` - transaction reference (optional)
- `Amount` - positive = credit, negative = debit
- `Currency` - currency code (optional, defaults to USD)
- `Balance` - running balance (optional)

**Endpoint:** `POST /api/v1/imports` (multipart/form-data)

### 2. Category Review & Re-categorization

After import, review all auto-tagged records. Override incorrect categories; the application learns from your corrections and creates new rules automatically.

**Endpoints:**
- `PATCH /api/v1/imports/records/{recordId}/category?category=...` - re-categorize a single record
- `PATCH /api/v1/imports/records/category` - bulk re-categorize (body: `{ "recordIds": [1,2,3], "category": "..." }`)

### 3. Auto-Categorization Rules

Manage the rules that drive auto-tagging. The system learns from manual corrections: when a rule is overridden too often, it is automatically disabled; new patterns from manual corrections are added as high-priority rules.

**Endpoints:**
- `GET /api/v1/categories/rules` - list all rules (ordered by priority)
- `POST /api/v1/categories/rules` - create a rule (body: `{ "pattern": "...", "regex": false, "caseInsensitive": true, "category": "...", "priority": 100, "enabled": true }`)
- `PUT /api/v1/categories/rules/{ruleId}` - update a rule
- `DELETE /api/v1/categories/rules/{ruleId}` - delete a rule
- `PATCH /api/v1/categories/rules/{ruleId}/toggle?enabled=...` - enable/disable a rule

### 4. Property Management

Input and manage all your current properties.

**Endpoints:**
- `POST /api/v1/properties` - create a property (header: `X-User-Id`)
- `GET /api/v1/properties/{id}` - get a property
- `PATCH /api/v1/properties/{id}` - update a property
- `DELETE /api/v1/properties/{id}` - delete a property

### 5. Query & Aggregation

Filter records by category, date range, amount direction, keyword, currency, etc., and get summary totals.

**Endpoints:**
- `GET /api/v1/transactions/query?category=...&startDate=...&endDate=...&amountDirection=DEBIT&keyword=...&currency=...&page=0&size=50&sortBy=transactionDate&sortDir=desc`
- `GET /api/v1/transactions/query/summary?...` - same filters, returns only totals (no record list)

**Response includes:**
- `records` - list of matching transactions
- `netAmount` - sum of all amounts (credits minus debits)
- `totalCredit` - sum of credits
- `totalDebit` - sum of debits (positive value)
- `byCategory` - breakdown by category (count, totalAmount, totalCredit, totalDebit)
- `byMonth` - breakdown by month (count, netAmount, totalCredit, totalDebit)

### 6. Users & Authentication

**Endpoints:**
- `POST /api/v1/users` - create a user
- `GET /api/v1/users/{id}` - get a user

## Project Structure

```
src/main/java/com/property/transaction/
├── config/          # Spring configuration
├── controller/      # REST controllers
├── domain/          # JPA entities
├── dto/             # Data Transfer Objects
├── exception/       # Exception handling
├── repository/      # Spring Data JPA repositories
├── security/        # JWT and Spring Security
└── service/         # Business logic
```

## License

MIT"# property-transaction-management" 
