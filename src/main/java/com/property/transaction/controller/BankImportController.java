package com.property.transaction.controller;

import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.BankTransactionImportRequest;
import com.property.transaction.dto.ImportBatchResponse;
import com.property.transaction.service.BankImportService;
import com.property.transaction.service.BankTransactionReviewService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.util.List;

/**
 * Bank Excel import + category review endpoints.
 */
@RestController
@RequestMapping("/api/v1/imports")
@RequiredArgsConstructor
public class BankImportController {

    private final BankImportService bankImportService;
    private final BankTransactionReviewService reviewService;

    /**
     * Upload a bank-exported Excel file. The file is parsed, each record is
     * auto-tagged with a category, and the batch is stored in the database.
     */
    @PostMapping(consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ImportBatchResponse> importBankFile(
            @RequestPart("file") MultipartFile file,
            @RequestPart("request") BankTransactionImportRequest request) {

        ImportBatchResponse response = bankImportService.importExcel(file, request);
        return ResponseEntity.created(URI.create("/api/v1/imports/" + response.getId())).body(response);
    }

    /**
     * Get a specific import batch summary.
     */
    @GetMapping("/{batchId}")
    public ResponseEntity<ImportBatchResponse> getBatch(@PathVariable Long batchId) {
        return ResponseEntity.ok(bankImportService.getBatch(batchId));
    }

    /**
     * Get all records from a specific import batch.
     */
    @GetMapping("/{batchId}/records")
    public ResponseEntity<List<BankTransactionRecordDto>> getBatchRecords(@PathVariable Long batchId) {
        return ResponseEntity.ok(reviewService.getRecordsByBatch(batchId));
    }

    /**
     * Review: re-categorize a single record. The manual change is audited and
     * used to improve future auto-categorization.
     */
    @PatchMapping("/records/{recordId}/category")
    public ResponseEntity<BankTransactionRecordDto> recategorize(
            @PathVariable Long recordId,
            @RequestParam String category,
            @RequestHeader(value = "X-User-Id", required = false) Long userId,
            @RequestParam(required = false) String reason) {

        String changedBy = userId != null ? userId.toString() : "system";
        BankTransactionRecordDto updated = reviewService.recategorize(recordId, category, changedBy, reason);
        return ResponseEntity.ok(updated);
    }

    /**
     * Review: bulk re-categorize many records at once.
     */
    @PatchMapping("/records/category")
    public ResponseEntity<String> recategorizeBulk(
            @RequestBody BulkRecategorizeRequest request,
            @RequestHeader(value = "X-User-Id", required = false) Long userId) {

        String changedBy = userId != null ? userId.toString() : "system";
        int count = reviewService.recategorizeBulk(request.getRecordIds(), request.getCategory(), changedBy);
        return ResponseEntity.ok("Updated " + count + " records");
    }

    public record BulkRecategorizeRequest(List<Long> recordIds, String category) {
    }
}