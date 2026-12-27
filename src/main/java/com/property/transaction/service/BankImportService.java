package com.property.transaction.service;

import com.property.transaction.domain.BankTransaction;
import com.property.transaction.domain.ImportBatch;
import com.property.transaction.dto.BankTransactionImportRequest;
import com.property.transaction.dto.ImportBatchResponse;
import com.property.transaction.repository.BankTransactionRepository;
import com.property.transaction.repository.ImportBatchRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

/**
 * Reads a Vietnamese bank-exported Excel statement (Techcombank style),
 * parses each row into a BankTransaction, auto-tags the category via
 * CategoryRuleService, and persists the batch.
 *
 * File layout (verified against SaoKeTK_28082026_26102026.xlsx):
 * - Rows 1..N-1 : header block (bank name, account, date range, currency)
 * - Row H       : column headers:
 *     col 2  Ngày giao dịch / Transaction Date   (DD/MM/YYYY string)
 *     col 7  Đối tác / Remitter
 *     col 12 NH Đối tác / Remitter Bank
 *     col 18 Diễn giải / Details
 *     col 22 Số bút toán / Transaction No
 *     col 32 Nợ TKTT / Debit    (money out, comma thousand separators)
 *     col 38 Có TKTT / Credit   (money in)
 *     col 43 Số dư / Balance    (running balance)
 * - Row H+1    : opening balance (text in col 2, no date) → skipped
 * - Rows H+2.. : transactions, interleaved with blank rows
 *
 * All amounts are plain numbers with "," thousand separators (no decimals).
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class BankImportService {

    private final ImportBatchRepository importBatchRepository;
    private final BankTransactionRepository bankTransactionRepository;
    private final CategoryRuleService categoryRuleService;
    private final CategoryDetectionService detectionService;

    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    // 0-based column indices of the Techcombank statement table
    private static final int COL_DATE = 1;      // B
    private static final int COL_REMITTER = 6;  // G
    private static final int COL_BANK = 11;     // L
    private static final int COL_DETAILS = 17;  // R
    private static final int COL_TXN_NO = 21;   // V
    private static final int COL_DEBIT = 31;    // AF
    private static final int COL_CREDIT = 37;   // AL
    private static final int COL_BALANCE = 42;  // AQ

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

        try (var workbook = new XSSFWorkbook(file.getInputStream())) {
            Sheet sheet = workbook.getSheetAt(0);

            int headerRowIdx = findTransactionHeaderRow(sheet);
            if (headerRowIdx < 0) {
                throw new RuntimeException(
                        "Could not locate the transaction table header row (expected 'Transaction Date' in column B)");
            }

            final int BATCH_SIZE = 500;
            List<BankTransaction> records = new ArrayList<>();
            int totalRecords = 0;

            for (int r = headerRowIdx + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (row == null) continue;

                BankTransaction tx = parseRow(row, batch);
                if (tx == null) continue;   // blank row, opening balance, or malformed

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
                totalRecords++;

                // Save in batches to reduce memory pressure for large files
                if (records.size() >= BATCH_SIZE) {
                    bankTransactionRepository.saveAll(records);
                    records.clear();
                }
            }

            // Save any remaining records
            if (!records.isEmpty()) {
                bankTransactionRepository.saveAll(records);
                records.clear();
            }

            batch.setTotalRecords(totalRecords);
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

        // Kick off async category detection only AFTER this import transaction
        // commits, so the worker always sees the persisted batch + records.
        final Long batchId = batch.getId();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(
                    new TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            triggerDetection(batchId);
                        }
                    });
        } else {
            triggerDetection(batchId);
        }

        return toResponse(batch);
    }

    /** Fire-and-forget detection kickoff; never fails the import. */
    private void triggerDetection(Long batchId) {
        try {
            detectionService.startDetection(batchId);
        } catch (Exception e) {
            log.warn("Async detection kickoff failed (non-fatal) for batch {}: {}", batchId, e.getMessage());
        }
    }

    /**
     * Find the 0-based row index whose column B contains "Transaction Date"
     * (or the Vietnamese equivalent). Scans the first 40 rows.
     */
    private int findTransactionHeaderRow(Sheet sheet) {
        for (int r = 0; r < Math.min(40, sheet.getLastRowNum() + 1); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String v = textOf(row.getCell(COL_DATE));
            if (v == null) continue;
            String upper = v.toUpperCase();
            if (upper.contains("TRANSACTION DATE") || upper.contains("NGÀY GIAO DỊCH")) {
                return r;
            }
        }
        return -1;
    }

    /**
     * Parse one data row. Returns null for blank rows, the opening-balance
     * row (text in the date column), and malformed rows.
     */
    private BankTransaction parseRow(Row row, ImportBatch batch) {
        try {
            // Date — must parse, else not a transaction row
            LocalDate txDate = toLocalDate(row.getCell(COL_DATE));
            if (txDate == null) return null;

            // Description: prefer Details column; fall back to Remitter
            String details = textOf(row.getCell(COL_DETAILS));
            String remitter = textOf(row.getCell(COL_REMITTER));
            String description = (details != null && !details.isBlank())
                    ? details
                    : (remitter != null ? remitter : "");
            if (description.isBlank()) return null;

            // Debit / Credit
            BigDecimal debit = toBigDecimalVN(row.getCell(COL_DEBIT));
            BigDecimal credit = toBigDecimalVN(row.getCell(COL_CREDIT));
            if (debit == null && credit == null) return null;

            BigDecimal amount = BigDecimal.ZERO;
            if (debit != null) amount = amount.subtract(debit);   // money out → negative
            if (credit != null) amount = amount.add(credit);       // money in  → positive

            BankTransaction tx = new BankTransaction();
            tx.setImportBatch(batch);
            tx.setTransactionDate(txDate);
            tx.setDescription(description);
            tx.setReference(textOf(row.getCell(COL_TXN_NO)));
            tx.setAmount(amount);
            tx.setCurrency("VND");
            tx.setRunningBalance(toBigDecimalVN(row.getCell(COL_BALANCE)));
            return tx;
        } catch (Exception e) {
            log.warn("Skipping malformed row {}: {}", row.getRowNum(), e.getMessage());
            return null;
        }
    }

    /** Cell → trimmed string, or null. Numeric cells are stringified too. */
    private String textOf(Cell cell) {
        if (cell == null) return null;
        if (cell.getCellType() == CellType.STRING) {
            String s = cell.getStringCellValue().trim();
            return s.isEmpty() ? null : s;
        }
        if (cell.getCellType() == CellType.NUMERIC) {
            return String.valueOf(cell.getNumericCellValue());
        }
        return null;
    }

    /**
     * Parse a cell holding a Vietnamese-formatted number.
     * Accepts "1.234.567" (dots as thousand separators) and "1,234" /
     * "1,234.56" (commas as thousand separators). Returns null if empty/unparseable.
     */
    private BigDecimal toBigDecimalVN(Cell cell) {
        if (cell == null) return null;
        if (cell.getCellType() == CellType.NUMERIC) {
            return BigDecimal.valueOf(cell.getNumericCellValue());
        }
        if (cell.getCellType() != CellType.STRING) {
            return null;
        }
        String raw = cell.getStringCellValue().trim();
        if (raw.isEmpty()) return null;

        String cleaned = raw.replaceAll("[\\s\\u2009]", "");
        boolean hasCommaDecimal = cleaned.contains(",") && cleaned.contains(".")
                && cleaned.indexOf(',') > cleaned.lastIndexOf('.');
        if (hasCommaDecimal) {
            // "1.234,56" → dots are thousand separators, comma is decimal
            cleaned = cleaned.replace(".", "").replace(",", ".");
        } else {
            // "1.234.567" or "1,234,567" → all separators are thousands
            cleaned = cleaned.replace(".", "").replace(",", "");
        }
        try {
            return new BigDecimal(cleaned);
        } catch (NumberFormatException e) {
            log.warn("Could not parse amount '{}': {}", raw, e.getMessage());
            return null;
        }
    }

    /** Parse a date cell. Handles DD/MM/YYYY strings and Excel numeric dates. */
    private LocalDate toLocalDate(Cell cell) {
        if (cell == null) return null;
        if (cell.getCellType() == CellType.NUMERIC
                && DateUtil.isCellDateFormatted(cell)) {
            return cell.getLocalDateTimeCellValue().toLocalDate();
        }
        String s = textOf(cell);
        if (s == null) return null;
        try {
            return LocalDate.parse(s, VN_DATE);
        } catch (Exception ignored) {
            try {
                return LocalDate.parse(s);   // ISO yyyy-MM-dd fallback
            } catch (Exception ignored2) {
                return null;
            }
        }
    }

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