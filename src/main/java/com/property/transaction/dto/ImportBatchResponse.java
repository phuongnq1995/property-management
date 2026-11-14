package com.property.transaction.dto;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * Summary of one bank file import batch.
 */
@Data
public class ImportBatchResponse {

    private Long id;
    private String fileName;
    private String bankName;
    private LocalDateTime importedAt;
    private int totalRecords;
    private int autoTaggedRecords;
    private int manualTaggedRecords;
    private int uncategorizedRecords;
    private String status;          // e.g. COMPLETED, FAILED
    private String notes;
}