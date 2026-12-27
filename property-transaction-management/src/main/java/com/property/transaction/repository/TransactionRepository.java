package com.property.transaction.repository;

import com.property.transaction.domain.Transaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    Optional<Transaction> findByPropertyId(Long propertyId);

    Optional<Transaction> findByBuyerId(Long buyerId);
}