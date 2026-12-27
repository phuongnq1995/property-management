package com.property.transaction.repository;

import com.property.transaction.domain.CategoryAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryAuditLogRepository extends JpaRepository<CategoryAuditLog, Long> {

    List<CategoryAuditLog> findByBankTransactionId(Long bankTransactionId);

    /**
     * Every user decision ever recorded, as (description, chosen category, count).
     * Used by category detection to mirror the user's past choices.
     */
    @Query("SELECT a.bankTransaction.description, a.newCategory, COUNT(a) " +
           "FROM CategoryAuditLog a " +
           "GROUP BY a.bankTransaction.description, a.newCategory")
    List<Object[]> aggregateUserDecisions();
}