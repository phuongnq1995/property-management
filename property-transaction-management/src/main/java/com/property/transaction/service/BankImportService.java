package com.property.transaction.service;

import com.property.transaction.domain.BankTransaction;
import com.property.transaction.domain.ImportBatch;
import com.property.transaction.dto.BankTransactionImportRequest;
import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.ImportBatchResponse;
import com.property.transaction.repository.BankTransactionRepository;
import com.property.transaction.repository.ImportBatchRepository;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.File;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.apache.poi.openxml4j.exceptions.InvalidFormatException;

/**
 * Reads a bank-exported Excel file, parses each row into a BankTransaction,
 * auto-tags the category via CategoryRuleService, persists the batch, and
 * kicks off async category detection once the import commits.
 *
 * Two formats are supported, auto-detected from the header row:
 * 1. Standard: Date(0), Value Date(1), Description(2), Reference(3), Amount(4), Currency(5), Balance(6)
 * 2. Vietnamese bank layout (1-indexed columns, POI is 0-indexed, so subtract 1):
 *    Date(1), Value Date(6), Description(17), Reference(31), Debit(31), Credit(37), Balance(42); currency VND
 */
@Service
public class BankImportService {

    private static final Logger log = LoggerFactory.getLogger(BankImportService.class);

    private final ImportBatchRepository importBatchRepository;
    private final BankTransactionRepository bankTransactionRepository;
    private final CategoryRuleService categoryRuleService;
    private final CategoryDetectionService detectionService;

    public BankImportService(ImportBatchRepository importBatchRepository,
                             BankTransactionRepository bankTransactionRepository,
                             CategoryRuleService categoryRuleService,
                             CategoryDetectionService detectionService) {
        this.importBatchRepository = importBatchRepository;
        this.bankTransactionRepository = bankTransactionRepository;
        this.categoryRuleService = categoryRuleService;
        this.detectionService = detectionService;
    }

