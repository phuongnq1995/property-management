package com.property.transaction.controller;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.CategoryConfirmationBatchResponse;
import com.property.transaction.dto.CategoryDetectionJobResponse;
import com.property.transaction.dto.PendingConfirmationBatchesResponse;
import com.property.transaction.service.CategoryDetectionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Category detection: start a background detection run after an import, poll
 * its progress, inspect transactions/confirmation batches, and pick or confirm
 * which transactions belong to a category.
 */
@RestController
@RequestMapping("/api/v1/detection")
@RequiredArgsConstructor
public class DetectionController {

    private final CategoryDetectionService detectionService;

    /**
     * Start async category detection for an import batch.
     * Returns the job id immediately; detection runs in the background.
     * Safe to call again if a job is already queued or running for the same batch.
     */
    @PostMapping("/{importBatchId}/run")
    public ResponseEntity<Long> runDetection(
            @PathVariable Long importBatchId,
            @RequestHeader(value = "X-User-Id", required = false) Long userId) {

        Long jobId = detectionService.startDetection(importBatchId);
        return ResponseEntity.accepted().body(jobId);
    }

    /** Latest detection job for a batch (204 No Content until one has been started). */
    @GetMapping("/{importBatchId}/job")
    public ResponseEntity<CategoryDetectionJobResponse> latestJob(@PathVariable Long importBatchId) {
        CategoryDetectionJobResponse job = detectionService.latestJob(importBatchId);
        return job == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(job);
    }

    /**
     * Confirmation batches the detection produced that are still waiting on the
     * user: each is a group of transactions proposed to belong to one category.
     */
    @GetMapping("/{importBatchId}/batches")
    public ResponseEntity<PendingConfirmationBatchesResponse> pendingBatches(
            @PathVariable Long importBatchId) {

        return ResponseEntity.ok(detectionService.listPendingBatches(importBatchId));
    }

    /** Get a specific confirmation batch along with its member transactions. */
    @GetMapping("/batches/{batchId}")
    public ResponseEntity<CategoryConfirmationBatchResponse> getBatch(@PathVariable Long batchId) {
        return ResponseEntity.ok(detectionService.getBatch(batchId));
    }

    /**
     * List transactions in an import batch with their detection status, optionally
     * filtered by status (e.g. NEEDS_CONFIRMATION, PENDING_CONFIRMATION, TENTATIVE,
     * AUTO, CONFIRMED, UNMATCHED).
     */
    @GetMapping("/{importBatchId}/transactions")
    public ResponseEntity<List<BankTransactionRecordDto>> listTransactions(
            @PathVariable Long importBatchId,
            @RequestParam(required = false) String status) {

        return ResponseEntity.ok(detectionService.listTransactions(importBatchId, status));
    }

    /**
     * Pick one or more transactions that belong to a category.
     * Assigns the category, logs the selection, and teaches the auto-categorizer
     * so future imports match this user pre-selection automatically.
     */
    @PatchMapping("/transactions/category")
    public ResponseEntity<CategoryDetectionService.AssignCategoryResponse> pickTransactionsForCategory(
            @Valid @RequestBody PickTransactionsRequest body,
            @RequestHeader(value = "X-User-Id", required = false) Long userId) {

        String changedBy = userId != null ? userId.toString() : "system";
        return ResponseEntity.ok(
                detectionService.pickTransactionsForCategory(
                        body.category(), body.transactionIds(), changedBy));
    }

    /** Confirm a proposed batch: apply its category to all or selected records in it. */
    @PatchMapping("/batches/{batchId}/confirm")
    public ResponseEntity<CategoryDetectionService.ConfirmBatchResponse> confirmBatch(
            @PathVariable Long batchId,
            @RequestHeader(value = "X-User-Id", required = false) Long userId,
            @RequestBody(required = false) ConfirmBatchRequest body) {

        String changedBy = userId != null ? userId.toString() : "system";
        String category = body != null ? body.category() : null;
        List<Long> recordIds = body != null ? body.recordIds() : null;

        return ResponseEntity.ok(detectionService.confirmBatch(batchId, category, recordIds, changedBy));
    }

    /** Reject a proposed batch: leave its records uncategorized, close the batch. */
    @PatchMapping("/batches/{batchId}/reject")
    public ResponseEntity<Void> rejectBatch(
            @PathVariable Long batchId,
            @RequestHeader(value = "X-User-Id", required = false) Long userId) {

        String changedBy = userId != null ? userId.toString() : "system";
        detectionService.rejectBatch(batchId, changedBy);
        return ResponseEntity.noContent().build();
    }

    /**
     * Body for confirming a batch. `category` overrides the proposed one and
     * `recordIds` optionally narrows to apply to a subset of the batch.
     */
    public record ConfirmBatchRequest(String category, List<Long> recordIds) {
    }

    /**
     * Body for picking transactions that belong to a category.
     * Accepts either `transactionIds` or `recordIds`.
     */
    public record PickTransactionsRequest(
            @NotBlank String category,
            @NotEmpty @JsonAlias("recordIds") List<Long> transactionIds
    ) {
    }
}
