package com.property.transaction.repository;

import com.property.transaction.domain.CategoryRule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryRuleRepository extends JpaRepository<CategoryRule, Long> {

    List<CategoryRule> findByEnabledTrueOrderByPriorityAsc();

    java.util.Optional<CategoryRule> findByPattern(String pattern);
}