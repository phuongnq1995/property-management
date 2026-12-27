package com.property.transaction.service;

import com.property.transaction.domain.BankTransaction;
import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.TransactionFilterRequest;
import com.property.transaction.dto.TransactionSummaryResponse;
import com.property.transaction.repository.BankTransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Query service: filter bank transaction records by category, date range,
 * amount direction, keyword, currency, etc., and compute summary totals.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TransactionQueryService {

    private final BankTransactionRepository bankTransactionRepository;

    public TransactionSummaryResponse query(TransactionFilterRequest filter) {
        Specification<BankTransaction> spec = buildSpec(filter);

        Sort sort = Sort.by(Sort.Direction.fromString(filter.getSortDir()), filter.getSortBy());
        Pageable pageable = PageRequest.of(filter.getPage(), filter.getSize(), sort);

        Page<BankTransaction> page = bankTransactionRepository.findAll(spec, pageable);

        TransactionSummaryResponse response = new TransactionSummaryResponse();
        response.setRecords(page.getContent().stream().map(this::toDto).toList());
        response.setTotalCount(page.getTotalElements());
        response.setTotalPages(page.getTotalPages());
        response.setCurrentPage(filter.getPage());
        response.setStartDate(filter.getStartDate());
        response.setEndDate(filter.getEndDate());

        // Aggregations over the filtered set (not just the current page)
        List<BankTransaction> all = bankTransactionRepository.findAll(spec);
        response.setNetAmount(all.stream().map(BankTransaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add));
        response.setTotalCredit(all.stream()
                .filter(t -> t.getAmount().signum() > 0)
                .map(BankTransaction::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add));
        response.setTotalDebit(all.stream()
                .filter(t -> t.getAmount().signum() < 0)
                .map(t -> t.getAmount().negate())
                .reduce(BigDecimal.ZERO, BigDecimal::add));

        response.setByCategory(computeByCategory(all));
        response.setByMonth(computeByMonth(all));

        return response;
    }

    private Specification<BankTransaction> buildSpec(TransactionFilterRequest f) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (f.getCategory() != null && !f.getCategory().isBlank()) {
                predicates.add(cb.equal(root.get("category"), f.getCategory()));
            }
            if (f.getStartDate() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("transactionDate"), f.getStartDate()));
            }
            if (f.getEndDate() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("transactionDate"), f.getEndDate()));
            }
            if (f.getKeyword() != null && !f.getKeyword().isBlank()) {
                predicates.add(cb.like(cb.lower(root.get("description")),
                        "%" + f.getKeyword().toLowerCase() + "%"));
            }
            if (f.getCurrency() != null && !f.getCurrency().isBlank()) {
                predicates.add(cb.equal(root.get("currency"), f.getCurrency()));
            }
            if (f.getImportBatchId() != null) {
                predicates.add(cb.equal(root.get("importBatch").get("id"), f.getImportBatchId()));
            }
            if (f.getMinAmount() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("amount"), f.getMinAmount()));
            }
            if (f.getMaxAmount() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("amount"), f.getMaxAmount()));
            }
            if (f.getAmountDirection() != null) {
                switch (f.getAmountDirection().toUpperCase()) {
                    case "CREDIT" -> predicates.add(cb.greaterThan(root.get("amount"), BigDecimal.ZERO));
                    case "DEBIT"  -> predicates.add(cb.lessThan(root.get("amount"), BigDecimal.ZERO));
                    case "ALL" -> { /* no filter */ }
                    default -> { /* no filter */ }
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private List<TransactionSummaryResponse.CategoryBreakdown> computeByCategory(List<BankTransaction> txs) {
        Map<String, TransactionSummaryResponse.CategoryBreakdown> map = new LinkedHashMap<>();
        for (BankTransaction tx : txs) {
            String cat = tx.getCategory() != null ? tx.getCategory() : "UNCATEGORIZED";
            TransactionSummaryResponse.CategoryBreakdown b =
                    map.computeIfAbsent(cat, k -> {
                        TransactionSummaryResponse.CategoryBreakdown x = new TransactionSummaryResponse.CategoryBreakdown();
                        x.setCategory(k);
                        x.setCount(0);
                        x.setTotalAmount(BigDecimal.ZERO);
                        x.setTotalCredit(BigDecimal.ZERO);
                        x.setTotalDebit(BigDecimal.ZERO);
                        return x;
                    });
            b.setCount(b.getCount() + 1);
            b.setTotalAmount(b.getTotalAmount().add(tx.getAmount()));
            if (tx.getAmount().signum() > 0) {
                b.setTotalCredit(b.getTotalCredit().add(tx.getAmount()));
            } else {
                b.setTotalDebit(b.getTotalDebit().add(tx.getAmount().negate()));
            }
        }
        return new ArrayList<>(map.values());
    }

    private List<TransactionSummaryResponse.MonthlyBreakdown> computeByMonth(List<BankTransaction> txs) {
        Map<String, TransactionSummaryResponse.MonthlyBreakdown> map = new LinkedHashMap<>();
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("yyyy-MM");
        for (BankTransaction tx : txs) {
            LocalDate d = tx.getTransactionDate();
            String month = d != null ? d.format(fmt) : "UNKNOWN";
            TransactionSummaryResponse.MonthlyBreakdown b =
                    map.computeIfAbsent(month, k -> {
                        TransactionSummaryResponse.MonthlyBreakdown x = new TransactionSummaryResponse.MonthlyBreakdown();
                        x.setMonth(k);
                        x.setCount(0);
                        x.setNetAmount(BigDecimal.ZERO);
                        x.setTotalCredit(BigDecimal.ZERO);
                        x.setTotalDebit(BigDecimal.ZERO);
                        return x;
                    });
            b.setCount(b.getCount() + 1);
            b.setNetAmount(b.getNetAmount().add(tx.getAmount()));
            if (tx.getAmount().signum() > 0) {
                b.setTotalCredit(b.getTotalCredit().add(tx.getAmount()));
            } else {
                b.setTotalDebit(b.getTotalDebit().add(tx.getAmount().negate()));
            }
        }
        return new ArrayList<>(map.values());
    }

    private BankTransactionRecordDto toDto(BankTransaction tx) {
        BankTransactionRecordDto dto = new BankTransactionRecordDto();
        dto.setId(tx.getId());
        dto.setImportBatchId(tx.getImportBatch().getId());
        dto.setTransactionDate(tx.getTransactionDate());
        dto.setValueDate(tx.getValueDate());
        dto.setDescription(tx.getDescription());
        dto.setReference(tx.getReference());
        dto.setAmount(tx.getAmount());
        dto.setCurrency(tx.getCurrency());
        dto.setRunningBalance(tx.getRunningBalance());
        dto.setCategory(tx.getCategory());
        dto.setManualCategory(tx.isManualCategory());
        dto.setAutoTagged(tx.isAutoTagged());
        dto.setMatchedRule(tx.getMatchedRule());
        dto.setConfidence(tx.getConfidence());
        dto.setDetectionStatus(tx.getDetectionStatus());
        dto.setDetectionConfidence(tx.getDetectionConfidence());
        dto.setConfirmedAt(tx.getConfirmedAt());
        dto.setNotes(tx.getNotes());
        dto.setCreatedAt(tx.getCreatedAt());
        dto.setUpdatedAt(tx.getUpdatedAt());
        return dto;
    }
}