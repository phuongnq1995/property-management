package com.property.transaction.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Filter criteria for querying bank transaction records.
 * All fields are optional; only non-null fields are applied.
 */
@Data
public class TransactionFilterRequest {

    private String category;

    private LocalDate startDate;   // inclusive
    private LocalDate endDate;     // inclusive

    /** Filter by amount direction: CREDIT, DEBIT, or ALL. */
    private String amountDirection;

    private BigDecimal minAmount;
    private BigDecimal maxAmount;

    private String keyword;        // substring match on description

    private String currency;

    private Long importBatchId;

    /** Page & size for pagination. */
    private int page = 0;
    private int size = 50;

    /** Sort field and direction, e.g. "transactionDate,desc". */
    private String sortBy = "transactionDate";
    private String sortDir = "desc";
}