package com.property.transaction.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Aggregated result of a filtered query.
 * Contains the list of matching records plus summary totals.
 */
@Data
public class TransactionSummaryResponse {

    private List<BankTransactionRecordDto> records;

    private long totalCount;
    private int totalPages;
    private int currentPage;

    /** Sum of all amounts (credits minus debits) in the filtered set. */
    private BigDecimal netAmount;

    /** Sum of credits (money in). */
    private BigDecimal totalCredit;

    /** Sum of debits (money out, stored as positive value). */
    private BigDecimal totalDebit;

    /** Count of records by category. */
    private List<CategoryBreakdown> byCategory;

    /** Count of records by month within the date range. */
    private List<MonthlyBreakdown> byMonth;

    private LocalDate startDate;
    private LocalDate endDate;

    @Data
    public static class CategoryBreakdown {
        private String category;
        private long count;
        private BigDecimal totalAmount;
        private BigDecimal totalCredit;
        private BigDecimal totalDebit;
    }

    @Data
    public static class MonthlyBreakdown {
        private String month;           // e.g. "2026-01"
        private long count;
        private BigDecimal netAmount;
        private BigDecimal totalCredit;
        private BigDecimal totalDebit;
    }
}