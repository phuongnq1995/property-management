package com.property.transaction.controller;

import com.property.transaction.dto.ImportBatchResponse;
import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.JobRunStatusResponse;
import com.property.transaction.domain.ImportBatch;
import com.property.transaction.domain.JobRun;
import com.property.transaction.repository.JobRunRepository;
import com.property.transaction.repository.ImportBatchRepository;
import jakarta.validation.Valid;
import com.property.transaction.service.BankImportService;
import com.property.transaction.service.BankTransactionReviewService;
import com.property.transaction.service.AsyncFileService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Bank Excel import + category review endpoints.
 * BankImportController.importBankFile is reworked to an async, job-based flow:
 * - stages MultipartFile to disk via Files.copy (never passes MultipartFile to @Async)
 * - creates ImportBatch + JobRun (PENDING)
 * - triggers @Async("fileProcessingExecutor") service with (jobId, stagedFilePath, importBatchId)
 * - returns 202 Accepted with JobRunStatusResponse and Location header
 * All original endpoints (getBatch, getBatchRecords, recategorize, recategorizeBulk) are preserved.
 */
@RestController
@RequestMapping("/api/v1/imports")
public class BankImportController {

    private static final Logger log = LoggerFactory.getLogger(BankImportController.class);

    private final BankImportService bankImportService;
    private final BankTransactionReviewService reviewService;
    private final AsyncFileService asyncFileService;
    private final JobRunRepository jobRunRepository;
    private final ImportBatchRepository importBatchRepository;

    public BankImportController(BankImportService bankImportService,
                                BankTransactionReviewService reviewService,
                                AsyncFileService asyncFileService,
                                JobRunRepository jobRunRepository,
                                ImportBatchRepository importBatchRepository) {
        this.bankImportService = bankImportService;
        this.reviewService = reviewService;
        this.asyncFileService = asyncFileService;
        this.jobRunRepository = jobRunRepository;
        this.importBatchRepository = importBatchRepository;
    }

    /**
     * Upload a bank-exported Excel file. Now uses async job-based processing:
     * the file is staged to disk and then processed asynchronously via a job.
     * Returns 202 Accepted with a job ID and Location header pointing to
     * /api/files/jobs/{jobId}.
     */
    @PostMapping(consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<JobRunStatusResponse> importBankFile(
            @RequestPart("file") MultipartFile file,
            @RequestPart("fileName") String fileName,
            @RequestPart("bankName") String bankName,
            @RequestPart("statementStartDate") String statementStartDateStr,
            @RequestPart("statementEndDate") String statementEndDateStr,
            @RequestPart(required = false) String notes) throws Exception {

        // Validate required metadata (mirrors BankTransactionImportRequest constraints)
        if (fileName == null || fileName.isBlank()) {
            throw new IllegalArgumentException("fileName is required");
        }
        if (bankName == null || bankName.isBlank()) {
            throw new IllegalArgumentException("bankName is required");
        }

        LocalDate statementStartDate;
        LocalDate statementEndDate;
        try {
            statementStartDate = LocalDate.parse(statementStartDateStr);
            statementEndDate = LocalDate.parse(statementEndDateStr);
        } catch (Exception e) {
            throw new IllegalArgumentException(
                    "statementStartDate and statementEndDate must be ISO dates (yyyy-MM-dd)");
        }

        // Generate a unique job ID
        UUID jobId = UUID.randomUUID();

        // Stage the file to disk in the request thread (never pass MultipartFile to @Async)
        // Include jobId in filename to avoid collisions
        String tempDir = System.getProperty("java.io.tmpdir");
        String stagedFilePath = tempDir + "/property-import-" + jobId + "-" + file.getOriginalFilename();
        Files.copy(file.getInputStream(), Paths.get(stagedFilePath), java.nio.file.StandardCopyOption.REPLACE_EXISTING);

        // Create ImportBatch first (status starts as PROCESSING)
        ImportBatch importBatch = new ImportBatch();
        importBatch.setFileName(fileName);
        importBatch.setBankName(bankName);
        importBatch.setStatementStartDate(statementStartDate);
        importBatch.setStatementEndDate(statementEndDate);
        importBatch.setNotes(notes);
        importBatch.setStatus("PROCESSING");
        importBatch = importBatchRepository.save(importBatch);

        // Create JobRun (PENDING)
        JobRun jobRun = new JobRun();
        jobRun.setFileName(file.getOriginalFilename());
        jobRun.setStatus(JobRun.Status.PENDING);
        jobRun = jobRunRepository.save(jobRun);

        // Trigger async processing via @Async("fileProcessingExecutor")
        asyncFileService.processJob(jobRun.getId(), stagedFilePath, importBatch.getId());

        // Return 202 Accepted with job status and Location header
        JobRunStatusResponse response = new JobRunStatusResponse();
        response.setJobId(jobRun.getId());
        response.setImportBatchId(importBatch.getId());
        response.setFileName(jobRun.getFileName());
        response.setStatus(jobRun.getStatus().name());
        response.setProcessedRows(0L);
        response.setStartedAt(null);
        response.setCompletedAt(null);
        response.setErrorMessage(null);

        URI location = URI.create("/api/files/jobs/" + jobRun.getId());
        return ResponseEntity.status(HttpStatus.ACCEPTED).location(location).body(response);
    }

    /**
     * Get an import batch summary by batch ID.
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
     * Review: re-categorize a single record.
     * ChangedBy is derived from X-User-Id header or defaults to "system".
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
        int count = reviewService.recategorizeBulk(request.recordIds(), request.category(), changedBy);
        return ResponseEntity.ok("Updated " + count + " records");
    }

    public record BulkRecategorizeRequest(List<Long> recordIds, String category) {
    }
}