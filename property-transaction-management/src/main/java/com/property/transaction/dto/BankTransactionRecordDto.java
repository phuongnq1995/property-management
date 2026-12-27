package com.property.transaction.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * A single bank transaction record parsed from the imported Excel file.
 * Each record is auto-tagged with a category on import; the user can later
 * review and re-assign a different category.
 */
@Data
public class BankTransactionRecordDto {

    private Long id;

    private Long importBatchId;

    /** Transaction date as it appears on the bank statement. */
    private LocalDate transactionDate;

    /** Value date / posting date (optional, some banks only have one date). */
    private LocalDate valueDate;

    /** Description / memo line from the bank. */
    private String description;

    /** Reference / transaction id from the bank. */
    private String reference;

    /** Amount: positive = credit (money in), negative = debit (money out). */
    private BigDecimal amount;

    /** Currency code, e.g. USD. */
    private String currency;

    /** Running balance after this transaction, if the bank provides it. */
    private BigDecimal runningBalance;

    /**
     * Category assigned to this record. Auto-tagged on import (by rules or ML),
     * and can be updated by the user after review.
     */
    private String category;

    /** True when the category was assigned by the user, false when auto-assigned. */
    private boolean manualCategory;

    /** True when the category was assigned by the auto-categorizer. */
    private boolean autoTagged;

    /** The rule (if any) that produced the auto-category. */
    private String matchedRule;

    /** Confidence score of the auto-categorization (0-1), null when not auto-tagged. */
    private Double confidence;

    /** Async detection status: PENDING, AUTO, TENTATIVE, NEEDS_CONFIRMATION, PENDING_CONFIRMATION, CONFIRMED, REJECTED, UNMATCHED. */
    private String detectionStatus;

    /** Confidence score from the detection job (0-1). */
    private Double detectionConfidence;

    /** Timestamp when the user confirmed or manually assigned the category. */
    private LocalDateTime confirmedAt;

    /** Free-form notes added by the user during review. */
    private String notes;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
