package com.property.transaction.service;

import com.property.transaction.domain.CategoryRule;
import com.property.transaction.repository.CategoryRuleRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Auto-categorizer.
 *
 * On import, each bank record's description is matched against the enabled
 * rules ordered by priority. The first rule whose pattern matches wins and
 * its category is assigned (auto_tagged = true).
 *
 * When the user overrides a category, the rule that produced the wrong
 * category has its override_count incremented. When override_count exceeds
 * hit_count (i.e. the rule is wrong more often than right), the rule is
 * automatically disabled so future imports do not repeat the mistake.
 *
 * A brand-new pattern learned from a manual correction is inserted as a new
 * rule with priority 1 (highest) so it wins on the next import.
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class CategoryRuleService {

    private final CategoryRuleRepository ruleRepository;

    /**
     * Return the category for a bank description, or null if no rule matches.
     */
    public MatchResult categorize(String description) {
        if (description == null || description.isBlank()) {
            return null;
        }

        List<CategoryRule> rules = ruleRepository.findByEnabledTrueOrderByPriorityAsc();

        for (CategoryRule rule : rules) {
            if (matches(rule, description)) {
                rule.setHitCount(rule.getHitCount() + 1);
                ruleRepository.save(rule);
                return new MatchResult(rule.getCategory(), rule.getPattern(), rule.getId());
            }
        }
        return null;
    }

    private boolean matches(CategoryRule rule, String description) {
        String desc = description;
        String pattern = rule.getPattern();

        if (rule.isCaseInsensitive()) {
            desc = desc.toLowerCase();
            pattern = pattern.toLowerCase();
        }

        if (rule.isRegex()) {
            try {
                return Pattern.compile(pattern).matcher(desc).find();
            } catch (Exception e) {
                log.warn("Invalid regex pattern '{}' in rule {}", pattern, rule.getId(), e);
                return false;
            }
        }
        return desc.contains(pattern);
    }

    /**
     * Called when the user overrides the auto-assigned category.
     * Increments the override counter on the rule that produced the wrong
     * category, and disables the rule if it is wrong more often than right.
     */
    public void learnFromOverride(String matchedRulePattern, String correctCategory, String description) {
        if (matchedRulePattern == null) {
            // No rule fired; create a new rule from this manual correction.
            createRuleFromCorrection(description, correctCategory);
            return;
        }

        ruleRepository.findByPattern(matchedRulePattern).ifPresentOrElse(rule -> {
            rule.setOverrideCount(rule.getOverrideCount() + 1);
            if (rule.getOverrideCount() > rule.getHitCount() / 2) {
                rule.setEnabled(false);
                log.info("Auto-disabled rule id={} pattern='{}' due to excessive overrides", rule.getId(), rule.getPattern());
            }
            ruleRepository.save(rule);
        }, () -> log.warn("Rule pattern '{}' not found for override tracking", matchedRulePattern));

        // Also learn the correct category for this description.
        createRuleFromCorrection(description, correctCategory);
    }

    private void createRuleFromCorrection(String description, String category) {
        // Extract a stable keyword: first 3-4 words that are not stop-words.
        String keyword = extractKeyword(description);
        if (keyword == null || keyword.isBlank()) {
            return;
        }

        // Avoid duplicating an existing rule for the same keyword+category.
        if (ruleRepository.findByPattern(keyword).isPresent()) {
            return;
        }

        CategoryRule rule = new CategoryRule();
        rule.setPattern(keyword);
        rule.setRegex(false);
        rule.setCaseInsensitive(true);
        rule.setCategory(category);
        rule.setPriority(1); // highest priority
        rule.setEnabled(true);
        rule.setHitCount(0);
        rule.setOverrideCount(0);
        ruleRepository.save(rule);

        log.info("Learned new rule: '{}' -> {}", keyword, category);
    }

    private String extractKeyword(String description) {
        if (description == null || description.isBlank()) {
            return null;
        }
        // Take the first 3 alphanumeric words as the keyword.
        String[] words = description.split("\\s+");
        if (words.length == 0) {
            return null;
        }
        StringBuilder sb = new StringBuilder();
        for (String w : words) {
            String clean = w.replaceAll("[^a-zA-Z0-9]", "");
            if (!clean.isEmpty()) {
                if (sb.length() > 0) sb.append(" ");
                sb.append(clean);
            }
            if (sb.toString().split("\\s+").length >= 3) break;
        }
        return sb.toString();
    }

    public record MatchResult(String category, String matchedRule, Long ruleId) {
    }
}