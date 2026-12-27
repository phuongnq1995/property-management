package com.property.transaction.repository;

import com.property.transaction.domain.BankTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

@Repository
public interface BankTransactionRepository
        extends JpaRepository<BankTransaction, Long>, JpaSpecificationExecutor<BankTransaction> {

    List<BankTransaction> findByImportBatchId(Long importBatchId);

    List<BankTransaction> findByImportBatchIdAndDetectionStatus(Long importBatchId, String detectionStatus);

    List<BankTransaction> findByImportBatchIdAndDetectionStatusIn(
            Long importBatchId, Collection<String> detectionStatuses);

    long countByImportBatchId(Long importBatchId);

    /** Descriptions the user has already categorized by hand, with that category. */
    @Query("SELECT bt.description, bt.category, COUNT(bt) FROM BankTransaction bt " +
           "WHERE bt.manualCategory = true AND bt.category IS NOT NULL " +
           "GROUP BY bt.description, bt.category")
    List<Object[]> aggregateManualDecisions();

    @Query("SELECT bt FROM BankTransaction bt WHERE " +
           "(:category IS NULL OR bt.category = :category) AND " +
           "(:startDate IS NULL OR bt.transactionDate >= :startDate) AND " +
           "(:endDate IS NULL OR bt.transactionDate <= :endDate) AND " +
           "(:keyword IS NULL OR LOWER(bt.description) LIKE LOWER(CONCAT('%', :keyword, '%'))) AND " +
           "(:currency IS NULL OR bt.currency = :currency)")
    List<BankTransaction> findByFilters(
            @Param("category") String category,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("keyword") String keyword,
            @Param("currency") String currency);

    @Query("SELECT COALESCE(SUM(bt.amount), 0) FROM BankTransaction bt WHERE " +
           "(:category IS NULL OR bt.category = :category) AND " +
           "(:startDate IS NULL OR bt.transactionDate >= :startDate) AND " +
           "(:endDate IS NULL OR bt.transactionDate <= :endDate)")
    java.math.BigDecimal sumByFilters(
            @Param("category") String category,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Query("SELECT COALESCE(SUM(bt.amount), 0) FROM BankTransaction bt WHERE bt.amount > 0 AND " +
           "(:category IS NULL OR bt.category = :category) AND " +
           "(:startDate IS NULL OR bt.transactionDate >= :startDate) AND " +
           "(:endDate IS NULL OR bt.transactionDate <= :endDate)")
    java.math.BigDecimal sumCreditsByFilters(
            @Param("category") String category,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Query("SELECT COALESCE(SUM(-bt.amount), 0) FROM BankTransaction bt WHERE bt.amount < 0 AND " +
           "(:category IS NULL OR bt.category = :category) AND " +
           "(:startDate IS NULL OR bt.transactionDate >= :startDate) AND " +
           "(:endDate IS NULL OR bt.transactionDate <= :endDate)")
    java.math.BigDecimal sumDebitsByFilters(
            @Param("category") String category,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);
}