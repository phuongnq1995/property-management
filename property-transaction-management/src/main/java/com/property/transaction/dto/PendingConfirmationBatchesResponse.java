package com.property.transaction.dto;

import lombok.Data;

import java.util.List;

/**
 * Response wrapping the pending confirmation batches for a given import batch
 * (or all pending batches when batchId is null).
 */
@Data
public class PendingConfirmationBatchesResponse {

    private Long importBatchId;
    private List<CategoryConfirmationBatchResponse> pending;

    public static PendingConfirmationBatchesResponse of(Long importBatchId, List<CategoryConfirmationBatchResponse> pending) {
        PendingConfirmationBatchesResponse r = new PendingConfirmationBatchesResponse();
        r.setImportBatchId(importBatchId);
        r.setPending(pending);
        return r;
    }
}
