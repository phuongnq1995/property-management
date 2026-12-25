package com.property.transaction.service;

import com.property.transaction.domain.BankTransaction;
import com.property.transaction.domain.ImportBatch;
import com.property.transaction.domain.JobRun;
import com.property.transaction.repository.BankTransactionRepository;
import com.property.transaction.repository.ImportBatchRepository;
import com.property.transaction.repository.JobRunRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallbackWithoutResult;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.*;
import java.math.BigDecimal;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Service
public class AsyncFileService {

    private static final Logger log = LoggerFactory.getLogger(AsyncFileService.class);
    private static final int BATCH_SIZE = 1000;

    private final JobRunRepository jobRunRepository;
    private final BankTransactionRepository bankTransactionRepository;
    private final ImportBatchRepository importBatchRepository;
    private final TransactionTemplate transactionTemplate;
    private final EntityManager entityManager;

    public AsyncFileService(JobRunRepository jobRunRepository,
                            BankTransactionRepository bankTransactionRepository,
                            ImportBatchRepository importBatchRepository,
                            TransactionTemplate transactionTemplate,
                            EntityManager entityManager) {
        this.jobRunRepository = jobRunRepository;
        this.bankTransactionRepository = bankTransactionRepository;
        this.importBatchRepository = importBatchRepository;
        this.transactionTemplate = transactionTemplate;
        this.entityManager = entityManager;
    }

    /**
     * @Async("fileProcessingExecutor") - NO @Transactional on this method.
     * Processes the staged file line-by-line via BufferedReader, persisting parsed
     * BankTransaction records in batches of 1000 via TransactionTemplate (saveAll+flush+clear).
     * Progress updates commit immediately; FAILED states never roll back because
     * each batch is an isolated transaction.
     * Deletes the staged file in a finally block via Files.deleteIfExists.
     * Expects ImportBatch to already exist and be linked to the JobRun.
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
        try (BufferedReader reader = new BufferedReader(new FileReader(file))) {
            String line;
            List<BankTransaction> batch = new ArrayList<>();
            AtomicLong processedRows = new AtomicLong(0);

            // Skip header line
            if ((line = reader.readLine()) == null) {
                // Empty file
                completeJob(jobRun, importBatch, JobRun.Status.COMPLETED, 0L);
                return;
            }

            while ((line = reader.readLine()) != null) {
                // Parse each line into a BankTransaction
                String[] parts = line.split(",", -1);
                if (parts.length >= 3) {
                    BankTransaction tx = new BankTransaction();
                    tx.setImportBatch(importBatch);
                    tx.setTransactionDate(parseDate(parts[0].trim()));
                    tx.setDescription(parts[1].trim());
                    tx.setAmount(new BigDecimal(parts[2].trim()));
                    tx.setCurrency("USD");
                    batch.add(tx);
                }

                // Flush batch when it reaches BATCH_SIZE
                if (batch.size() >= BATCH_SIZE) {
                    flushBatch(batch, processedRows);
                    batch.clear();
                }
            }

            // Save remaining records
            if (!batch.isEmpty()) {
                flushBatch(batch, processedRows);
            }

            completeJob(jobRun, importBatch, JobRun.Status.COMPLETED, processedRows.get());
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
        transactionTemplate.execute(new TransactionCallbackWithoutResult() {
            @Override
            protected void doInTransactionWithoutResult(TransactionStatus status) {
                bankTransactionRepository.saveAll(batch);
                bankTransactionRepository.flush();
                entityManager.clear();
                long currentCount = processedRows.addAndGet(batch.size());
                log.debug("Flushed batch of {} records (running total: {})", batch.size(), currentCount);
            }
        });
    }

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