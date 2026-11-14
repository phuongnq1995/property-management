package com.property.transaction.repository;

import com.property.transaction.domain.CategoryAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryAuditLogRepository extends JpaRepository<CategoryAuditLog, Long> {

    List<CategoryAuditLog> findByBankTransactionId(Long bankTransactionId);
}