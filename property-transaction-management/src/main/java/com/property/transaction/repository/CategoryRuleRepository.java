package com.property.transaction.repository;

import com.property.transaction.domain.CategoryRule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CategoryRuleRepository extends JpaRepository<CategoryRule, Long> {

    List<CategoryRule> findByEnabledTrueOrderByPriorityAsc();

    Optional<CategoryRule> findByPattern(String pattern);
}