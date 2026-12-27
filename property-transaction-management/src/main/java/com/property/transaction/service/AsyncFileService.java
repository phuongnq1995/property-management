package com.property.transaction.service;

import com.property.transaction.domain.ImportBatch;
import com.property.transaction.domain.JobRun;
import com.property.transaction.repository.ImportBatchRepository;
import com.property.transaction.repository.JobRunRepository;
<<<<<<< Updated upstream
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
=======
import jakarta.persistence.EntityManager;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
>>>>>>> Stashed changes

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Async file processing for bank statement imports.
 *
 * processJob is @Async("fileProcessingExecutor") and delegates the actual .xlsx parsing
 * to BankImportService.importStagedFile (Apache POI) instead of reading the binary file
 * as text CSV — the previous BufferedReader approach corrupted .xlsx files and caused
 * async job failures after the 202 Accepted response.
 *
 * Deletes the staged file in a finally block via Files.deleteIfExists.
 * Expects ImportBatch and JobRun to already exist.
 */
@Service
public class AsyncFileService {

    private static final Logger log = LoggerFactory.getLogger(AsyncFileService.class);

    private final JobRunRepository jobRunRepository;
    private final ImportBatchRepository importBatchRepository;
    private final BankImportService bankImportService;

    public AsyncFileService(JobRunRepository jobRunRepository,
                            ImportBatchRepository importBatchRepository,
                            BankImportService bankImportService) {
        this.jobRunRepository = jobRunRepository;
        this.importBatchRepository = importBatchRepository;
        this.bankImportService = bankImportService;
    }

    /**
     * Process a staged import file asynchronously.
     *
     * @param jobId            the JobRun id
     * @param stagedFilePath   path to the staged file on disk (.xlsx)
     * @param importBatchId    the ImportBatch id
     */
    @Async("fileProcessingExecutor")
    public void processJob(UUID jobId, String stagedFilePath, Long importBatchId) {
        JobRun jobRun = jobRunRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("JobRun not found: " + jobId));

        ImportBatch importBatch = importBatchRepository.findById(importBatchId)
                .orElseThrow(() -> new IllegalArgumentException("ImportBatch not found: " + importBatchId));

        jobRun.setStatus(JobRun.Status.PROCESSING);
        jobRun.setStartedAt(Instant.now());
        jobRunRepository.save(jobRun);

        File file = new File(stagedFilePath);
        try {
            int processedRows = bankImportService.importStagedFile(file, importBatch);

            completeJob(jobRun, importBatch, JobRun.Status.COMPLETED, processedRows);
        } catch (Exception e) {
            log.error("Error processing job {}: {}", jobId, e.getMessage(), e);
            failedJob(jobRun, importBatch, e.getMessage());
            throw new RuntimeException(e);
        } finally {
            // Delete the staged file regardless of outcome
            try {
                Files.deleteIfExists(Paths.get(stagedFilePath));
            } catch (IOException e) {
                log.warn("Could not delete staged file {}: {}", stagedFilePath, e.getMessage());
            }
        }
    }

<<<<<<< Updated upstream
=======
    private java.time.LocalDate parseDate(String dateStr) {
        // Expected format: DD/MM/YYYY (VND statements often use this format)
        try {
            String[] dmY = dateStr.split("/");
            if (dmY.length == 3) {
                return java.time.LocalDate.of(Integer.parseInt(dmY[2]), Integer.parseInt(dmY[1]), Integer.parseInt(dmY[0]));
            }
        } catch (Exception e) {
            log.warn("Could not parse date '{}', using today", dateStr);
        }
        return java.time.LocalDate.now();
    }

    private void flushBatch(List<BankTransaction> batch, AtomicLong processedRows) {
        transactionTemplate.execute((status) -> {
            bankTransactionRepository.saveAll(batch);
            bankTransactionRepository.flush();
            entityManager.clear();
            long currentCount = processedRows.addAndGet(batch.size());
            log.debug("Flushed batch of {} records (running total: {})", batch.size(), currentCount);
            return null;
        });
    }

>>>>>>> Stashed changes
    private void completeJob(JobRun jobRun, ImportBatch importBatch, JobRun.Status status, long processedRows) {
        jobRun.setStatus(status);
        jobRun.setCompletedAt(Instant.now());
        jobRun.setProcessedRows(processedRows);
        jobRunRepository.save(jobRun);

        importBatch.setTotalRecords((int) processedRows);
        importBatch.setStatus("COMPLETED");
        importBatch.setUpdatedAt(java.time.LocalDateTime.now());
        importBatchRepository.save(importBatch);
    }

    private void failedJob(JobRun jobRun, ImportBatch importBatch, String errorMessage) {
        jobRun.setStatus(JobRun.Status.FAILED);
        jobRun.setErrorMessage(errorMessage);
        jobRun.setCompletedAt(Instant.now());
        jobRunRepository.save(jobRun);

        importBatch.setStatus("FAILED");
        importBatch.setUpdatedAt(java.time.LocalDateTime.now());
        importBatchRepository.save(importBatch);
    }
}
