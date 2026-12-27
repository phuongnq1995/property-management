package com.property.transaction.dto;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/**
 * A proposed batch of bank transactions that all likely belong to the
 * same category, awaiting user confirmation.
 */
@Data
public class CategoryConfirmationBatchResponse {

    private Long id;
    private Long detectionJobId;
    private Long importBatchId;
    private String proposedCategory;
    private double confidence;
    private int recordCount;
    private String status;
    private String sampleDescription;
    private LocalDateTime createdAt;
    private LocalDateTime resolvedAt;
    private String resolvedBy;
    private List<BankTransactionRecordDto> transactions;
}
