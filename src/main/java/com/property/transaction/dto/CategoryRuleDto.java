package com.property.transaction.dto;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * A rule used by the auto-categorizer.
 * When a bank record's description matches the rule's pattern,
 * the record is tagged with the rule's category.
 *
 * The "categorize wisely" requirement is met by letting the user
 * create/edit/delete rules, and by the system learning from manual
 * corrections (see CategoryRuleService.learnFromManualCorrection).
 */
@Data
public class CategoryRuleDto {

    private Long id;

    /** Keyword or regex pattern matched against the bank description. */
    private String pattern;

    /** Whether the pattern is a regex (true) or a simple substring (false). */
    private boolean regex;

    /** Case-insensitive matching. */
    private boolean caseInsensitive;

    /** Category name assigned when the pattern matches. */
    private String category;

    /** Priority: lower number = evaluated first. */
    private int priority;

    private boolean enabled;

    /** Number of times this rule has fired. */
    private int hitCount;

    /** Number of times the user overrode this rule's category. */
    private int overrideCount;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}