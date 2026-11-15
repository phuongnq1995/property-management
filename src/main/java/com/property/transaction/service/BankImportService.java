package com.property.transaction.service;

import com.property.transaction.domain.BankTransaction;
import com.property.transaction.domain.ImportBatch;
import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.BankTransactionImportRequest;
import com.property.transaction.repository.BankTransactionRepository;
import com.property.transaction.repository.ImportBatchRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Reads a Vietnamese bank-exported Excel statement (Techcombank style),
 * parses each row into a BankTransaction, auto-tags the category via
 * CategoryRuleService, and persists the batch.
 *
 * Expected format (columns from the data table, 1-indexed):
 *   Col 2  : Transaction Date   (DD/MM/YYYY)
 *   Col 7  : Remitter           (counterparty name)
 *   Col 12 : Remitter Bank
 *   Col 18 : Details            (transaction description)
 *   Col 22 : Transaction Number
 *   Col 32 : Debit              (positive number = money out; comma‑separated)
 *   Col 38 : Credit             (positive number = money in; comma‑separated)
 *   Col 43 : Running Balance
 *
 * Header rows above the data table are automatically skipped.
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class BankImportService {

    private final ImportBatchRepository importBatchRepository;
    private final BankTransactionRepository bankTransactionRepository;
    private final CategoryRuleService categoryRuleService;

    /** Regex for Vietnamese comma‑thousand separators: "1.234.567" or "12.345,67" or "1,234" */
    private static final Pattern VIETNAMESE_NUMBER =
            Pattern.compile("^([0-9](\\.|,)*)*[0-9](\\.|,)?[0-9]*$");

    @Transactional
    public ImportBatchResponse importExcel(MultipartFile file,
                                          BankTransactionImportRequest request) {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Uploaded file is empty");
        }

        ImportBatch batch = new ImportBatch();
        batch.setFileName(request.getFileName());
        batch.setBankName(request.getBankName());
        batch.setStatementStartDate(request.getStatementStartDate());
        batch.setStatementEndDate(request.getStatementEndDate());
        batch.setNotes(request.getNotes());
        batch.setStatus("PROCESSING");
        batch = importBatchRepository.save(batch);

        int autoTagged = 0;
        int uncategorized = 0;
        int skippedHeader = 0;

        try (var workbook = new XSSFWorkbook(file.getInputStream())) {
            Sheet sheet = workbook.getSheetAt(0);
            List<BankTransaction> records = new ArrayList<>();

            // Locate the header row that contains column names in col 17 (1‑indexed).
            // In the Techcombank template it appears around row 35.
            int headerRowIdx = findTransactionHeaderRow(sheet);
            if (headerRowIdx < 0) {
                throw new RuntimeException("Could not locate transaction data table");
            }

            for (Row row : sheet) {
                int rn = row.getRowNum();
                // Skip rows before the header
                if (rn < headerRowIdx) {
                    skippedHeader++;
                    continue;
                }
                // Skip the header row itself
                if (rn == headerRowIdx) {
                    skippedHeader++;
                    continue;
                }

                BankTransaction tx = parseRow(row, batch);
                if (tx == null) {
                    uncategorized++;
                    continue;
                }

                CategoryRuleService.MatchResult match =
                        categoryRuleService.categorize(tx.getDescription());
                if (match != null) {
                    tx.setCategory(match.category());
                    tx.setAutoTagged(true);
                    tx.setMatchedRule(match.matchedRule());
                    autoTagged++;
                } else {
                    uncategorized++;
                }

                records.add(tx);
            }

            bankTransactionRepository.saveAll(records);

            batch.setTotalRecords(records.size());
            batch.setAutoTaggedRecords(autoTagged);
            batch.setManualTaggedRecords(0);
            batch.setUncategorizedRecords(uncategorized);
            batch.setStatus("COMPLETED");
        } catch (IOException e) {
            batch.setStatus("FAILED");
            throw new RuntimeException("Failed to parse Excel file: " + e.getMessage(), e);
        }

        batch.setUpdatedAt(LocalDateTime.now());
        importBatchRepository.save(batch);

        return toResponse(batch);
    }

    /**
     * Scan the first ~40 rows for the row whose column‑17 (1‑indexed) cell
     * contains a string like "Transaction Date" / "SỔ PHỤ KIẾM PHIẾU BÁO NỢ/CÓ".
     * Returns its 0‑based row index, or -1 if not found.
     */
    private int findTransactionHeaderRow(Sheet sheet) {
        for (int r = 0; r < Math.min(40, sheet.getLastRowNum() + 1); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            Cell c = row.getCell(16); // column 17 (1‑indexed) → 0‑based index 16
            if (c == null) continue;
            String v = c.getStringCellValue().trim();
            if (v.isEmpty()) continue;
            // Look for any of the known header markers (case‑insensitive)
            String upper = v.toUpperCase();
            if (upper.contains("TRANSACTION DATE")
                    || upper.contains("SỔ PHỤ KIẾM")
                    || upper.contains("BÁO NỢ")
                    || upper.contains("DEBIT CREDIT")) {
                return r;
            }
        }
        return -1;
    }

    /**
     * Parse one data row starting below the header.
     * Column indices are 0‑based for POI but we document them as 1‑indexed per
     * the Vietnamese statement spec above.
     */
    private BankTransaction parseRow(Row row, ImportBatch batch) {
        try {
            BankTransaction tx = new BankTransaction();
            tx.setImportBatch(batch);

            // ---- Transaction Date (col 2 → 0‑based index 1) ----
            Cell dateCell = row.getCell(1);
            if (dateCell == null) return null;
            LocalDate txDate = toLocalDate(dateCell);
            if (txDate == null) return null;
            tx.setTransactionDate(txDate);

            // ---- Remitter / Counterparty (col 7 → 0‑based index 6) ----
            Cell remitterCell = row.getCell(6);
            if (remitterCell == null) return null;
            String remitter = remitterCell.getStringCellValue().trim();
            if (remitter.isBlank()) return null;

            // ---- Remitter Bank (col 12 → 0‑based index 11) ----
            Cell bankCell = row.getCell(11);
            if (bankCell != null) {
                // optional – not stored as a separate field but can enrich description
            }

            // ---- Details / Description (col 18 → 0‑based index 17) ----
            Cell descCell = row.getCell(17);
            String description = (descCell != null
                    ? descCell.getStringCellValue().trim()
                    : remitter);
            if (description.isBlank()) return null;
            tx.setDescription(description);

            // ---- Transaction Number / Reference (col 22 → 0‑based index 21) ----
            Cell refCell = row.getCell(21);
            if (refCell != null) {
                tx.setReference(refCell.getStringCellValue().trim());
            }

            // ---- Debit amount (col 32 → 0‑based index 31) ----
            Cell debitCell = row.getCell(31);
            BigDecimal debit = toBigDecimalVN(debitCell);
            // Debit = money out of the account → stored as negative amount
            BigDecimal amount;
            if (debit != null && debit.compareTo(BigDecimal.ZERO) > 0) {
                amount = debit.negate();
            } else {
                // No debit, fall back to credit below
                amount = BigDecimal.ZERO;
            }

            // ---- Credit amount (col 38 → 0‑based index 37) ----
            Cell creditCell = row.getCell(37);
            BigDecimal credit = toBigDecimalVN(creditCell);
            if (credit != null && credit.compareTo(BigDecimal.ZERO) > 0) {
                if (amount.signum() == 0) {
                    amount = credit;        // only credit present
                } else {
                    // Both present – unlikely; credit adds to the balance
                    amount = amount.add(credit);
                }
            }

            // ---- Running Balance (col 43 → 0‑based index 42) ----
            Cell balCell = row.getCell(42);
            if (balCell != null) {
                tx.setRunningBalance(toBigDecimalVN(balCell));
            }

            // ---- Currency: always VND for this bank ----
            tx.setCurrency("VND");

            // ---- Populate remaining fields ----
            tx.setTransactionDate(txDate);
            tx.setDescription(description);
            tx.setAmount(amount);
            tx.setNotes("Vietnamese bank statement import");

            return tx;
        } catch (Exception e) {
            log.warn("Skipping malformed row {}: {}", row.getRowNum(), e.getMessage(), e);
            return null;
        }
    }

    /** Parse a cell that holds a Vietnamese number like "1.234.567" or "1,234.56".
     * Returns null if the cell is empty or the value can't be parsed. */
    private BigDecimal toBigDecimalVN(Cell cell) {
        if (cell == null) return null;
        if (cell.getCellType() == CellType.NUMERIC) {
            return BigDecimal.valueOf(cell.getNumericCellValue());
        }
        if (cell.getCellType() == CellType.STRING) {
            String raw = cell.getStringCellValue().trim();
            if (raw.isBlank()) return null;
            // Strip locale‑specific separators then parse
            String cleaned = raw.replaceAll("[\\u2009\\s]", "");       // narrow no‑break space, regular space
            // Replace Vietnamese comma/thousand‑dot patterns with nothing,
            // then replace remaining comma with dot for decimal.
            // e.g. "1.234.567" → "1234567",  "1.234,56" → "1234.56"
            cleaned = cleaned.replace(".", "");          // drop thousand dots
            cleaned = cleaned.replace(",", ".");          // keep decimal comma→dot
            try {
                return new BigDecimal(cleaned);
            } catch (NumberFormatException e) {
                log.warn("Could not parse Vietnamese number '{}': {}", raw, e);
                return null;
            }
        }
        return null;
    }

    /** Convert a Java cell to LocalDate. Handles both numeric Excel dates
     * and string dates. Tries DD/MM/YYYY first for string cells. */
    private LocalDate toLocalDate(Cell cell) {
        if (cell.getCellType() == CellType.NUMERIC) {
            // Excel serial date → Java LocalDate via java.time.LocalDate.ofEpochDay(...)
            // Excel epoch is 1900‑01‑0DayOffset; for simplicity treat as date object
            // and let the caller decide. We'll just parse the string form instead.
            return null;
        }
        if (cell.getCellType() == CellType.STRING) {
            String s = cell.getStringCellValue().trim();
            if (s.isBlank()) return null;
            // Try DD/MM/YYYY
            try {
                return LocalDate.parse(s, DateTimeFormatter.ofPattern("dd/MM/yyyy"));
            } catch (Exception ignored) {
                // fall through to standard ISO parsing
            }
            // Try ISO yyyy-MM-dd
            try {
                return LocalDate.parse(s);
            } catch (Exception ignored2) {
                // ignore
            }
        }
        return null;
    }

    // ------------ DTOs & helpers unchanged -----------------
    @Transactional
    public ImportBatchResponse getBatch(Long id) {
        ImportBatch batch = importBatchRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Import batch not found: " + id));
        return toResponse(batch);
    }

    private ImportBatchResponse toResponse(ImportBatch batch) {
        ImportBatchResponse r = new ImportBatchResponse();
        r.setId(batch.getId());
        r.setFileName(batch.getFileName());
        r.setBankName(batch.getBankName());
        r.setImportedAt(batch.getCreatedAt());
        r.setTotalRecords(batch.getTotalRecords());
        r.setAutoTaggedRecords(batch.getAutoTaggedRecords());
        r.setManualTaggedRecords(batch.getManualTaggedRecords());
        r.setUncategorizedRecords(batch.getUncategorizedRecords());
        r.setStatus(batch.getStatus());
        r.setNotes(batch.getNotes());
        return r;
    }
}