package com.property.transaction.controller;

import com.property.transaction.dto.TransactionFilterRequest;
import com.property.transaction.dto.TransactionSummaryResponse;
import com.property.transaction.service.TransactionQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * Query endpoint: filter bank transaction records by category, date range,
 * amount direction, keyword, currency, etc., and get summary totals.
 */
@RestController
@RequestMapping("/api/v1/transactions/query")
@RequiredArgsConstructor
public class TransactionQueryController {

    private final TransactionQueryService queryService;

    /**
     * Query bank transaction records with filters and get summary totals.
     *
     * Example:
     *   GET /api/v1/transactions/query?category=Mortgage Payment&startDate=2026-01-01&endDate=2026-12-31&amountDirection=DEBIT&page=0&size=50
     */
    @GetMapping
    public ResponseEntity<TransactionSummaryResponse> query(TransactionFilterRequest filter) {
        TransactionSummaryResponse response = queryService.query(filter);
        return ResponseEntity.ok(response);
    }

    /**
     * Get total summary only (no records), useful for dashboards.
     */
    @GetMapping("/summary")
    public ResponseEntity<TransactionSummaryResponse> summary(TransactionFilterRequest filter) {
        TransactionSummaryResponse response = queryService.query(filter);
        // Strip the records list for a lighter payload
        response.setRecords(null);
        return ResponseEntity.ok(response);
    }
}