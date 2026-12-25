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

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Reads a bank-exported Excel file, parses each row into a BankTransaction,
 * auto-tags the category via CategoryRuleService, and persists the batch.
 */
@Service
public class BankImportService {

    private static final Logger log = LoggerFactory.getLogger(BankImportService.class);

    private final ImportBatchRepository importBatchRepository;
    private final BankTransactionRepository bankTransactionRepository;
    private final CategoryRuleService categoryRuleService;

    public BankImportService(ImportBatchRepository importBatchRepository,
                             BankTransactionRepository bankTransactionRepository,
                             CategoryRuleService categoryRuleService) {
        this.importBatchRepository = importBatchRepository;
        this.bankTransactionRepository = bankTransactionRepository;
        this.categoryRuleService = categoryRuleService;
    }

    /**
     * Import a bank Excel file.
     *
     * Expected columns (header row, case-insensitive):
     *   Date, Value Date, Description, Reference, Amount, Currency, Balance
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

        int autoTagged = 0;
        int manualTagged = 0;
        int uncategorized = 0;

        try (var workbook = new XSSFWorkbook(file.getInputStream())) {
            Sheet sheet = workbook.getSheetAt(0);
            List<BankTransaction> records = new ArrayList<>();

            for (Row row : sheet) {
                if (row.getRowNum() == 0) continue; // skip header

                BankTransaction tx = parseRow(row, batch);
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
        } catch (IOException e) {
            batch.setStatus("FAILED");
            throw new RuntimeException("Failed to parse Excel file: " + e.getMessage(), e);
        }

        batch.setUpdatedAt(LocalDateTime.now());
        importBatchRepository.save(batch);

        return toResponse(batch);
    }

    private BankTransaction parseRow(Row row, ImportBatch batch) {
        try {
            BankTransaction tx = new BankTransaction();
            tx.setImportBatch(batch);

            // Date
            Cell dateCell = row.getCell(0);
            if (dateCell == null) return null;
            tx.setTransactionDate(toLocalDate(dateCell));

            // Value date (optional)
            Cell valueCell = row.getCell(1);
            if (valueCell != null) {
                tx.setValueDate(toLocalDate(valueCell));
            }

            // Description
            Cell descCell = row.getCell(2);
            if (descCell == null || descCell.getStringCellValue().isBlank()) return null;
            tx.setDescription(descCell.getStringCellValue().trim());

            // Reference
            Cell refCell = row.getCell(3);
            if (refCell != null) {
                tx.setReference(refCell.getStringCellValue().trim());
            }

            // Amount
            Cell amtCell = row.getCell(4);
            if (amtCell == null) return null;
            tx.setAmount(toBigDecimal(amtCell));

            // Currency
            Cell curCell = row.getCell(5);
            if (curCell != null) {
                tx.setCurrency(curCell.getStringCellValue().trim());
            } else {
                tx.setCurrency("USD");
            }

            // Running balance (optional)
            Cell balCell = row.getCell(6);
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
        return LocalDate.parse(cell.getStringCellValue().trim());
    }

    private BigDecimal toBigDecimal(Cell cell) {
        if (cell.getCellType() == CellType.NUMERIC) {
            return BigDecimal.valueOf(cell.getNumericCellValue());
        }
        return new BigDecimal(cell.getStringCellValue().trim().replaceAll("[^0-9.\\-]", ""));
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