    /**
     * Import a bank Excel file.
     *
     * Expected columns (header row, case-insensitive):
     *   Standard: Date, Value Date, Description, Reference, Amount, Currency, Balance
     *   Vietnamese: 2 date (DD/MM/YYYY), 7 counterparty, 18 description,
     *               32 debit (store negative), 38 credit, 43 balance; currency VND
     *
     * @param file    the uploaded .xlsx file
     * @param request metadata about the import
     * @return summary of the batch
     */
    @Transactional
    public ImportBatchResponse importExcel(MultipartFile file, BankTransactionImportRequest request) {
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

        try (var workbook = new XSSFWorkbook(file.getInputStream())) {
<<<<<<< Updated upstream
            processWorkbook(workbook, batch);

            batch.setUpdatedAt(LocalDateTime.now());
            importBatchRepository.save(batch);
            return toResponse(batch);
=======
            Sheet sheet = workbook.getSheetAt(0);

            // Detect format from header row (once, before parsing data rows)
            int descriptionCol = detectFormat(sheet.getRow(0));

            List<BankTransaction> records = new ArrayList<>();

            for (Row row : sheet) {
                if (row.getRowNum() == 0) continue; // skip header

                BankTransaction tx = parseRow(row, batch, descriptionCol);
                if (tx == null) continue;

                CategoryRuleService.MatchResult match = categoryRuleService.categorize(tx.getDescription());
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
            batch.setManualTaggedRecords(manualTagged);
            batch.setUncategorizedRecords(uncategorized);
            batch.setStatus("COMPLETED");
>>>>>>> Stashed changes
        } catch (IOException e) {
            batch.setStatus("FAILED");
            batch.setUpdatedAt(LocalDateTime.now());
            importBatchRepository.save(batch);
            throw new RuntimeException("Failed to parse Excel file: " + e.getMessage(), e);
        }
    }

    /**
     * Import a staged .xlsx file that was already written to disk (used by the async
     * import flow in {@link AsyncFileService}). The caller is responsible for creating
     * the ImportBatch and JobRun; this method parses the workbook, persists the records,
     * and updates the batch status to COMPLETED or FAILED.
     *
     * @param stagedFile the staged .xlsx file on disk
     * @param batch      the already-created ImportBatch (status will be updated)
     * @return number of records parsed and persisted
     */
    @Transactional
    public int importStagedFile(File stagedFile, ImportBatch batch) {
        batch.setStatus("PROCESSING");
        importBatchRepository.save(batch);

<<<<<<< Updated upstream
        try (var workbook = new XSSFWorkbook(stagedFile)) {
            return processWorkbook(workbook, batch);
        } catch (IOException | InvalidFormatException e) {
            batch.setStatus("FAILED");
            importBatchRepository.save(batch);
            throw new RuntimeException("Failed to parse staged Excel file: " + e.getMessage(), e);
        }
    }

    /**
     * Shared workbook processing: parse records (auto-detecting layout), save them,
     * and update batch counters/status. Called by both importExcel and importStagedFile.
     */
    private int processWorkbook(Workbook workbook, ImportBatch batch) {
        List<BankTransaction> records = parseWorkbook(workbook, batch);

        bankTransactionRepository.saveAll(records);

        batch.setTotalRecords(records.size());
        batch.setAutoTaggedRecords((int) records.stream().filter(BankTransaction::isAutoTagged).count());
        batch.setManualTaggedRecords(0);
        batch.setUncategorizedRecords((int) records.stream()
                .filter(t -> !t.isAutoTagged() && t.getCategory() == null).count());
        batch.setStatus("COMPLETED");
        return records.size();
=======
        // Detection runs async after the import commits.
        detectionService.startDetection(batch.getId());

        return toResponse(batch);
>>>>>>> Stashed changes
    }

    /** Detect import format from the header row. Returns the 0-indexed column of the Description field. */
    private int detectFormat(Row headerRow) {
        // Check if Description/Details is at column 17 (Vietnamese layout)
        Cell descCell = headerRow.getCell(17);
        if (descCell != null && !descCell.getStringCellValue().trim().isBlank()) {
            String headerValue = descCell.getStringCellValue().trim();
            if (headerValue.equalsIgnoreCase("Details") || headerValue.equalsIgnoreCase("Description")) {
                return 17; // Vietnamese layout detected
            }
        }

        // Check standard format: Description at column 2
        Cell descCell2 = headerRow.getCell(2);
        if (descCell2 != null && !descCell2.getStringCellValue().trim().isBlank()) {
            String headerValue = descCell2.getStringCellValue().trim();
            if (headerValue.equalsIgnoreCase("Description")) {
                return 2; // Standard layout detected
            }
        }

        // Default to standard format
        return 2;
    }

    /** Parse a data row using the detected format. */
    private BankTransaction parseRow(Row row, ImportBatch batch, int descriptionCol) {
        try {
            BankTransaction tx = new BankTransaction();
            tx.setImportBatch(batch);

            // Determine column mapping based on format
            boolean vietnamese = (descriptionCol == 17);

            int dateCol = vietnamese ? 1 : 0;
            int valueDateCol = vietnamese ? 6 : 1;
            int amountCol = vietnamese ? 31 : 4;
            int currencyCol = vietnamese ? 37 : 5;
            int balanceCol = vietnamese ? 42 : 6;
            int referenceCol = vietnamese ? 31 : 3;

            // Date
            Cell dateCell = row.getCell(dateCol);
            if (dateCell == null) return null;
            tx.setTransactionDate(toLocalDate(dateCell));

            // Value date (optional)
            Cell valueCell = row.getCell(valueDateCol);
            if (valueCell != null) {
                tx.setValueDate(toLocalDate(valueCell));
            }

            // Description
            Cell descCell = row.getCell(descriptionCol);
            if (descCell == null || descCell.getStringCellValue().isBlank()) return null;
            tx.setDescription(descCell.getStringCellValue().trim());

            // Reference (optional)
            Cell refCell = row.getCell(referenceCol);
            if (refCell != null) {
                tx.setReference(refCell.getStringCellValue().trim());
            }

            // Amount (Debit in Vietnamese format)
            Cell amtCell = row.getCell(amountCol);
            if (amtCell != null) {
                tx.setAmount(toBigDecimal(amtCell));
            } else {
                return null;
            }

            // Currency
            Cell curCell = row.getCell(currencyCol);
            if (curCell != null) {
                tx.setCurrency(curCell.getStringCellValue().trim());
            } else {
                // Default currency based on format
                tx.setCurrency(vietnamese ? "VND" : "USD");
            }

            // Running balance (optional)
            Cell balCell = row.getCell(balanceCol);
            if (balCell != null) {
                tx.setRunningBalance(toBigDecimal(balCell));
            }

            return tx;
        } catch (Exception e) {
            log.warn("Skipping malformed row {}: {}", row.getRowNum(), e.getMessage());
            return null;
        }
    }

    /**
     * Parse a workbook, auto-detecting the layout from the header row.
     * Supports two layouts (per backend CLAUDE.md "Bank import" section):
     *   - Standard: Date(col 0), Value Date(col 1), Description(col 2),
     *     Reference(col 3), Amount(col 4), Currency(col 5), Balance(col 6)
     *   - Vietnamese bank layout (1-indexed -> POI 0-indexed):
     *     Date(col 1, DD/MM/YYYY), Counterparty(col 7), Description(col 17),
     *     Debit(col 31, store negative), Credit(col 37), Balance(col 42), currency VND
     * Auto-detection: if any header cell equals "Details" (case-insensitive) or contains
     * "Debit"/"Credit", treat as Vietnamese layout.
     */
    private List<BankTransaction> parseWorkbook(Workbook workbook, ImportBatch batch) {
        Sheet sheet = workbook.getSheetAt(0);
        List<BankTransaction> records = new ArrayList<>();

        Iterator<Row> rowIter = sheet.rowIterator();
        boolean vietnameseLayout = false;
        if (rowIter.hasNext()) {
            Row header = rowIter.next();
            for (Cell cell : header) {
                String v = cellToString(cell);
                if ("Details".equalsIgnoreCase(v)
                        || v.contains("Debit") || v.contains("Credit")) {
                    vietnameseLayout = true;
                    break;
                }
            }
        }

        while (rowIter.hasNext()) {
            Row row = rowIter.next();
            if (row.getRowNum() == 0) continue; // skip header

            BankTransaction tx;
            if (vietnameseLayout) {
                tx = parseVietnameseRow(row, batch);
            } else {
                tx = parseRow(row, batch);
            }
            if (tx == null) continue;

            CategoryRuleService.MatchResult match = categoryRuleService.categorize(tx.getDescription());
            if (match != null) {
                tx.setCategory(match.category());
                tx.setAutoTagged(true);
                tx.setMatchedRule(match.matchedRule());
            }

            records.add(tx);
        }

        return records;
    }

    private BankTransaction parseVietnameseRow(Row row, ImportBatch batch) {
        try {
            BankTransaction tx = new BankTransaction();
            tx.setImportBatch(batch);

            // Date: col 1 (DD/MM/YYYY)
            Cell dateCell = row.getCell(1);
            if (dateCell == null) return null;
            tx.setTransactionDate(toLocalDate(dateCell));

            // Description: col 17
            Cell descCell = row.getCell(17);
            if (descCell == null || descCell.getStringCellValue().isBlank()) return null;
            tx.setDescription(descCell.getStringCellValue().trim());

            // Debit (col 31) and Credit (col 37); debit stored as negative
            Cell debitCell = row.getCell(31);
            Cell creditCell = row.getCell(37);
            BigDecimal amount;
            if (debitCell != null && !cellToString(debitCell).isBlank()) {
                amount = toBigDecimal(debitCell).negate();
            } else if (creditCell != null && !cellToString(creditCell).isBlank()) {
                amount = toBigDecimal(creditCell);
            } else {
                return null;
            }
            tx.setAmount(amount);

            tx.setCurrency("VND");

            // Balance (col 42, optional)
            Cell balCell = row.getCell(42);
            if (balCell != null) {
                tx.setRunningBalance(toBigDecimal(balCell));
            }

            return tx;
        } catch (Exception e) {
            log.warn("Skipping malformed row {}: {}", row.getRowNum(), e.getMessage());
            return null;
        }
    }

    private LocalDate toLocalDate(Cell cell) {
        if (cell.getCellType() == CellType.NUMERIC) {
            return cell.getLocalDateTimeCellValue().toLocalDate();
        }
<<<<<<< Updated upstream
        String s = cell.getStringCellValue().trim();
        try {
            return LocalDate.parse(s); // ISO yyyy-MM-dd
        } catch (Exception e) {
            // Fall back to DD/MM/YYYY (Vietnamese statements)
            String[] dmY = s.split("/");
            if (dmY.length == 3) {
                return LocalDate.of(Integer.parseInt(dmY[2]), Integer.parseInt(dmY[1]), Integer.parseInt(dmY[0]));
            }
            throw e;
=======
        String raw = cell.getStringCellValue().trim();
        // Vietnamese statements use DD/MM/YYYY; fall back to ISO yyyy-MM-dd
        try {
            return LocalDate.parse(raw, DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        } catch (Exception e) {
            return LocalDate.parse(raw);
>>>>>>> Stashed changes
        }
    }

    private BigDecimal toBigDecimal(Cell cell) {
        if (cell.getCellType() == CellType.NUMERIC) {
            return BigDecimal.valueOf(cell.getNumericCellValue());
        }
        return new BigDecimal(cell.getStringCellValue().trim().replaceAll("[^0-9.\\-]", ""));
    }

    private String cellToString(Cell cell) {
        if (cell == null) return "";
        return switch (cell.getCellType()) {
            case STRING -> cell.getStringCellValue();
            case NUMERIC -> String.valueOf(cell.getNumericCellValue());
            default -> "";
        };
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