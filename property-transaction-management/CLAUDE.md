# Backend

Java, Spring Boot 4, Spring Data JPA/Hibernate, Spring Security (JWT), Flyway,
PostgreSQL (Supabase), Apache POI, Gradle. Check `build.gradle` for exact versions.

## Commands
- Run: `./gradlew bootRun`
- All tests: `./gradlew test`
- One class: `./gradlew test --tests '*SomeServiceTest'`
- Full build: `./gradlew build`

## Running locally
- Start with: `./gradlew bootRun --args='--spring.profiles.active=local'`
- Never start the app without the `local` profile.
- Before testing, check the startup log: the `local` profile is active and the
  database URL is the development server. If not, stop and tell me.
- Do not open or edit `config/application-local.yml`.

## Conventions
- Follow the existing package structure; look at a similar feature before adding one.
- Controllers stay thin: validation and mapping only. Business logic and `@Transactional` in services.
- Expose DTOs, never JPA entities. Validate request bodies with `@Valid`.
- Constructor injection only.
- Errors use the `ErrorResponse` shape: `status`, `message`, `timestamp`.
- Money is `BigDecimal` (never `double`/`float`); compare with `compareTo`.
- Dates are `LocalDate`; the API uses ISO `yyyy-MM-dd`.
- Watch for N+1 queries; paginate list endpoints.

## Spring Boot 4 pitfalls
- Jackson 3 is the default (`tools.jackson.*`); annotations stay in `com.fasterxml.jackson.annotation`.
- Use `@MockitoBean`, not the removed `@MockBean`.
- Spring Security 7: lambda DSL only.
- Auto-configuration is modular; a missing starter can silently disable a feature.

## Database and Flyway
- Schema changes go through a new migration. Never edit an applied one.
- The database is hosted: never run `flywayClean`, destructive SQL or tests against it.
- Supabase transaction pooler (port 6543) does not support prepared statements;
  check which connection mode the datasource and Flyway use before changing it.

## Bank import
Two formats, auto-detected from header keywords:
1. Standard: `Date, Value Date, Description, Reference, Amount, Currency, Balance`
2. Vietnamese bank layout, 1-indexed columns (POI is 0-indexed, so subtract 1):
   2 date (DD/MM/YYYY), 7 counterparty, 18 description,
   32 debit (store negative), 38 credit, 43 balance; currency VND

- Separators vary (`1.234.567` vs `1,234.56`): test both after any parser change.
- Parser changes need a test with an anonymized fixture file.

## Categorization
- Rules are ordered by priority; user-defined categories can be created and deleted.
- Manual corrections are audited and feed future auto-tagging. Keep both behaviors.
- Detection runs async after the import commits. Do not start it inside the import transaction.

## Done means
`./gradlew test` passes, and any API change is reflected in `openapi.yaml` and Postman.
